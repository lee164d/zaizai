'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Readable } = require('node:stream')
const { execFileSync } = require('node:child_process')
const { openStore, hash } = require('../store.cjs')
const { createInput, baseline } = require('../input.cjs')
const { recordAgent, recordReports } = require('../bridge/record.cjs')
const { upload } = require('../files.cjs')
const { check, backup, verify, restore } = require('./index.cjs')
const { home, dbName } = require('./inspect.cjs')
const { start } = require('../server.cjs')

function workspace(t) {
  const temp = path.resolve(os.tmpdir())
  const root = fs.mkdtempSync(path.join(temp, 'zaizai-ops-'))
  const options = { dir: path.join(root, 'data'), outputs: path.join(root, 'runs') }
  const db = openStore(options.dir)
  let closed = false
  const close = () => { if (!closed) db.close(); closed = true }
  t.after(() => {
    close()
    assert.equal(path.dirname(root), temp)
    assert.match(path.basename(root), /^zaizai-ops-[a-zA-Z0-9]{6}$/)
    fs.rmSync(root, { recursive: true })
  })
  const input = createInput(db, options.outputs)
  return { root, options, db, input, close }
}

async function sample(t) {
  const fixture = workspace(t)
  const { input, db, options } = fixture
  const id = input.create({ to: '2026-10-08T08:00:00+08:00', workers: 3 })
  const run = path.join(options.outputs, id)
  recordAgent(run, 1, '/fixture', 'completed', '仅隔离测试')
  const { id: account, url } = input.pool.accounts[0]
  recordReports(run, 1, { id: account, url, status: '已核', reason: '测试回报', at: '2026-10-08T08:01:00+08:00', boundary: '测试窗口', posts: [] })
  fs.writeFileSync(path.join(run, 'kernels.json'), '{}')
  input.sweep(true)
  input.create({ to: '2026-10-09T08:00:00+08:00', workers: 1 })
  db.tx(() => {
    db.write(id, 'stage', 'day', { state: 'active' }, '测试起点', '测试')
    db.write(id, 'stage', 'day', { state: 'hold' }, '测试暂缓', '测试')
  })
  const data = Buffer.from('附件内容')
  for (const name of ['一次.md', '二次.md']) {
    const req = Readable.from([data])
    req.headers = {}
    await upload(req, id, null, db, new URLSearchParams({ name, stage: 'day' }))
  }
  return { ...fixture, id, run, sha: hash(data) }
}

test('在线备份覆盖多日、所有事件版本、去重附件、组别回报，并可独立恢复', async t => {
  const { options, id, root, db, run, sha } = await sample(t)
  const copy = path.join(root, '备份'), target = path.join(root, '恢复')
  const revision = db.revision()
  const report = await backup(copy, options)
  assert.equal(report.runs, 3)
  assert.equal(report.events, revision)
  assert.equal(report.assets, 2)
  assert.equal(report.media, 1)
  assert.equal(report.references, 446)
  // Both dates include the verified cross-platform queue and its separate observations.
  assert.equal(report.dailyFiles, 16 + 2 * 2)
  for (const name of ['cross-queue.json', 'cross.json']) {
    assert.deepEqual(fs.readFileSync(path.join(copy, 'outputs', id, name)), fs.readFileSync(path.join(run, name)))
  }
  assert.equal(report.warnings.length, 1)
  assert.match(report.warnings[0], /仍有未核入口/)
  assert.equal(db.revision(), revision)
  assert.equal(db.db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal')
  db.tx(() => db.write(baseline, 'note', 'later', { text: '备份之后' }, '较晚', '测试'))
  assert.equal((await verify(copy)).events, revision)
  fs.mkdirSync(target)
  const restored = await restore(copy, target)
  assert.equal(restored.events, revision)
  assert.equal(restored.dir, path.join(target, home))
  assert.deepEqual(fs.readdirSync(restored.dir).sort(), ['media', 'studio.sqlite'])
  assert.deepEqual(fs.readdirSync(path.join(restored.dir, 'media')), [sha])
  for (const name of fs.readdirSync(run)) {
    assert.deepEqual(fs.readFileSync(path.join(run, name)), fs.readFileSync(path.join(restored.outputs, id, name)))
  }
  const archived = openStore(restored.dir)
  try {
    assert.equal(archived.revision(), revision)
    assert.equal(archived.latest(id, 'stage', 'day').data.state, 'hold')
    assert.equal(archived.history(id).filter(x => x.kind === 'stage').length, 2)
    assert.equal(archived.latest(baseline, 'note', 'later'), undefined)
    const recovered = createInput(archived, restored.outputs)
    assert.equal(recovered.unstable.size, 0)
  } finally { archived.close() }
  await assert.rejects(backup(copy, options), /空目录/)
  await assert.rejects(restore(copy, target), /空目录/)
  assert.equal(db.revision(), revision + 1)
  fs.appendFileSync(path.join(target, 'docs/research/pro-pool.md'), 'x')
  await assert.rejects(check({ root: target }), /文件摘要不符/)
})

test('校验关闭的数据库不生成辅助文件，不改写快照', async t => {
  const { options, close } = workspace(t)
  close()
  const file = path.join(options.dir, 'studio.sqlite')
  const bytes = fs.readFileSync(file)
  const stats = fs.statSync(file)
  const result = await check(options)
  assert.equal(result.events, 182)
  assert.deepEqual(fs.readdirSync(options.dir), ['studio.sqlite'])
  assert.deepEqual(fs.readFileSync(file), bytes)
  assert.equal(fs.statSync(file).mtimeMs, stats.mtimeMs)
})

test('未同步分组、篡改附件、缺损事件会报告具体原因', async t => {
  const { db, options, run, sha, id } = await sample(t)
  const file = path.join(run, 'agents.ndjson'), events = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, events.replace('仅隔离测试', '变化'))
  await assert.rejects(check(options), /分组登记第 1 行/)
  fs.writeFileSync(file, events)
  const report = path.join(run, 'w1.json'), body = fs.readFileSync(report, 'utf8')
  fs.writeFileSync(report, body.replace('测试回报', '变化'))
  await assert.rejects(check(options), /原始回报与已存事件不一致/)
  fs.writeFileSync(report, body)
  fs.writeFileSync(path.join(options.dir, 'media', sha), '附件更改')
  await assert.rejects(check(options), /文件摘要不符/)
  const req = Readable.from([Buffer.from('附件内容')])
  req.headers = {}
  await assert.rejects(upload(req, id, null, db, new URLSearchParams({ name: '再次.md', stage: 'day' })), /同名素材内容已变化/)
  const seq = db.latest(id, 'stage', 'day').seq
  db.db.exec('DROP TRIGGER no_update')
  db.db.prepare('UPDATE events SET parent=0 WHERE seq=?').run(seq)
  await assert.rejects(check(options), /前版本不符/)
  db.db.prepare('UPDATE events SET data=? WHERE seq=1').run('{}')
  await assert.rejects(check(options), /内容摘要不符/)
})

test('拒绝在来源目录内写入，损坏的备份不会进入恢复目录', async t => {
  const { options, root } = workspace(t)
  const copy = path.join(root, 'copy'), dest = path.join(root, 'restored')
  await assert.rejects(backup(path.join(options.outputs, 'new'), options), /来源目录之外/)
  assert.deepEqual(fs.readdirSync(options.outputs), [])
  await backup(copy, options)
  const manifest = path.join(copy, 'manifest.json'), original = fs.readFileSync(manifest)
  fs.appendFileSync(manifest, ' ')
  await assert.rejects(restore(copy, dest), /清单已变化/)
  fs.writeFileSync(manifest, original)
  fs.appendFileSync(path.join(copy, dbName), 'x')
  await assert.rejects(restore(copy, dest), /数据库摘要不符/)
  assert.equal(fs.existsSync(dest), false)
})

test('恢复副本独立启动、核对原件和抽帧、再次备份，原数据库与原备份不变', async t => {
  const { root, id, db, options } = await sample(t)
  const archive = path.join(root, '原始备份'), target = path.join(root, '另一个 目录')
  const initial = db.revision()
  await backup(archive, options)
  assert.throws(() => start({ root: archive, port: 0 }), /先将备份恢复/)
  await restore(archive, target)
  const frozen = path.join(target, 'studio/pool/v1.json')
  const bytes = fs.readFileSync(frozen)
  const changed = JSON.parse(bytes)
  changed.accounts[0].name = '另一个账号'
  fs.writeFileSync(frozen, JSON.stringify(changed))
  assert.throws(() => start({ root: target, port: 0 }), /名单或快照版本不符/)
  fs.writeFileSync(frozen, bytes)
  const launch = () => start({ root: target, port: 0, interval: 60000 })
  const instance = launch()
  const uri = await instance.ready
  const expected = execFileSync(process.execPath, [path.join(__dirname, '../server.cjs'), '--root', target, '--root-id'], { encoding: 'utf8' }).trim()
  const get = name => fetch(uri + '/api/raw?path=' + encodeURIComponent(name))
  try {
    const setup = await (await fetch(uri + '/api/setup')).json()
    assert.equal(setup.health.rootId, expected)
    assert.equal(setup.health.revision, initial)
    assert.equal(setup.images.length, 12)
    assert.equal(new Set(setup.images.map(f => f.url)).size, 7)
    for (const frame of setup.images) {
      if (frame.url.includes('@meovv_official')) assert.match(frame.title, /^MEOVV/)
      if (frame.url.includes('@we_fiftyfifty')) assert.match(frame.title, /^FIFTY FIFTY/)
      const blob = await fetch(uri + '/api/frame?file=' + frame.id)
      assert.equal(hash(Buffer.from(await blob.arrayBuffer())), frame.id)
    }
    for (const name of ['docs/research/pro-pool.md', 'outputs/expansion-1219/audit-3/README.md',
      'outputs/' + id + '/w1.json', 'outputs/' + id + '/w1.receipt.json', 'outputs/' + id + '/agents.ndjson']) {
      assert.equal(await (await get(name)).text(), fs.readFileSync(path.join(target, name), 'utf8'))
    }
    for (const name of ['outputs/expansion-1219/pending.json', 'outputs/' + id + '/session.json',
      'outputs/' + id + '/../studio-v1-local/studio.sqlite', 'studio/server.cjs', 'outputs/search-v1-other/coverage.json']) {
      assert.equal((await get(name)).status, 404)
    }
    const raw = setup.pool.accounts[0].selection.source
    const file = path.join(target, raw), original = fs.readFileSync(file)
    fs.appendFileSync(file, ' ')
    assert.equal((await get(raw)).status, 409)
    fs.writeFileSync(file, original)
    const submit = (route, body) => fetch(uri + '/api/' + route, {
      method: 'POST', headers: { Origin: uri, 'Content-Type': 'application/json', 'X-Studio-Token': setup.token },
      body: JSON.stringify(body)
    })
    const added = await (await submit('new', { workers: 2, to: '2026-10-10T08:00:00+08:00' })).json()
    assert.equal(added.directory, path.join(target, 'outputs', added.id))
    assert.equal((await (await get('outputs/' + added.id + '/coverage.json')).json()).length, 180)
    const made = await submit('backup', {})
    const copy = await made.json()
    assert.equal(made.status, 201, copy.error)
    assert.equal(path.dirname(copy.directory), path.join(target, 'backups'))
    assert.equal(copy.runs, 4)
    assert.equal(db.revision(), initial)
    assert.equal((await verify(archive)).events, initial)
  } finally { instance.stop() }
  const gallery = path.join(target, 'outputs/expansion-1219/audit-3/index.html')
  fs.appendFileSync(gallery, ' ')
  const restarted = launch()
  try {
    const setup = await (await fetch(await restarted.ready + '/api/setup')).json()
    assert.equal(setup.health.rootId, expected)
    assert.equal(setup.images.length, 0)
    assert.match(setup.health.issues.join(' '), /图集版本变化/)
  } finally { restarted.stop() }
})

test('单独指定轮次目录时，数据库和回报都在该目录，损坏的凭据会阻止通过检查', async t => {
  const { root } = workspace(t)
  const outputs = path.join(root, '隔离轮次')
  const app = start({ outputs, port: 0, interval: 60000 })
  try {
    const uri = await app.ready
    assert.equal(app.store.dir, path.join(outputs, 'studio-v1-local'))
    const id = app.input.create({ workers: 1 })
    const res = await fetch(uri + '/api/raw?path=' + encodeURIComponent('outputs/' + id + '/coverage.json'))
    assert.equal(res.status, 200)
    assert.equal((await res.json()).length, 180)
    fs.writeFileSync(path.join(outputs, id, 'w1.receipt.json'), '{')
    await assert.rejects(check({ outputs }), /w1\.receipt\.json/)
  } finally { app.stop() }
})
