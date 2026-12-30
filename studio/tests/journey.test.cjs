'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { start } = require('../server.cjs')
const { openStore } = require('../store.cjs')
const { createInput } = require('../input.cjs')
const { model } = require('../model.cjs')
const { recordReports, recordAgent } = require('../bridge/record.cjs')

// All database, media and report writes go under a new disposable directory.
// Only the loopback HTTP test opens a socket. No fixture URL is fetched.
function sandbox(t) {
  const root = fs.realpathSync(os.tmpdir())
  const temp = fs.mkdtempDisposableSync(path.join(root, 'zaizai-journey-'))
  const close = []
  t.after(() => {
    while (close.length) close.pop()()
    const resolved = fs.realpathSync(temp.path)
    assert.equal(path.dirname(resolved), root)
    assert.match(path.basename(resolved), /^zaizai-journey-[a-zA-Z0-9]+$/)
    temp.remove()
  })
  return { dir: path.join(temp.path, 'store'), outputs: path.join(temp.path, 'outputs'), close }
}

const to = '2024-04-10T13:00:00+08:00'
const at = '2024-04-10T13:03:00+08:00'
const from = '2024-04-09T13:00:00+08:00'
const url = key => 'https://example.invalid/post/' + key
const post = (key, extra = {}) => ({ url: url(key), title: '测试作品 ' + key, time: to, ...extra })
const opening = {
  judgement: '成立', visual: '手将翻未翻，等掌心朝上', sound: '半拍停顿强化期待',
  f0: '首帧', f05: '半秒', f1: '满一秒前'
}
const kernel = priority => ({
  priority, line: '翻掌带出一缕暖光', checks: [true, true, true, true],
  reason: '翻掌信号保留，光色可直接感知，日常自然，只看一次变化'
})
function review(key, grade = 'S', extra = {}) {
  const common = {
    grade, work: url(key), reason: '翻掌与落光同拍', gap: '缺后窗，暂估', baseline: '前五中位数的两倍',
    structure: '第 4 秒翻掌', gain: '一缕暖光', frame: '3.95 秒'
  }
  const market = {
    femaleOriginal: true, verifiedLikes: 1001, marks: [4, 3, 4, 5, 3],
    marketEvidence: '专业原帖与独立参与者同段对照', feedback: '观众点名落光'
  }
  const specific = {
    S: { ...market, remake: url('independent-' + key) }, A: market,
    B: { specialty: '机位', strength: 5 }, C: { signal: '观测日有独立改拍', independent: 2 }
  }
  return { ...common, ...specific[grade], ...extra }
}
const rated = (key, grade = 'S') => post(key, { opening, review: review(key, grade) })
const verified = { professional: '前五对照', transfer: '普通与低表现样本', spread: '同段独立改拍', feedback: '原评与推断分列' }
const { beat, design, look, demo } = require('./seven-fixture.cjs')
const promote = key => ({ decision: '晋级设计', url: url(key), line: kernel(1).line })
const verdict = '通过'
const tail = {
  beat, design, look, demo,
  frames: { decision: verdict, proxy: '白模.mp4', shots: '0 | 首帧.png\n4.4 | 切前.png\n4.6 | 切后.png\n6.98 | 尾帧.png', matched: true, prompt: '视频仅管动作与机位，成图按时码决定全部外观', file: '对照图.png', opening: '成立', continuity: '视线和手部支撑连续' },
  generate: { decision: verdict, prompt: '沿用交付包', file: '回片.mp4', continuity: '动作轨迹连续', usage: '模拟记录，无外部消耗' },
  edit: { decision: verdict, file: '成片.mp4', duration: 7, cut: 4.5, matched: true },
  publish: { decision: '已发布', url: url('fictional'), time: to, approved: true, rights: true, ai: true, disclosure: true },
  review: { decision: '已对照', hours: 12, cohort: '本号同片长，发布 12 小时后', completion: 42.5, saveRate: 0 }
}
function reports(pool, posts = []) {
  return pool.accounts.map(({ id, url }, i) => ({
    id, url, at, status: '已核', reason: '临时样本，读到左边界',
    boundary: { time: from, url: url + '/boundary' }, posts: i ? [] : posts
  }))
}
function session(t, workers = 1) {
  const { dir, outputs, close } = sandbox(t)
  const db = openStore(dir)
  close.push(() => db.close())
  const input = createInput(db, outputs)
  const app = model(db, input)
  const id = input.create({ workers, to, title: '仅测试' })
  const folder = path.join(outputs, id)
  require('./cross-fixture.cjs')(folder)
  const get = clock => app.get(id, clock)
  const refresh = () => input.sweep(true)
  function report(rows) {
    recordReports(folder, 1, rows)
    refresh()
  }
  function save(kind, ref, data, extra = {}) {
    const base = db.latest(id, kind, ref)?.seq || 0
    return app.save(id, { kind, ref, data, base, ...extra })
  }
  const stage = (step, values, branch = '', state = 'passed', note = '') =>
    save('stage', branch ? step + '|' + branch : step, { id: step, values, branch, state, note })
  const flow = (step, branch = '') => get().flows[branch].find(x => x.id === step)
  const firstFive = posts => {
    stage('day', { trial: '临时测试页面可读', scope: '只读' })
    report(reports(input.pool, posts))
    stage('scan', {})
    stage('opening', {})
    stage('verify', verified)
    stage('rank', {})
  }
  return { id, folder, db, input, get, report, refresh, save, stage, flow, firstFive }
}
const reject = fn => assert.throws(fn, e => e.codeNumber === 422)

test('逐号实报、24 小时边界、重复链接、任务时效和重复刷新', t => {
  const s = session(t, 2)
  const before = s.get()
  assert.equal(before.stats.total, 180)
  assert.deepEqual(before.stats.markets.map(x => x.total), [60, 60, 60])
  assert.equal(before.stats.running, 0)
  assert.equal(before.stats.reported, 0)
  const posts = [post('inside'), post('edge', { time: from }), post('pin', { pinned: true }),
    post('future', { time: at }), post('undated', { time: '2024-04-10' })]
  const rows = reports(s.input.pool, posts)
  assert.throws(() => s.report({ ...rows[0], posts: [...posts, post('inside')] }), /重复/)
  assert.equal(s.get().stats.reported, 0)
  s.report([rows[0], { ...rows[2], status: '待核', posts: [post('inside')] }])
  const event = recordAgent(s.folder, 2, '/root/test', 'running', '临时测试中的任务回报')
  s.refresh()
  const run = s.get(event.at + 89_999)
  assert.equal(run.stats.running, 1)
  assert.equal(s.get(event.at + 90_000).stats.running, 0)
  assert.equal(run.stats.posts, 1)
  assert.equal(run.stats.independent, 1)
  assert.equal(run.accounts[2].posts[0].duplicate, true)
  assert.equal(run.accounts[2].posts[0].eligible, false)
  assert.equal(run.stats.checked, 1)
  assert.equal(run.rankings.窗外, 2)
  assert.equal(run.rankings.置顶, 1)
  assert.equal(run.rankings.时间待核, 1)
  assert.equal(run.rankings.待核, 2)
  assert.equal(run.auto.opening.pending, 1)
  for (const key of ['edge', 'pin', 'future', 'undated']) {
    reject(() => s.save('post', url(key), { opening, review: review(key) }))
  }
  s.refresh()
  assert.equal(s.get().revision, run.revision)
  const body = { opening, review: review('inside') }
  const seq = s.save('post', url('inside'), body)
  assert.equal(s.save('post', url('inside'), body), seq)
  assert.equal(s.get().rankings.综合.length, 1)
  assert.equal(s.get().stats.openings, 1)
  assert.throws(() => s.save('post', url('inside'), { opening, review: review('inside', 'B') }, { base: 0 }),
    e => e.codeNumber === 409)
  assert.equal(s.get().revision, seq)
})

test('首秒与五种评级各自验证，低分、临界赞、遗漏和跨榜同作独立处理', t => {
  const s = session(t)
  s.report(reports(s.input.pool, ['S', 'A', 'B', 'C', 'D', 'copy'].map(key => post(key)))[0])
  const rate = (key, grade, extra = {}, first = opening) =>
    s.save('post', url(key), { opening: first, review: review(key, grade, extra) })
  reject(() => rate('S', 'S', {}, { judgement: '待核' }))
  reject(() => rate('S', 'S', {}, { ...opening, sound: ' ' }))
  for (const patch of [
    { femaleOriginal: false }, { marks: [5, 2, 5, 5, 5] },
    { marks: [null, 4, 4, 4, 4] }, { marks: [3, 3, 3, 3, 2] }, { marks: [6, 5, 5, 5, 5] },
    { marketEvidence: '' }, { feedback: '' }, { remake: url('S') }, { remake: '' }, { frame: '' },
    { remake: url('S') + '/?source=share' }, { work: url('origin'), remake: url('origin') }
  ]) reject(() => rate('S', 'S', patch))
  reject(() => rate('A', 'A', { marks: [5, 2, 5, 5, 5] }))
  reject(() => rate('B', 'B', { strength: 2 }))
  reject(() => rate('B', 'B', { specialty: '' }))
  reject(() => rate('C', 'C', { signal: '' }))
  reject(() => rate('C', 'C', { independent: null }))
  reject(() => rate('D', 'D', { reason: ' ' }))
  rate('S', 'S', {verifiedLikes: 0})
  rate('A', 'A', { marks: [5, 5, 5, 5, 5] })
  rate('B', 'B', {}, { ...opening, judgement: '偏弱' })
  rate('C', 'C')
  rate('D', 'D')
  rate('copy', 'B', { work: url('S') })
  const { rankings, auto, stats } = s.get()
  assert.equal(stats.posts, 6)
  assert.equal(stats.independent, 5)
  assert.deepEqual(rankings.综合.map(x => [x.grade, x.score]), [['S', 77], ['A', 100]])
  assert.deepEqual(rankings.专项.map(x => x.url), [url('B')])
  assert.deepEqual(rankings.趋势.map(x => x.score), [2])
  assert.equal(rankings.略过, 1)
  assert.equal(auto.opening.weak, 1)
  assert.equal(auto.rank.pending, 0)
})

test('无 S 时仍可交榜、暂缓、保存依据并结束，不允许试做', t => {
  const s = session(t)
  s.firstFive([rated('A', 'A'), rated('B', 'B')])
  reject(() => s.save('kernel', url('A'), kernel(1)))
  s.save('kernel', url('A'), { ...kernel(0), checks: [true, true, null, false] })
  assert.deepEqual(s.get().branches, [])
  reject(() => s.stage('kernel', promote('A')))
  s.stage('kernel', { decision: '无 S 不试做' }, '', 'hold', 'A 等补证')
  assert.ok(s.get().flows[''].slice(6).every(x => x.state === 'skip'))
  reject(() => s.stage('design', design))
  reject(() => s.stage('demo', tail.demo, url('A')))
  assert.equal(s.get().rankings.专项.length, 1)
})

test('零入选可如实收尾，下一轮候选和手工记录清空', t => {
  const s = session(t)
  s.firstFive([])
  assert.deepEqual(s.get().auto.rank, { s: 0, a: 0, b: 0, c: 0, pending: 0 })
  s.stage('kernel', { decision: '无 S 不试做' }, '', 'hold', '窗口里无新帖')
  const second = s.input.create({ to, workers: 1 })
  assert.notEqual(second, s.id)
  assert.equal(s.db.snapshot(second).filter(r => ['account', 'post', 'stage', 'kernel'].includes(r.kind)).length, 0)
  assert.equal(s.get().stats.checked, 180)
})

test('综合榜先保留 S，同级按分数排序，五个 A 不能挤掉唯一的 S', t => {
  const s = session(t)
  const posts = Array.from({ length: 5 }, (_, i) => rated('A' + i, 'A'))
  posts.push(rated('S'))
  s.report(reports(s.input.pool, posts)[0])
  assert.equal(s.get().auto.rank.s, 1)
  assert.equal(s.get().auto.rank.a, 4)
  assert.equal(s.get().rankings.综合[0].url, url('S'))
})

test('未读完、待核入口和未确认分层证据均不能直接晋级', t => {
  const s = session(t)
  const rows = reports(s.input.pool, [rated('S')])
  s.stage('day', { trial: '试读已通过' })
  s.report(rows[0])
  reject(() => s.stage('scan', { cn: 60, jp: 60, kr: 60, posts: 99 }))
  reject(() => s.save('kernel', url('S'), kernel(1)))
  reject(() => s.stage('kernel', promote('S')))
  const last = rows.at(-1)
  s.report([...rows.slice(1, -1), { ...last, status: '待核' }])
  assert.equal(s.get().stats.checked, 179)
  const { cn, jp, kr } = s.get().auto.scan
  assert.equal(cn + jp + kr, 179)
  reject(() => s.stage('scan', {}))
  s.report(last)
  s.stage('scan', {})
  s.stage('opening', {})
  reject(() => s.stage('kernel', promote('S')))
  s.stage('verify', verified)
  reject(() => s.save('kernel', url('S'), kernel(1)))
  s.stage('rank', {})
  s.save('kernel', url('S'), kernel(1))
  s.stage('kernel', promote('S'))
  reject(() => s.stage('design', design, url('S')))
  reject(() => s.stage('beat', { ...beat, heard: false }, url('S')))
  s.stage('beat', { ...beat, postB: '' }, url('S'), 'review')
  reject(() => s.stage('design', design, url('S')))
  s.stage('beat', beat, url('S'))
  reject(() => s.stage('design', { ...design, opening: '偏弱' }, url('S')))
  reject(() => s.stage('design', { ...design, trial: '' }, url('S')))
  reject(() => s.stage('demo', tail.demo, url('S')))
})

test('旧流程保留当时的原值与记录，新制作必须先复核选段及运镜', t => {
  const s = session(t), branch = url('legacy')
  s.firstFive([rated('legacy')])
  s.save('kernel', branch, kernel(1))
  s.stage('kernel', promote('legacy'))
  const old = {
    design: { point: '旧看点', sketch: '旧版草图', opening: '成立', scene: '旧版趣音画' },
    beat: { mode: '乐句八拍', version: '旧段', duration: 10, cut: 5, beats: '第 1 拍', arc: '旧记录' },
    look: { states: '白到灰', decision: '内容优先' }
  }
  for (const [id, values] of Object.entries(old)) {
    s.db.write(s.id, 'stage', id + '|' + branch, { id, branch, values, state: 'passed' }, '测试旧版', '测试')
  }
  const revision = s.db.revision()
  const run = s.get()
  assert.ok(run.flows[branch].slice(0, 6).every(item => item.state === 'passed'))
  for (const [id, values] of Object.entries(old)) {
    assert.equal(s.flow(id, branch).state, 'review')
    assert.deepEqual(run.values.find(r => r.branch === branch && r.id === id).values, values)
  }
  assert.equal(s.db.revision(), revision)
  reject(() => s.stage('demo', demo, branch))
  s.stage('beat', beat, branch)
  assert.equal(s.flow('design', branch).state, 'review')
  reject(() => s.stage('look', look, branch))
})

test('全榜比较、并行设计、返工复核及撤销晋级均有版本可追', t => {
  const s = session(t)
  const one = url('first'), two = url('second')
  s.firstFive([rated('first'), rated('second'), rated('other', 'A')])
  reject(() => s.save('kernel', one, { ...kernel(2), checks: [true, null, true, true] }))
  s.save('kernel', one, kernel(2))
  reject(() => s.save('kernel', two, kernel(2)))
  s.save('kernel', two, kernel(1))
  assert.deepEqual(s.get().branches, [])
  reject(() => s.stage('kernel', promote('second')))
  s.save('kernel', url('other'), kernel(0))
  assert.deepEqual(s.get().branches, [two, one])
  assert.equal(s.flow('rank', one).state, 'passed')
  s.stage('kernel', promote('second'))
  for (const branch of [one, two]) {
    s.stage('beat', beat, branch)
    s.stage('design', design, branch)
    s.stage('look', look, branch)
  }
  const secondFlow = s.get().flows[two]
  const before = s.flow('design', one).seq
  s.stage('beat', { ...beat, start: 2, end: 9 }, one)
  assert.equal(s.flow('design', one).state, 'review')
  assert.equal(s.flow('look', one).old, true)
  assert.equal(s.flow('look', two).state, 'passed')
  assert.deepEqual(s.get().flows[two], secondFlow)
  reject(() => s.stage('demo', tail.demo, one))
  const after = s.stage('design', design, one)
  assert.ok(after > before)
  assert.equal(s.db.event(s.id, after).parent, before)
  assert.equal(s.flow('design', one).state, 'passed')
  assert.equal(s.flow('look', one).old, true)
  s.stage('look', look, one)
  s.stage('demo', tail.demo, one)
  s.save('kernel', one, kernel(0))
  const current = s.get()
  assert.deepEqual(current.branches, [two])
  assert.deepEqual(current.archived, [one])
  assert.ok(current.values.some(row => row.branch === one && row.id === 'demo'))
  assert.equal(s.flow('demo', one).old, true)
  reject(() => s.stage('frames', tail.frames, one))
})

test('本轮文件中断时保留历史、提示缺口，恢复后重新核对上游版本', t => {
  const s = session(t)
  s.firstFive([rated('S')])
  const revision = s.get().revision
  const original = s.db.latest(s.id, 'account', s.input.pool.accounts[0].id)
  const report = path.join(s.folder, 'w1.json')
  const bytes = fs.readFileSync(report)
  fs.writeFileSync(report, '[')
  s.refresh()
  const interrupted = s.get()
  assert.ok(interrupted.issues.some(issue => issue.includes('w1.json')))
  assert.deepEqual(s.db.event(s.id, original.seq), original)
  assert.notEqual(interrupted.flows[''].find(step => step.id === 'scan').state, 'passed')
  fs.writeFileSync(report, bytes)
  s.refresh()
  assert.equal(s.get().stats.checked, 180)
  assert.equal(s.get().rankings.综合.length, 1)
  const config = path.join(s.folder, 'search-current.json')
  const settings = fs.readFileSync(config)
  fs.writeFileSync(config, '{')
  s.refresh()
  assert.equal(s.get().readError, true)
  assert.equal(s.get().stats.checked, 180)
  assert.throws(() => s.save('kernel', url('S'), kernel(1)), e => e.codeNumber === 409)
  fs.writeFileSync(config, settings)
  s.refresh()
  assert.equal(s.get().readError, false)
  s.save('post', url('S'), { opening, review: review('S', 'B') })
  assert.throws(() => s.save('stage', 'rank', { id: 'rank', state: 'passed', values: {} }, { revision }),
    e => e.codeNumber === 409)
  assert.equal(s.get().auto.rank.s, 0)
  assert.equal(s.get().auto.rank.b, 1)
})

async function nextRevision(reader) {
  let pending = ''
  while (!pending.includes('\n\n')) {
    const { value, done } = await reader.read()
    assert.equal(done, false, '事件流提前关闭')
    pending += Buffer.from(value).toString('utf8')
  }
  return JSON.parse(pending.split('\n').find(line => line.startsWith('data: ')).slice(6)).revision
}

test('本机接口贯通 15 步，保留附件、历史、导出与重开结果', async t => {
  const { dir, outputs, close } = sandbox(t)
  const service = start({ dir, outputs, port: 0, interval: 60_000 })
  close.push(service.stop)
  const root = await service.ready
  assert.match(root, /^http:\/\/127\.0\.0\.1:\d+$/)
  const call = (route, options) => fetch(root + '/api/' + route, { redirect: 'error', ...options })
  const setup = await (await call('setup')).json()
  const send = async (route, data, status = 201, type = 'application/json') => {
    const response = await call(route, {
      method: 'POST',
      headers: { 'x-studio-token': setup.token, origin: root, 'content-type': type },
      body: type === 'application/json' ? JSON.stringify(data) : data
    })
    const result = await response.json()
    assert.equal(response.status, status, route + ' · ' + (result.error || response.status))
    return result
  }
  const events = await call('stream', { signal: AbortSignal.timeout(10_000) })
  assert.match(events.headers.get('content-type'), /event-stream/)
  const reader = events.body.getReader()
  const initial = await nextRevision(reader)
  const { id } = await send('new', { workers: 1, to, title: '本机端到端临时测试' })
  assert.ok(await nextRevision(reader) > initial)
  await reader.cancel()
  const read = async () => (await (await call('data?id=' + id)).json()).run
  const write = (kind, ref, data, status = 201) => send('write?id=' + id, { kind, ref, data, base: 0 }, status)
  const stage = (step, values, branch = '', status) =>
    write('stage', step, { id: step, values, branch, state: 'passed' }, status)
  const key = 'local-test', branch = url(key)
  await stage('day', { trial: '试读临时页面', scope: '仅测试' })
  require('./cross-fixture.cjs')(path.join(outputs,id))
  recordReports(path.join(outputs, id), 1, reports(setup.pool, [post(key)]))
  await send('refresh', {}, 200)
  assert.equal((await read()).stats.checked, 180)
  await stage('scan', {})
  await stage('opening', {}, '', 422)
  await write('post', branch, { opening, review: review(key) })
  await stage('opening', {})
  await stage('verify', verified)
  await stage('rank', {})
  await write('kernel', branch, kernel(1))
  await stage('kernel', promote(key))
  const content = '仅用于临时试验的本地附件'
  const query = new URLSearchParams({ id, stage: 'demo', branch, name: '小样说明.txt' })
  const file = await send('upload?' + query, content, 201, 'text/plain')
  assert.equal(await (await call('file?id=' + id + '&file=' + file.id)).text(), content)
  const negative = {
    design: { ...design, opening: '偏弱' }, beat: { mode: '待核' }, look: { decision: '暂缓' },
    demo: { ...tail.demo, focus: false }, frames: { ...tail.frames, opening: '待核' },
    generate: { decision: '返工' }, edit: { ...tail.edit, duration: 16 },
    publish: { ...tail.publish, approved: false }, review: { decision: '待验' }
  }
  for (const [step, values] of Object.entries(tail)) {
    if (step === 'frames') {
      await stage(step, { decision: verdict, opening: '成立', file: '拼图.png', continuity: '已核' }, branch, 422)
      await stage(step, { ...values, proxy: 'asset:' + file.id }, branch, 422)
      await stage(step, { ...values, shots: '0 | a.png\n2 | b.png' }, branch, 422)
      await stage(step, { ...values, shots: '0 | a.png\n11 | b.png' }, branch, 422)
    }
    if (step === 'edit') await stage(step, { ...values, cut: 2.25 }, branch, 422)
    await stage(step, negative[step], branch, 422)
    await stage(step, values, branch)
  }
  const run = await read()
  assert.equal(run.values.length, 15)
  assert.equal(run.flows[branch].length, 15)
  assert.ok(run.flows[branch].every(row => row.state === 'passed'))
  assert.equal(run.attachments[0].id, file.id)
  const exported = await (await call('export?id=' + id + '&format=json')).json()
  assert.equal(exported.run.revision, run.revision)
  assert.equal(exported.history.filter(row => row.kind === 'stage').length, 15)
  assert.equal(exported.pool.accounts.length, 180)
  for (const format of ['csv', 'log']) {
    const response = await call('export?id=' + id + '&format=' + format)
    assert.match(response.headers.get('content-type'), /text\/csv/)
    const text = await response.text()
    assert.ok(text.includes(format === 'log' ? '等时复盘' : id))
    assert.ok(text.includes(branch))
  }
  close.pop()()
  const db = openStore(dir)
  close.push(() => db.close())
  const reopened = model(db, createInput(db, outputs)).get(id)
  assert.equal(reopened.revision, run.revision)
  assert.deepEqual(reopened.flows[branch], run.flows[branch])
})

test('关联未报和待判重均拦截，合并后原始平台数据仍可查', t=>{
 const s=session(t),file=path.join(s.folder,'cross.json')
 const items=JSON.parse(fs.readFileSync(file,'utf8'))
 fs.writeFileSync(file,'[]')
 const slot=s.get().cross.list.find(x=>x.platform==='ig'&&!x.primaryFlag)
 const batch=reports(s.input.pool)
 const owner=batch.find(x=>x.id===slot.id)
 owner.posts=[post('same')]
 s.report(batch)
 assert.equal(s.get().cross.ready,false)
 reject(()=>s.stage('scan',{}))
 const p={url:'https://www.instagram.com/reel/clip/',time:to,timeBasis:'测试',display:'55'}
 items.find(x=>x.key===slot.key).posts=[p]
 fs.writeFileSync(file,JSON.stringify(items))
 s.refresh()
 assert.equal(s.get().cross.pending,1)
 reject(()=>s.stage('scan',{}))
 p.sameAs=url('same');p.comparison='相同画面与剪辑'
 fs.writeFileSync(file,JSON.stringify(items))
 s.refresh()
 const v=s.get()
 assert.equal(v.cross.ready,true)
 assert.equal(v.cross.duplicates,1)
 assert.equal(v.stats.posts,1)
 assert.equal(v.accounts.find(x=>x.id===slot.id).posts.at(-1).display,'55')
 s.stage('scan',{})
})

test('老小红书记录补回链不产生新进度，实际计数变化仍有新版本', t => {
  const s = session(t)
  const batch = reports(s.input.pool)
  const a = batch.find(x => x.url.startsWith('https://www.xiaohongshu.com/user/profile/'))
  const original = a.url + '/' + 'b'.repeat(24) + '?xsec_token=test'
  a.posts = [post('sample', { url: original, display: '12' })]
  s.report(batch)
  const row = s.db.latest(s.id, 'account', a.id).data
  const raw = { ...row, posts: row.posts.map(({ sourceHome, openUrl, ...p }) => ({ ...p, url: openUrl })) }
  assert.equal(raw.posts[0].url, original)
  s.db.write(s.id, 'account', a.id, raw, '旧记录', '测试')
  const seq = s.db.revision()
  s.refresh()
  assert.equal(s.db.revision(), seq)
  assert.deepEqual(s.db.latest(s.id, 'account', a.id).data, raw)
  const view = s.get().accounts.find(x => x.id === a.id).posts[0]
  assert.equal(view.openUrl, original)
  assert.equal(view.url, original)
  assert.equal(view.sourceHome, a.url)
  a.posts[0].display = '13'
  s.report(a)
  assert.ok(s.db.revision() > seq)
  assert.equal(s.db.latest(s.id, 'account', a.id).data.posts[0].display, '13')
})
