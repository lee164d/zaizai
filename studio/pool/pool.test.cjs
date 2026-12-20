'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { loadPool, loadAudit } = require('./index.cjs');

const root = join(__dirname, '../..');
const source = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const pool = loadPool();
const audit = loadAudit();
const accounts = pool.accounts;
const posts = audit.accounts.flatMap(a => a.posts);
const counts = key => Object.fromEntries(
  Object.entries(Object.groupBy(accounts, a => a[key])).map(([label, members]) => [label, members.length])
);
const from = Date.parse(audit.from);
const to = Date.parse(audit.to);
const withSources = { skip: !existsSync(join(root, 'outputs/expansion-1219')) };

test('V1 保存原序、入选分层和后续分工，不替换任何席位', () => {
  assert.equal(pool.version, 'V1');
  assert.equal(pool.confirmedAt, '2026-12-19T23:54:00+08:00');
  assert.equal(accounts.length, 180);
  for (const key of ['id', 'url']) assert.equal(new Set(accounts.map(a => a[key])).size, 180);
  assert.deepEqual(counts('country'), { 中国: 60, 日本: 60, 韩国: 60 });
  assert.deepEqual(counts('platform'), { tt: 128, xh: 52 });
  assert.deepEqual(counts('tier'), { 原库: 71, 试查: 31, 专项: 78 });
  assert.deepEqual(counts('verdict'), { 保留: 30, 专项: 83, 对比: 45, 待核: 22 });
  assert.equal(accounts.filter(x => x.vs).length, 173);
  const selected = new Set(accounts.map(a => a.id));
  const comparisons = new Set(accounts.flatMap(a => a.vs ? [a.vs.id] : []));
  assert.equal(comparisons.size, 67);
  assert.equal(comparisons.intersection(selected).size, 0);
  for (const [i, a] of accounts.entries()) {
    assert.equal(a.seat, i + 1);
    assert.ok(a.name && a.role && a.why && a.selection.why);
    const prefix = a.platform === 'xh' ? 'https://www.xiaohongshu.com/explore/' : a.url + '/';
    assert.ok(a.proofs.length >= 2 && a.proofs.every(url => url.startsWith(prefix)));
    assert.ok(a.selection.proofs.every(({ url }) => a.proofs.includes(url)));
  }
  assert.equal(new Set(accounts.flatMap(a => a.proofs)).size, 828);
  assert.equal(accounts.flatMap(a => a.selection.proofs).length, 476);
  assert.equal(accounts.reduce((n, a) => n + a.reviewProofCount, 0), 770);
});

test('粉丝与 IG 线索按来源保留，头像未核实留空', () => {
  assert.equal(accounts.filter(a => a.followers).length, 128);
  assert.ok(accounts.every(a => a.avatar == null));
  assert.ok(accounts.filter(a => a.platform === 'xh').every(a => a.followers == null));
  const links = accounts.flatMap(a => a.ig ? [a.ig] : []);
  assert.equal(links.length, 40);
  assert.equal(links.filter(x => x.cards > 0).length, 39);
  assert.equal(links.filter(x => x.level === '名称待核').length, 12);
  assert.equal(links.filter(x => x.level === '双向').length, 2);
  assert.ok(links.every(x => x.reason && x.source && x.snapshot));
});

test('历史复扫仅含在选入口，保留原窗口、读取时刻与抽帧范围', () => {
  assert.deepEqual(audit.accounts.map(x => x.id), accounts.map(x => x.id));
  assert.equal(to - from, 86400000);
  assert.equal(audit.to, '2026-12-19T21:16:00+08:00');
  assert.equal(audit.at, '2026-12-19T22:49:30+08:00');
  assert.equal(audit.firstReadAt, '2026-12-19T21:18:09+08:00');
  assert.equal(audit.accounts.filter(x => x.posts.length > 0).length, 96);
  assert.equal(audit.accounts.reduce((n, a) => n + a.cards, 0), 6952);
  assert.equal(posts.length, 126);
  assert.equal(new Set(posts.map(p => p.url)).size, 126);
  assert.equal(posts.filter(x => x.med != null && x.r != null).length, 124);
  assert.equal(posts.filter(x => x.evidence === 'frames').length, 7);
  assert.equal(posts.flatMap(x => x.frames || []).length, 12);
  assert.equal(posts.filter(x => x.evidence === 'listing').length, 119);
  assert.equal(posts.filter(x => x.kind === 'photo').length, 1);
  for (const a of audit.accounts) {
    assert.equal(a.status, 'observed');
    assert.ok(Date.parse(a.boundary.time) <= from);
    assert.ok(Date.parse(a.at) >= to && Date.parse(a.at) <= Date.parse(audit.at));
    for (const post of a.posts) {
      assert.match(post.time, /\+08:00$/);
      assert.ok(Date.parse(post.time) > from && Date.parse(post.time) <= to);
      assert.ok(!('rating' in post || 'grade' in post || 'score' in post));
    }
  }
});

test('调用者改动返回值不影响下一次读取', () => {
  loadPool().accounts.splice(0);
  loadAudit().accounts.find(a => a.posts.length).posts[0].title = '临时变更';
  assert.deepEqual(loadPool(), pool);
  assert.deepEqual(loadAudit(), audit);
});

test('复算每个原始主页的 24 小时窗口与前十中位数', withSources, () => {
  const likes = s => parseFloat(String(s).replaceAll(',', '')) *
    (/万/.test(s) ? 10000 : /M/.test(s) ? 1000000 : /K|千/.test(s) ? 1000 : 1);
  for (const a of audit.accounts) {
    const raw = source(a.source);
    assert.equal(raw.id, a.id);
    const all = raw.items.filter(x => !x.pin && x.tm * 1000 <= to).sort((x,y) => y.tm - x.tm);
    const recent = all.filter(x => x.tm * 1000 > from);
    assert.deepEqual(a.posts.map(p => p.url), recent.map(p => p.url));
    for (const [i, p] of a.posts.entries()) {
      assert.equal(Date.parse(p.time), recent[i].tm * 1000);
      const values = all.slice(i + 1, i + 11).map(x => likes(x.display)).filter(n => n > 0).sort((x,y) => x-y);
      const med = values.length === 10 ? (values[4] + values[5]) / 2 : null;
      assert.equal(p.med, med);
      assert.equal(p.r, med ? +(likes(p.display) / med).toFixed(2) : null);
    }
  }
});

test('逐席比对入选依据、粉丝显示值、关联级别和复扫来源', withSources, () => {
  const original = source(pool.sources.selection).pool;
  const review = source(pool.sources.review).audit;
  const identities = source(pool.sources.identity);
  for (const [i, a] of accounts.entries()) {
    assert.equal(a.id, original[i].id);
    assert.deepEqual(a.selection.proofs.map(p => p.url), original[i].urls);
    assert.deepEqual(a.proofs.slice(0, a.reviewProofCount), review[i].r.urls);
    assert.ok(existsSync(join(root, a.selection.report)));
    assert.equal(source(a.selection.source).id, a.id);
    if (a.followers) {
      const f = source(a.followersSource);
      assert.equal(f.id, a.id);
      assert.ok(f.meta.some(line => line.includes('已关注 ' + a.followers + ' 粉丝')));
    }
    if (a.ig) {
      const link = identities.find(x => x.id === a.id && x.ig === a.ig.id);
      assert.equal(link.level, a.ig.level);
      assert.equal(link.reason, a.ig.reason);
      assert.equal(source(a.ig.snapshot).id, a.ig.id);
    }
  }
  const rebuilt = require('./freeze.cjs').build();
  assert.deepEqual(rebuilt['v1.json'], pool);
  assert.deepEqual(rebuilt['audit-2026-12-19.json'], audit);
});
