#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { readRun } = require('./index.cjs');
const { states, statuses, reportGroup, validBatch } = require('./reports.cjs');
const { version, readAt, receiptName, receipt, checkReceipt } = require('./integrity.cjs');
const { text, relative } = require('./manifest.cjs');

const usage = [
  'node studio/bridge/record.cjs <V1轮次目录> agent <组号> <任务路径> <状态> "平台核验依据"',
  'node studio/bridge/record.cjs <V1轮次目录> report <组号> <回报.json 或 ->',
  '实际平台状态可填 ' + [...states].join('、') + '。不确定时登记 unknown。',
  'report 接收单个账号对象或同组数组，- 表示标准输入。仅整条更新提交的账号，其他账号保留。',
  '每项写 id、url（名单主页）、status（已核/截断/受阻/待核）、reason、at（实际读取时间）、posts 数组。已核另写 boundary。',
  '时间带时区，如 2026-12-19T13:00:00+08:00。边界可写具体观察依据或含 time、url 的原帖对象。',
  '原帖保留 url、title、time（发布时间）、display、opening 与 review。缺少确切发布时间的作品留待核。',
  '请同时保留 w组号.json 和 w组号.receipt.json。遇到并发冲突先重新核对本组已有记录。'
].join('\n');
function parse(raw, label) {
  try { return JSON.parse(raw.replace(/^\uFEFF/, '')); }
  catch { throw new SyntaxError(label + ' 不是完整的 JSON，原件未改动。'); }
}

function existing(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) throw Error('只允许写入本轮的普通文件。');
  return fs.readFileSync(file, 'utf8');
}

const timer = new Int32Array(new SharedArrayBuffer(4));
const busy = e => process.platform === 'win32' && ['EPERM', 'EBUSY', 'EACCES'].includes(e.code);

// 每个目标有独立的排他锁。超时后保留锁和原件，不擅自认定另一进程已经退出。
function update(file, change) {
  const lock = file + '.lock';
  const stop = Date.now() + 3000;
  let lockFd;
  while (lockFd === undefined) {
    try { lockFd = fs.openSync(lock, 'wx'); }
    catch (e) {
      if (e.code !== 'EEXIST' && !busy(e)) throw e;
      if (Date.now() >= stop) throw Error('写入繁忙，原件未改动。请核对 ' + path.basename(lock) + ' 的写入进程。');
      Atomics.wait(timer, 0, 0, 25);
    }
  }
  try {
    fs.writeFileSync(lockFd, String(process.pid));
    change(existing(file));
  } finally {
    fs.closeSync(lockFd);
    fs.unlinkSync(lock);
  }
}

function publish(file, original, content) {
  if (original === content) return;
  const tmp = file + '.' + randomUUID() + '.tmp';
  let created = false;
  try {
    const fd = fs.openSync(tmp, 'wx');
    created = true;
    try { fs.writeFileSync(fd, content); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    // Windows 读者尚未关闭文件时替换会短暂失败。保持锁并逐次复查原件，不先删目标。
    for (let attempt = 0; ; attempt++) {
      try {
        if (existing(file) !== original) throw Error('原件已被外部更新，请重新核对后再提交。');
        fs.renameSync(tmp, file);
        break;
      } catch (error) {
        if (!busy(error) || attempt >= 8) throw error;
        Atomics.wait(timer, 0, 0, Math.min(10 * 2 ** attempt, 120));
      }
    }
    created = false;
  } finally {
    if (created) fs.unlinkSync(tmp);
  }
}

function target(dir, worker) {
  const run = readRun(dir);
  const group = run.accounts.filter(a => a.worker === worker);
  if (!group.length) throw Error('分组号不在本轮 coverage.json 中。');
  return { run, group };
}

function recordAgent(dir, worker, name, state, note) {
  target(dir, worker);
  if (!text(name) || !states.has(state) || !text(note)) throw Error(usage);
  const file = path.join(dir, 'agents.ndjson');
  let event;
  update(file, original => {
    event = { at: Date.now(), worker, name: text(name), state, note: text(note) };
    const newline = original && !original.endsWith('\n') ? '\n' : '';
    publish(file, original, (original || '') + newline + JSON.stringify(event) + '\n');
  });
  return { source: relative(file), ...event };
}

function recordReports(dir, worker, input) {
  const { run, group } = target(dir, worker);
  const reports = Array.isArray(input) ? input : [input];
  if (!reports.length) throw Error('请提供至少一个账号的本轮回报。');
  const filename = 'w' + worker + '.json', file = path.join(dir, filename), issues = [];
  reportGroup(filename, reports, group, { ...run, issues });
  if (issues.length) throw Error(issues.join('\n'));
  const labels = { checked: '已核', observed: '待核', partial: '截断', blocked: '受阻' };
  const updates = reports.map(r => {
    const status = labels[statuses.get(text(r.status))];
    if (!status) throw Error('未回报的账号请留空，不能用 pending 清除已有回报。');
    return { ...r, status, url: text(r.url), reason: text(r.reason) };
  });
  const expected = run.integrity.reports.find(report => report.worker === worker).versions;
  const guard = path.join(dir, receiptName(worker));
  const updated = [];
  update(file, original => {
    const rows = original === null ? [] : parse(original, filename);
    if (!validBatch(rows, group) || (original !== null && !rows.length)) {
      throw Error(filename + ' 为空或存在重复、越组、格式错误，已保留原件。');
    }
    const previous = existing(guard);
    const saved = previous === null ? undefined : parse(previous, receiptName(worker));
    const error = checkReceipt(worker, saved, rows, group);
    if (error) throw Error(error);
    const merged = new Map(rows.map(r => [r.id, r]));
    for (const r of updates) {
      const old = merged.get(r.id);
      const current = old && version(old);
      if (current === version(r)) continue;
      if (current !== expected[r.id]) throw Error(r.id + ' 已被其他任务更新，请核对最新回报。');
      if (old && readAt(old) > readAt(r)) throw Error(r.id + ' 的读取时间早于原回报，请核对。');
      merged.set(r.id, r);
      updated.push(r.id);
    }
    const records = [...merged.values()];
    // 组内旧记录有缺损时拒绝发布，不能把缺损另存成一次正常提交。
    reportGroup(filename, records, group, { ...run, issues });
    if (issues.length) throw Error(issues.join('\n'));
    if (updated.length) publish(file, original, JSON.stringify(records, null, 2) + '\n');
    publish(guard, previous, JSON.stringify(receipt(worker, records)) + '\n');
  });
  return { source: relative(file), worker, updated };
}

if (require.main === module) {
  const [dir, mode, worker, ...args] = process.argv.slice(2);
  try {
    let result;
    if (dir === '--help') result = usage;
    else if (mode === 'agent' && args.length >= 3) {
      result = recordAgent(dir, Number(worker), args[0], args[1], args.slice(2).join(' '));
    } else if (mode === 'report' && args.length === 1) {
      const input = parse(fs.readFileSync(args[0] === '-' ? 0 : args[0], 'utf8'), '提交的回报');
      result = recordReports(dir, Number(worker), input);
    } else throw Error(usage);
    console.log(typeof result === 'string' ? result : JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { recordAgent, recordReports };
