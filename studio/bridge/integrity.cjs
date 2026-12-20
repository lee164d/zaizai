'use strict';

const { createHash } = require('node:crypto');
const { instant } = require('./manifest.cjs');
const { validBatch, reportGroup } = require('./reports.cjs');

const version = row => createHash('sha256').update(JSON.stringify(row)).digest('hex');
const receiptName = worker => 'w' + worker + '.receipt.json';
const readAt = r => instant(r.at ?? r.readAt);

// 只登记已提交的 id、读取时间和作品数。没有凭据的外部回报仍由输入层与上次入库快照对照。
function receipt(worker, rows) {
  return {
    worker, records: rows.map(r => ({ id: r.id, at: readAt(r), posts: r.posts.length }))
  };
}

function checkReceipt(worker, saved, rows, group) {
  if (saved === undefined) return '';
  if (saved?.worker !== worker || !saved.records?.length || !validBatch(saved.records, group) ||
      saved.records.some(r => !instant(r.at) || !Number.isSafeInteger(r.posts) || r.posts < 0)) {
    return receiptName(worker) + ' 提交凭据损坏，请核对上次记录。';
  }
  const byId = new Map(rows.map(r => [r.id, r]));
  const lost = saved.records.filter(({ id, at, posts }) => {
    const row = byId.get(id);
    if (!row) return true;
    const time = readAt(row), prior = instant(at);
    return !time || time < prior || (time === prior && row.posts?.length < posts);
  });
  if (!lost.length) return '';
  return 'w' + worker + '.json 先前已提交的记录缺失或被旧版替换 · ' + lost.map(r => r.id).join('、');
}

function readGroup(read, worker, group, run) {
  const { issues, integrity } = run;
  const first = issues.length;
  // 写入端先发布数据，再更新凭据。读取端先取凭据，不会用后来提交的入口反查旧文件。
  const saved = read(receiptName(worker));
  const file = 'w' + worker + '.json', rows = read(file);
  const info = { worker, file, state: 'missing', ids: [], versions: {} };
  if (first !== issues.length) info.state = 'invalid';
  else if (Array.isArray(rows) && !rows.length) {
    info.state = 'empty';
    issues.push(file + ' 为空，请核对原始回报。');
  } else if (rows !== undefined) {
    reportGroup(file, rows, group, run);
    info.state = issues.length === first ? 'ok' : 'invalid';
    if (validBatch(rows, group)) {
      info.ids = rows.map(r => r.id);
      info.versions = Object.fromEntries(rows.map(r => [r.id, version(r)]));
    }
  }
  if (info.state !== 'invalid') {
    const error = checkReceipt(worker, saved, rows || [], group);
    if (error) {
      issues.push(error);
      if (info.state === 'ok') info.state = 'invalid';
    }
  }
  integrity.reports.push(info);
  integrity.errors.push(...issues.slice(first));
}

module.exports = { version, readAt, receiptName, receipt, checkReceipt, readGroup };
