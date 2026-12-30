'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { initRun, readRun, rankRun } = require('./index.cjs');
const { recordAgent, recordReports } = require('./record.cjs');
const { loadPool, loadAudit } = require('../pool/index.cjs');
const { collect } = require('../../tools/monitor.cjs');
const { snapshot } = require('../../.agents/skills/zaizai-comment-core-search/scripts/preflight.cjs');

const from = '2026-12-18T13:00:00+08:00', to = '2026-12-19T13:00:00+08:00';
const accounts = loadPool().accounts;
const options = { accounts, from, to, workers: 4 };
const report = (i, more = {}) => ({
  id: accounts[i].id, url: accounts[i].url, at: '2026-12-19T13:15:00+08:00',
  status: '已核', reason: '测试逐号回报', boundary: '已读至窗口开始前', posts: [], ...more
});

// 所有写入都在本测试新建的独立目录，真实项目记录只读。
function fixture(t) {
  const root = fs.mkdtempSync(path.join(__dirname, '.bridge-test-'));
  const outputs = path.join(root, 'outputs'), dir = path.join(outputs, 'search-v1-trial');
  fs.mkdirSync(outputs);
  const file = name => path.join(dir, name);
  const raw = name => fs.readFileSync(file(name), 'utf8');
  const read = name => JSON.parse(raw(name));
  const put = (name, data) => fs.writeFileSync(file(name), typeof data === 'string' ? data : JSON.stringify(data));
  t.after(() => {
    if (fs.existsSync(dir)) {
      for (const name of fs.readdirSync(dir)) fs.unlinkSync(file(name));
      fs.rmdirSync(dir);
    }
    fs.rmdirSync(outputs);
    fs.rmdirSync(root);
  });
  return { root, dir, raw, read, file, put };
}

test('真实专业库与复扫记录只读，非 V1 轮次不会进入流程', t => {
  const review = loadAudit(), before = JSON.stringify(review);
  const rankings = rankRun(review);
  assert.equal(rankings.待核, 126);
  assert.equal(rankings.窗外 + rankings.时间待核, 0);
  assert.deepEqual(rankings.综合, []);
  assert.equal(JSON.stringify(review), before);
  const { dir, put, raw } = fixture(t);
  fs.mkdirSync(dir);
  put('search-current.json', {});
  assert.throws(() => readRun(dir), /V1/);
  assert.equal(raw('search-current.json'), '{}');
});

test('空目录可分组，恰好 180 个入口。执行授权、平台状态和回报初始均留空', t => {
  const { dir, read, file, put, root } = fixture(t);
  fs.mkdirSync(dir);
  const run = initRun(dir, options);
  assert.equal(run.id, path.basename(dir));
  assert.equal(run.date, '2026-12-19');
  assert.deepEqual(run.issues, []);
  assert.equal(run.accounts.length, 180);
  assert.ok(run.accounts.every(a => a.status === 'pending' && !a.at && !a.posts.length));
  assert.ok(run.agents.every(a => a.status === 'unknown' && !a.name && !a.at));
  assert.deepEqual(run.log, []);
  assert.deepEqual(collect(dir).map(g => g.items.length), [45, 45, 45, 45]);
  assert.equal(fs.readdirSync(dir).length, 6);
  const config = read('search-current.json');
  assert.equal(config.gates.hours, 24);
  assert.equal(config.gates.days, 1);
  assert.equal(Object.hasOwn(config.gates, 'likes_exclusive_min'), false);
  assert.deepEqual(config.gates.platform_order, ['TikTok', 'Instagram', '小红书']);
  assert.equal(config.root.name, 'studio/pool/v1.json');
  const handoff = fs.readFileSync(file('continuation.md'), 'utf8');
  for (const rule of config.latest_user_rules) assert.ok(handoff.includes(rule));
  assert.match(handoff, /先画运镜图/);
  assert.deepEqual(config.window, { start_utc: null, end_utc: null });
  assert.equal(read('session.json').state, 'paused_not_started');
  assert.deepEqual(read('ledger.json').sources, {});
  assert.throws(() => initRun(dir, options), /空目录/);
  assert.deepEqual(readRun(dir), run);
  // 仅将测试配置的项目根指向临时目录，以核验原有 preflight 的同轮隔离和默认暂停。
  put('search-current.json', { ...config, project_root: root });
  assert.equal(snapshot(file('search-current.json')).can_search, false);
});

test('名单、分组、起止时间校验失败时不产生目录，也不改写已有文件', t => {
  const { dir, raw, put } = fixture(t);
  const invalid = overrides => () => initRun(dir, { ...options, ...overrides });
  assert.throws(invalid({ accounts: accounts.slice(1) }), /180/);
  assert.throws(invalid({ accounts: accounts.with(0, accounts[1]) }), /重复/);
  assert.throws(invalid({ accounts: accounts.with(0, { ...accounts[0], name: '替换' }) }), /固定名单/);
  assert.throws(invalid({ workers: 0 }), /workers/);
  assert.throws(invalid({ to: from }), /24 小时/);
  assert.throws(invalid({ to: '2026-12-19 13:00' }), /时区/);
  assert.equal(fs.existsSync(dir), false);
  fs.mkdirSync(dir);
  put('existing', '保留');
  assert.throws(invalid({}), /空目录/);
  assert.equal(raw('existing'), '保留');
});

test('只接受平台实报，过期、将来时间、坏行和回报缺口单列', t => {
  const { dir, put } = fixture(t);
  initRun(dir, options);
  const event = (worker, state, age) => JSON.stringify({ worker, name: '/root/test', state, at: Date.now() - age, note: '测试登记' });
  const events = [event(1, 'completed', 300000), event(2, 'running', 90000), event(3, 'running', 0), event(4, 'failed', -60000)];
  put('agents.ndjson', events.join('\r\n'));
  const run = readRun(dir);
  assert.deepEqual(run.agents.map(a => a.status), ['completed', 'unknown', 'running', 'unknown']);
  assert.equal(run.agents[1].stale, true);
  assert.equal(run.agents[3].invalid, true);
  assert.ok(run.accounts.every(a => a.status === 'pending'));
  assert.match(run.issues.join(' '), /未核入口/);
  put('agents.ndjson', [...events, '{', event(2, 'interrupted', 0)].join('\n'));
  const next = readRun(dir);
  assert.equal(next.log.length, 5);
  assert.equal(next.agents[2].status, 'unknown');
  assert.equal(next.agents[1].status, 'interrupted');
});

test('重复、越组、坏文件、缺少已核边界均不计完整核查，保留已有依据', t => {
  const { dir, put } = fixture(t);
  initRun(dir, options);
  put('w1.json', [report(0), report(0)]);
  put('w2.json', [report(0)]);
  put('w3.json', '[');
  put('w4.json', [report(3, { boundary: '' }), report(7, { status: '受阻' }), report(11, { status: '截断' })]);
  const run = readRun(dir);
  assert.equal(run.accounts.filter(x => x.status === 'checked').length, 0);
  assert.deepEqual([0, 1, 2, 3, 7, 11].map(i => run.accounts[i].status),
    ['pending', 'pending', 'pending', 'observed', 'blocked', 'partial']);
  assert.equal(run.accounts[3].rawStatus, '已核');
  assert.match(run.accounts[3].source, /\/w4\.json$/);
  assert.equal(run.issues.length, 4);
});

test('窗口左开右闭，只排非置顶且有精确发布时间的作品，内核按原帖关联', t => {
  const { dir, put, raw } = fixture(t);
  initRun(dir, options);
  const post = (id, time, more = {}) => ({
    url: 'https://www.xiaohongshu.com/explore/' + id, time, title: '测试', display: '1.8万',
    opening: { result: '成立' },
    review: {
      grade: 'S', marks: [5, 5, 5, 5, 5], femaleOriginal: true, verifiedLikes: 2000, reason: '测试',
      baseline: '本人前后窗', structure: '1 秒', gain: '动作', frame: '1s', gap: '待验',
      marketEvidence: '分层', feedback: '评论', remake: 'https://www.xiaohongshu.com/explore/other'
    }, ...more
  });
  const posts = [post(1, from), post(2, to), post(3, null, { date: '2026-12-19', readAt: to }),
    post(4, '2026-12-19 10:00+08:00', { pinned: true }), post(5, '2026-12-19 13:01+08:00')];
  recordReports(dir, 1, report(0, { posts }));
  const before = raw('w1.json');
  const run = readRun(dir);
  assert.deepEqual(run.accounts[0].posts.map(p => p.inWindow), [false, true, null, true, false]);
  assert.deepEqual(run.accounts[0].posts[1].opening, posts[1].opening);
  assert.equal(run.accounts[0].posts[1].likes, undefined);
  assert.deepEqual(run.rankings.综合.map(p => p.url), [posts[1].url]);
  assert.deepEqual([run.rankings.待核, run.rankings.窗外, run.rankings.置顶], [1, 2, 1]);
  assert.equal(run.rankings.优先设计, null);
  put('kernels.json', { [posts[1].url]: { line: '变换', checks: [true, true, true, true], reason: '测试', priority: 1 } });
  assert.equal(readRun(dir).rankings.优先设计, posts[1].url);
  run.accounts[0].posts[1].review.grade = 'D';
  assert.equal(rankRun(run).略过, 1);
  assert.equal(raw('w1.json'), before);
});

test('整条更新点名账号，保留组内其余记录。无效提交与损坏原件不会被覆盖', t => {
  const { dir, raw, read, put } = fixture(t);
  initRun(dir, options);
  recordReports(dir, 1, [report(0), report(4)]);
  recordReports(dir, 1, report(4, { status: 'blocked' }));
  assert.deepEqual(read('w1.json'), [report(0), report(4, { status: '受阻' })]);
  assert.equal(collect(dir)[0].items[1].status, '受阻');
  const before = raw('w1.json');
  assert.throws(() => recordAgent(dir, 5, '/root', 'running', '试验'), /分组号/);
  assert.throws(() => recordReports(dir, 1, report(1)), /越组/);
  assert.throws(() => recordReports(dir, 1, report(0, { at: null })), /读取时间/);
  assert.throws(() => recordReports(dir, 1, report(0, { boundary: null })), /boundary/);
  assert.equal(raw('w1.json'), before);
  put('w1.json', '[');
  assert.throws(() => recordReports(dir, 1, report(4)), SyntaxError);
  assert.equal(raw('w1.json'), '[');
  assert.ok(!fs.existsSync(path.join(dir, 'w1.json.lock')));
});

test('并发命令行回报和登记不丢失，兼容标准输入与文件输入', async t => {
  const { dir, file, put, read } = fixture(t);
  initRun(dir, options);
  const cli = (args, stdin) => new Promise(resolve => {
    const child = execFile(process.execPath, [path.join(__dirname, 'record.cjs'), dir, ...args],
      { windowsHide: true }, (error, stdout, stderr) => resolve({ error, stdout, stderr }));
    child.stdin.end(stdin);
  });
  put('single.json', [report(0), report(4)]);
  const jobs = [cli(['report', '1', file('single.json')])];
  for (let i = 2; i < 6; i++) {
    jobs.push(cli(['report', '1', '-'], JSON.stringify(report(i * 4))));
    jobs.push(cli(['agent', String(i - 1), '/root/test' + i, 'completed', '并发测试']));
  }
  jobs.push(cli(['report', '1', '-'], JSON.stringify(report(0))));
  jobs.push(cli(['report', '1', '-'], JSON.stringify(report(8))));
  const results = await Promise.all(jobs);
  for (const result of results) assert.equal(result.error, null, result.stderr);
  assert.equal(results.flatMap(r => JSON.parse(r.stdout).updated || []).length, 6);
  assert.equal(read('w1.json').length, 6);
  assert.equal(readRun(dir).log.length, 4);
  assert.ok(readRun(dir).agents.every(a => a.status === 'completed'));
  assert.equal(fs.readdirSync(dir).filter(n => /\.(?:tmp|lock)$/.test(n)).length, 0);
});

test('新轮未回报与提交后丢失可区分，删文件、清空数组和丢号均保留凭据', t => {
  const { dir, file, raw, put } = fixture(t);
  const initial = initRun(dir, options);
  assert.deepEqual(initial.integrity.errors, []);
  assert.ok(initial.integrity.reports.every(g => g.state === 'missing'));
  recordReports(dir, 1, [report(0), report(4)]);
  const original = raw('w1.json'), saved = raw('w1.receipt.json');
  assert.deepEqual(readRun(dir).integrity.reports[0].ids, [accounts[0].id, accounts[4].id]);
  fs.unlinkSync(file('w1.json'));
  const lost = readRun(dir);
  assert.equal(lost.integrity.reports[0].state, 'missing');
  assert.match(lost.integrity.errors.join(), /先前已提交/);
  assert.throws(() => recordReports(dir, 1, report(8)), /先前已提交/);
  assert.equal(fs.existsSync(file('w1.json')), false);
  for (const [data, state] of [['', 'empty'], ['  ', 'empty'], [[], 'empty'], ['[', 'invalid'], [[report(0)], 'invalid']]) {
    put('w1.json', data);
    const { errors, reports } = readRun(dir).integrity;
    assert.equal(reports[0].state, state);
    assert.ok(errors.length > 0);
    assert.throws(() => recordReports(dir, 1, report(8)));
    assert.equal(raw('w1.receipt.json'), saved);
  }
  put('w1.json', original);
  assert.deepEqual(readRun(dir).integrity.errors, []);
  put('w1.receipt.json', '{');
  assert.match(readRun(dir).integrity.errors.join(), /receipt/);
  assert.throws(() => recordReports(dir, 1, report(8)));
  assert.equal(raw('w1.json'), original);
});

test('局部损坏的作品不能混入新提交，同组其他人的回报不得被清空', t => {
  const { dir, raw, put } = fixture(t);
  initRun(dir, options);
  const post = { url: 'https://www.xiaohongshu.com/explore/1', time: to };
  recordReports(dir, 1, [report(0, { posts: [post] }), report(4)]);
  for (const posts of [[], [null], [{}], [{ url: 'data:text/plain,test' }], [post, post], '错误']) {
    put('w1.json', [report(0, { posts }), report(4)]);
    const before = raw('w1.json');
    const b = readRun(dir);
    assert.equal(b.integrity.reports[0].state, 'invalid');
    assert.ok(b.integrity.errors.length);
    assert.throws(() => recordReports(dir, 1, report(8)));
    assert.equal(raw('w1.json'), before);
  }
});

test('不推断本机时区，读到的边界需在窗口起点或更早，文字占位不计已核', t => {
  const { dir, put } = fixture(t);
  initRun(dir, options);
  const url = 'https://www.xiaohongshu.com/explore/1';
  const rows = [report(0, { at: '2026-12-19 14:30' }), report(4, { boundary: { time: to, url } }),
    report(8, { boundary: { time: '2026-12-18 12:50', url } }), report(12, { boundary: '待核' }),
    report(16, { boundary: { time: from, url }, posts: [{ url, time: '2026-12-18 13:30' }] }),
    report(20, { boundary: '已读至 2026-12-18 12:00' }), report(24, { boundary: '已读至 ' + to })];
  put('w1.json', rows);
  const b = readRun(dir);
  for (const i of [0, 4, 8, 12, 20, 24]) {
    assert.notEqual(b.accounts[i].status, 'checked');
    assert.equal(b.accounts[i].boundary, null);
  }
  assert.equal(b.integrity.errors.length, 6);
  assert.equal(b.accounts[16].status, 'checked');
  assert.equal(b.accounts[16].posts[0].inWindow, null);
  assert.equal(b.rankings.时间待核, 1);
});

test('同一账号重复提交幂等，替换仅计最新回报，过期内容不能倒灌', t => {
  const { dir, raw } = fixture(t);
  initRun(dir, options);
  const post = { url: 'https://www.xiaohongshu.com/explore/1', time: to };
  const first = report(0, { posts: [post] });
  recordReports(dir, 1, [first, report(4)]);
  assert.deepEqual(recordReports(dir, 1, first).updated, []);
  assert.equal(readRun(dir).rankings.待核, 1);
  const later = report(0, { at: '2026-12-19T13:19:00+08:00', status: '受阻' });
  recordReports(dir, 1, later);
  const b = readRun(dir);
  assert.equal(b.rankings.待核, 0);
  assert.equal(b.accounts[0].status, 'blocked');
  assert.equal(b.accounts[4].status, 'checked');
  const before = raw('w1.json');
  assert.throws(() => recordReports(dir, 1, [report(8), first]), /早于/);
  assert.equal(raw('w1.json'), before);
  assert.deepEqual(b.integrity.errors, []);
});

test('取到旧版本后若同一账号已由另一任务更新，拒绝覆盖并回滚整批提交', t => {
  const { dir, file, read } = fixture(t);
  initRun(dir, options);
  recordReports(dir, 1, report(0));
  const open = fs.openSync;
  let interleaved = false;
  const concurrent = report(0, { reason: '另一份有效回报' });
  // 在外层读取分组与申请锁之间插入一次口径相同、内容不同的写入。
  t.mock.method(fs, 'openSync', function (target, ...rest) {
    if (target === file('w1.json.lock') && !interleaved) {
      interleaved = true;
      recordReports(dir, 1, concurrent);
    }
    return open(target, ...rest);
  });
  assert.throws(() => recordReports(dir, 1, [report(4), report(0, { reason: '迟到的覆盖' })]), /其他任务更新/);
  assert.ok(interleaved);
  assert.deepEqual(read('w1.json'), [concurrent]);
  assert.deepEqual(readRun(dir).integrity.errors, []);
});
