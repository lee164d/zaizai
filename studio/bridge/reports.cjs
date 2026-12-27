'use strict';
const { text, instant } = require('./manifest.cjs');
const states = new Set(['running', 'completed', 'paused', 'failed', 'closed', 'interrupted', 'start_failed', 'unknown']);
const statuses = new Map([
  ['已核', 'checked'], ['截断', 'partial'], ['受阻', 'blocked'], ['待核', 'observed'],
  ...['checked', 'partial', 'blocked', 'observed', 'pending'].map(s => [s, s])
]);
const object = x => x && typeof x === 'object' && !Array.isArray(x);

function platformLog(raw, groups, source, issues) {
  const log = [], latest = new Map(), now = Date.now();
  // 最后一条回报为准。跳过坏行后不得沿用此前的运行中记录。
  let broken = 0;
  for (const [i, line] of (raw || '').split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let entry;
    try { entry = JSON.parse(line); } catch {
      broken = i + 1;
      issues.push('agents.ndjson 第 ' + broken + ' 行无法解析。');
      continue;
    }
    if (!groups.has(entry?.worker)) {
      issues.push('agents.ndjson 第 ' + (i + 1) + ' 行分组号无效。');
      continue;
    }
    const event = {
      worker: entry.worker, id: entry.worker, name: text(entry.name), rawStatus: text(entry.state),
      at: instant(entry.at), reason: text(entry.note), source, line: i + 1
    };
    log.push(event);
    latest.set(event.worker, event);
  }
  const agents = [...groups.keys()].map(worker => {
    const event = latest.get(worker);
    if (!event) return {
      id: worker, worker, name: '', rawStatus: '', status: 'unknown', at: null, reason: '暂无平台回报',
      source: groups.get(worker)[0].source, invalid: false, stale: false
    };
    let status = event.rawStatus, warning = '';
    const age = now - Date.parse(event.at);
    if (!event.name || !event.reason || !event.at || age < 0 || !states.has(status)) {
      warning = '平台记录缺少有效的任务名、时间、状态或依据';
      issues.push('agents.ndjson 第 ' + event.line + ' 行 · ' + warning);
    } else if (status === 'running' && event.line < broken) warning = '后续登记损坏，运行状态待核';
    const invalid = Boolean(warning);
    const stale = !invalid && status === 'running' && age >= 90000;
    if (stale) warning = '已达 90 秒未核验';
    if (warning) status = 'unknown';
    return { ...event, status, invalid, stale, reason: [warning, event.reason].filter(Boolean).join(' · ') };
  });
  return { agents, log };
}

function publication(post, from, to) {
  const raw = post.time || post.publishedAt || post.published_at || post.date;
  const time = instant(raw);
  const inWindow = time ? Date.parse(time) > Date.parse(from) && Date.parse(time) <= Date.parse(to) : null;
  return { time: time || text(raw), inWindow };
}

function validBatch(reports, group) {
  return Array.isArray(reports) && reports.every(r => group.some(a => a.id === r?.id))
    && new Set(reports.map(r => r.id)).size === reports.length;
}

function boundaryEvidence(value, from) {
  if (object(value)) {
    const time = instant(value.time), url = URL.parse(text(value.url));
    return time && time <= from && url?.protocol === 'https:' && !url.username && !url.password ? value : null;
  }
  const label = text(value);
  if (!label || /^(?:https?:\/\/\S+|[-.？?]+|ok|yes|true|false|none|null|unknown|n\/a|已核|无|不详)$/i.test(label) ||
      /待核|未核|待补|未知|不明|未覆盖|未到|未读到|未确认|无法确认|截断|受阻/.test(label)) return null;
  // 文字中包含时间时也按同一时区规则检查，避免把窗口内的作品当成越界证据。
  if (/\d{4}-\d\d-\d\d|\d{1,2}:\d\d/.test(label)) {
    const stamp = label.match(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z| UTC|[+-]\d\d:\d\d)/i)?.[0];
    const time = instant(stamp);
    if (!time || time > from || !label.replace(stamp, '').trim()) return null;
  }
  return label;
}

function reportGroup(name, reports, group, run) {
  const { from, to, issues } = run;
  if (!validBatch(reports, group)) {
    issues.push(name + ' 需要逐号数组，存在重复、越组或无效记录。整组回报待核。');
    return;
  }
  for (const r of reports) {
    const account = group.find(a => a.id === r.id);
    const where = name + ' · ' + r.id + ' · ';
    const reason = text(r.reason);
    const home = text(r.url).replace(/\/$/, '') === account.url.replace(/\/$/, '');
    let boundary = boundaryEvidence(r.boundary, from);
    const posts = [], seen = new Set();
    if (Array.isArray(r.posts)) {
      for (const p of r.posts) {
        if (!object(p)) { issues.push(where + '存在无效作品记录。'); continue; }
        let card;try{card=require('../red-note.cjs')(p,account.url)}catch(e){issues.push(where+e.message);continue}
        const url = card.url || text(p.url);
        const link = URL.parse(url);
        const valid = link?.protocol === 'https:' && !link.username && !link.password;
        if (!valid) { issues.push(where + '缺少有效的原帖链接。'); continue; }
        if (seen.has(url)) { issues.push(where + '同一入口的原帖链接重复。'); continue; }
        seen.add(url);
        posts.push({
          ...p, ...card, url, title: text(p.title), display: p.display ?? '',
          ...publication(p, from, to)
        });
      }
    }
    const rawStatus = text(r.status);
    let status = statuses.get(rawStatus);
    if (!status || status === 'pending' || !home || !reason || (status === 'checked' && !boundary) ||
        !Array.isArray(r.posts) || posts.length !== r.posts.length) {
      issues.push(where + '请核对 status、主页 url、reason、posts 数组和已核所需的 boundary。');
      status = status && status !== 'pending' && home && (reason || posts.length) ? 'observed' : 'pending';
      boundary = null;
    }
    const at = instant(r.at ?? r.readAt);
    if (!at) {
      issues.push(where + '缺少带时区的主页读取时间。');
      if (status === 'checked') status = 'observed';
      boundary = null;
    }
    Object.assign(account, { status, rawStatus, reason, boundary, at, posts: home ? posts : [], source: run.source + '/' + name });
  }
}

module.exports = { states, statuses, platformLog, publication, reportGroup, validBatch };
