'use strict';

const fs = require('node:fs');
const path = require('node:path');
const rank = require('../../tools/rank.cjs');
const { relative, postWindow, coverage, create } = require('./manifest.cjs');
const { platformLog, publication } = require('./reports.cjs');
const { readGroup } = require('./integrity.cjs');

// 只读当前目录内约定的普通文件。绝不跟随配置、回报或内核文件中的路径。
function reader(dir, issues) {
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw Error('请指定已存在的本地 V1 轮次目录。');
  return (name, required = false) => {
    const file = path.join(dir, name);
    try {
      const stat = fs.lstatSync(file, { throwIfNoEntry: false });
      if (!stat && !required) return undefined;
      if (!stat?.isFile()) throw Error('文件缺失或不是普通文件');
      const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      if (/^w\d+\.json$/.test(name) && !raw.trim()) return [];
      return name.endsWith('.ndjson') ? raw : JSON.parse(raw);
    } catch (error) {
      const message = name + ' · ' + (error instanceof SyntaxError ? 'JSON 不完整或格式错误' : error.message);
      if (required) throw Error(message);
      issues.push(message);
      return undefined;
    }
  };
}

// 供主程序把当日人工复核合并到内存后重算。保留原分榜规则，不写回 w*.json。
function rankRun({ accounts, kernels = {}, from, to }) {
  const candidates = [];
  let outside = 0, undated = 0, pinned = 0;
  for (const a of accounts) for (const post of a.posts || []) {
    const { inWindow } = publication(post, from, to);
    if (post.pin || post.pinned) pinned++;
    else if (inWindow === null) undated++;
    else if (inWindow === false) outside++;
    else candidates.push(post);
  }
  const rankings = rank(candidates, kernels);
  return { ...rankings, 待核: rankings.待核 + undated, 时间待核: undated, 窗外: outside, 置顶: pinned };
}

function readRun(dir) {
  dir = path.resolve(dir);
  const issues = [], read = reader(dir, issues);
  const config = read('search-current.json', true);
  if (config?.pool_version !== 'V1') throw Error('只支持专业库 V1 的 180 入口、24 小时轮次。');
  const { start_utc: from, end_utc: to } = postWindow(config.post_window?.start_utc, config.post_window?.end_utc);
  const source = relative(dir);
  const accounts = coverage(read('coverage.json', true)).map(a => ({
    ...a, rawStatus: '', reason: '', boundary: null, at: null, posts: [], source: source + '/coverage.json'
  }));
  const groups = Map.groupBy(accounts, a => a.worker);
  const rawLog = read('agents.ndjson');
  const integrity = { errors: [...issues], reports: [] };
  const { agents, log } = platformLog(rawLog, groups, source + '/agents.ndjson', issues);
  const date = new Date(Date.parse(to) + 28800000).toISOString().slice(0, 10);
  const run = {
    id: path.basename(dir), title: date + ' · 专业库 V1', date, from, to, windowKind: 'posts',
    legacy: false, revision: config.instruction_revision, poolVersion: config.pool_version,
    source, accounts, agents, log, issues, integrity
  };
  for (const [worker, group] of groups) {
    const name = 'w' + worker + '.json';
    readGroup(read, worker, group, run);
    if (agents.find(a => a.worker === worker)?.status === 'completed' && group.some(a => a.status === 'pending')) {
      issues.push('第 ' + worker + ' 组任务已结束，仍有未核入口，请补查 ' + name + '。');
    }
  }
  const before = issues.length, kernels = read('kernels.json');
  run.kernels = kernels && typeof kernels === 'object' && !Array.isArray(kernels) ? kernels : {};
  if (kernels !== undefined && (kernels !== run.kernels || Object.entries(run.kernels)
    .some(([url, value]) => URL.parse(url)?.protocol !== 'https:' || !value || typeof value !== 'object' || Array.isArray(value)))) {
    issues.push('kernels.json 应为按原帖 URL 索引的内核对象。');
  }
  integrity.errors.push(...issues.slice(before));
  run.rankings = rankRun(run);
  if (run.rankings.时间待核) issues.push(run.rankings.时间待核 + ' 篇作品缺少明确发布时间，暂不入榜。');
  if (run.rankings.窗外) issues.push(run.rankings.窗外 + ' 篇作品在窗口外，未纳入本轮。');
  return run;
}

function initRun(dir, options) {
  dir = path.resolve(dir);
  create(dir, options);
  return readRun(dir);
}

module.exports = { initRun, readRun, rankRun };
