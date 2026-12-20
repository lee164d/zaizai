'use strict';

// Reproduce the two 19 December records. This script never edits source files
// and never overwrites a published snapshot.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const expansion = 'outputs/expansion-1219';
const auditDir = expansion + '/audit-3';
const selectionFile = expansion + '/pool.json';
const reviewFile = auditDir + '/result.json';
const galleryFile = auditDir + '/index.html';
const from = '2026-12-18T21:16:00+08:00';
const to = '2026-12-19T21:16:00+08:00';
const start = Date.parse(from) / 1000;
const end = Date.parse(to) / 1000;

const digest = data => createHash('sha256').update(data).digest('hex');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const iso = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 19) + '+08:00';

function readTime(utc) {
  assert.match(utc, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/);
  return iso(Date.parse(utc.replace(' UTC', 'Z').replace(' ', 'T')));
}

function instagram(link, id) {
  if (!link) return null;
  const { identity, ig, at, n, issue } = link;
  const source = auditDir + '/igidentity.json';
  assert.equal(link.id, id);
  assert.equal(identity.id, id);
  assert.equal(identity.ig, ig);
  const snapshot = auditDir + '/ig/' + ig + '.json';
  const raw = json(snapshot);
  assert.equal(raw.id, ig);
  assert.equal(raw.at, at);
  // The identity register gives the original relative paths, including older
  // research outside this project. Only expose in-project paths as sources.
  return {
    id: ig, url: 'https://www.instagram.com/' + ig + '/reels/',
    level: identity.level, reason: identity.reason, source,
    snapshot, at: readTime(at), cards: n, issue: issue || null
  };
}

function account(p, x, i) {
  const { id, name, country, profile: url, tier } = p;
  const platform = { TikTok: 'tt', '小红书': 'xh' }[p.platform];
  assert.ok(platform);
  assert.deepEqual([x.id, x.r.id, x.url, x.platform, x.name, x.country, x.tier, x.oldReason],
    [id, id, url, p.platform, name, country, tier, p.why]);
  assert.match(id, /^[A-Za-z0-9_.]+$/);
  const { verdict, role, why, urls } = x.r;
  const ownComparisons = (x.duel?.urls || []).filter(u => u.startsWith(url + '/'));
  const proofs = [...new Set([...urls, ...p.urls, ...x.proofs.map(item => item.url), ...ownComparisons])];
  assert.equal(p.urls.length, p.proof.length);
  const vs = x.vs && {
    id: x.vs.id, name: x.vs.name, url: x.vs.url, why: x.duel?.why || x.vs.why || null,
    note: x.vs.note || null, role: x.vs.why || null, proofs: x.duel?.urls || []
  };
  // 23 repeat reads supplied likes only. Keep the first profile's own time
  // and path for follower counts, even when the post list was read later.
  const source = auditDir + '/' + platform + '/' + id + '.json';
  const raw = json(source);
  assert.equal(raw.id, id);
  const followers = raw.meta?.join('\n').match(/已关注 ([\d.,KM万亿]+) 粉丝/)?.[1] || null;
  if (followers) assert.ok(raw.meta.some(line => line.includes('"' + id + '" [level=2]')));
  return {
    seat: i + 1, id, platform, name, country, url, tier, role, verdict, why,
    note: x.note || null, vs, comparisonGap: vs ? null : x.duel?.why || null,
    proofs, reviewProofCount: urls.length,
    selection: {
      why: p.why, status: p.status, at: readTime(p.checked),
      source: expansion + '/' + p.file, report: path.posix.join(expansion, p.ref),
      proofs: p.urls.map((url, j) => ({ url, origin: p.proof[j] }))
    },
    followers, followersAt: followers ? readTime(raw.at) : null,
    followersSource: followers ? source : null,
    avatar: null, ig: instagram(x.ig, id)
  };
}

function gallery(html) {
  // Parse the embedded JSON as data only. A sampled frame certifies neither
  // full playback nor an audio check.
  const line = html.match(/^const data=(\{.*\});\r?$/m);
  assert.ok(line, galleryFile);
  const { fr, groups } = JSON.parse(line[1]);
  const frames = [...fr, ...groups.flatMap(group => group.pics)];
  return Map.groupBy(frames.filter(f => f.data?.startsWith('data:image/')), f => f.url);
}

function observation(x, frames) {
  const { id, src, recent } = x;
  assert.ok(['tt', 'xh', 'checked', 'fill'].some(dir => src === dir + '/' + id + '.json'));
  const source = auditDir + '/' + src;
  const text = read(source);
  const raw = JSON.parse(text);
  assert.deepEqual([raw.id, raw.at, raw.items.length], [id, x.at, x.seen]);
  const items = raw.items.filter(item => !item.pin && item.tm <= end).sort((a,b) => b.tm - a.tm);
  const boundary = items.find(item => item.tm <= start);
  assert.equal(Boolean(boundary), x.boundary);
  const inWindow = items.filter(item => item.tm > start);
  assert.deepEqual(inWindow.map(item => item.url), recent.map(post => post.url));
  const posts = recent.map((post, j) => {
    const { url, title, display, med, r, sound } = post;
    const card = inWindow[j];
    assert.deepEqual([card.title, card.display, card.sound], [title, display, sound]);
    const time = iso(card.tm * 1000);
    assert.equal(time.slice(0, 16).replace('T', ' '), post.tm);
    const samples = frames.get(url);
    return {
      url, title, time, display, med, r, sound: sound ?? null,
      kind: url.includes('/video/') ? 'video' : url.includes('/photo/') ? 'photo' : 'note',
      evidence: samples ? 'frames' : 'listing',
      ...(samples && { frames: samples.map(f => f.cap ?? f.sec + ' 秒'), frameSource: galleryFile + '#gallery' })
    };
  });
  return {
    id, status: raw.issue || !items.length ? 'blocked' : boundary ? 'observed' : 'partial',
    at: readTime(raw.at), source, sha256: digest(text), cards: raw.items.length,
    boundary: boundary ? { url: boundary.url, time: iso(boundary.tm * 1000) } : null, posts
  };
}

function build() {
  const selected = read(selectionFile);
  const review = read(reviewFile);
  const { pool } = JSON.parse(selected);
  const { audit } = JSON.parse(review);
  assert.equal(audit.length, 180);
  assert.equal(pool.length, 180);
  const accounts = pool.map((p, i) => account(p, audit[i], i));
  assert.equal(new Set(accounts.map(x => x.id)).size, 180);
  for (const country of ['中国', '日本', '韩国']) {
    assert.equal(accounts.filter(a => a.country === country).length, 60);
  }
  const v1 = {
    version: 'V1', confirmedAt: '2026-12-19T23:54:00+08:00', confirmedAtPrecision: 'minute',
    sources: { selection: selectionFile, review: reviewFile, identity: auditDir + '/igidentity.json' },
    sha256: { selection: digest(selected), review: digest(review), identity: digest(read(auditDir + '/igidentity.json')) },
    accounts
  };
  const html = read(galleryFile);
  const frames = gallery(html);
  const records = audit.map(x => observation(x, frames));
  const times = records.map(x => x.at).sort();
  const history = {
    version: 'V1', from, to, at: times.at(-1), firstReadAt: times[0],
    source: reviewFile, sha256: digest(review), gallery: galleryFile, gallerySha256: digest(html),
    timeBasis: '作品编号估时，窗口左开右闭，排除置顶。逐号 at 为主页读取时间。',
    scope: '仅在选主入口。主页卡片及原片抽帧分列，未确认完整播放或原声。',
    accounts: records
  };
  return { 'v1.json': v1, 'audit-2026-12-19.json': history };
}

if (require.main === module) {
  const files = build();
  const hashes = {};
  for (const [name, data] of Object.entries(files)) hashes[name] = digest(JSON.stringify(data));
  for (const [name, data] of Object.entries({ ...files, 'hashes.json': hashes })) {
    const file = path.join(__dirname, name);
    if (fs.existsSync(file)) assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), data, name);
    else fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  }
  console.log('V1 名单与历史复扫已核对');
}

module.exports = { build };
