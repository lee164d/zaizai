'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { Readable } = require('node:stream')
const { start } = require('../server.cjs')
const { recordReports } = require('../bridge/record.cjs')
const { execute } = require('../cli.cjs')

const script = path.resolve(__dirname, '../cli.cjs')
const to = '2024-04-10T13:00:00+08:00'
const url = 'https://example.invalid/post/1001?test=1&token=mock'
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))

async function fixture(t) {
  const root = fs.realpathSync(os.tmpdir())
  const temp = fs.mkdtempDisposableSync(path.join(root, 'zaizai-cli-'))
  const file = name => path.join(temp.path, name)
  const service = start({ dir: file('db'), outputs: file('reports'), interval: 60_000, port: 0 })
  t.after(() => {
    service.stop()
    const resolved = fs.realpathSync(temp.path)
    assert.equal(path.dirname(resolved), root)
    assert.match(path.basename(resolved), /^zaizai-cli-[a-zA-Z0-9]+$/)
    temp.remove()
  })
  await service.ready
  const port = service.server.address().port
  const cli = (...args) => execute(args, { port })
  const pipe = (id, data) => execute(['write', id, '-'], {
    port, stdin: Readable.from([Buffer.from(JSON.stringify(data))])
  })
  const report = (dir, title) => {
    const first = service.input.pool.accounts[0]
    recordReports(dir, 1, {
      id: first.id, url: first.url, status: '已核', at: to, reason: '本地测试',
      boundary: '临时边界证据', posts: [{ url, title, time: to, display: '1100' }]
    })
  }
  return { cli, file, pipe, report, service }
}

test('中文帮助和步骤可离线读取，默认命令只读，参数不能改主机或端口', async t => {
  assert.match(execFileSync(process.execPath, [script, '--help'], { encoding: 'utf8' }), /本机记录/)
  assert.equal((await execute(['fields'])).length, 15)
  assert.equal((await execute(['fields', 'review'])).label, '等时复盘')
  const { cli, service } = await fixture(t)
  const revision = service.store.revision()
  const status = await cli()
  assert.equal(status.kind, 'audit')
  assert.equal((await cli('runs')).length, 1)
  assert.ok(!JSON.stringify(status).includes('"token"'))
  await assert.rejects(cli('new', '--workers', '0'), /分组数/)
  await assert.rejects(cli('new', '--port', '1'))
  await assert.rejects(cli('new', '--host', 'localhost'))
  await assert.rejects(cli('new', '--to', '2024-04-10'), /截止时间/)
  assert.equal(service.store.revision(), revision)
})

test('新轮次、外部分组回报、真实候选编辑、内核顺位和分支草稿', async t => {
  const { cli, file, pipe, report } = await fixture(t)
  const { id, directory } = await cli('new', '--workers', '2', '--to', to, '--title', '临时样本')
  assert.equal(directory, path.join(file('reports'), id))
  assert.equal(read(path.join(directory, 'coverage.json')).length, 180)
  const initial = await cli('status', id)
  assert.equal(initial.title, '临时样本')
  assert.equal(initial.stats.groups, 2)
  assert.equal(initial.stats.reported, 0)
  assert.equal(Date.parse(initial.to) - Date.parse(initial.from), 24 * 3600_000)
  report(directory, '临时作品')
  await cli('refresh')
  assert.equal((await cli('posts', id)).posts[0].url, url)
  const dest = file('首秒.json')
  await cli('view', id, 'post', url, '--out', dest)
  const packet = read(dest)
  assert.equal(packet.base, 0)
  assert.equal(packet.ref, url)
  packet.data = {
    opening: { judgement: '成立', visual: '掌心待开', sound: '半拍停顿' },
    review: {
      grade: 'S', work: url, baseline: '同口径对照', structure: '翻掌落拍', gain: '手势改变光色',
      frame: '4.2 秒', reason: '可见明确变化', gap: '缺后窗', marks: [4, 3, 5, 5, 4],
      femaleOriginal: true, verifiedLikes: 1100, marketEvidence: '模拟专业表现与迁移证据',
      feedback: '模拟评论', remake: 'https://example.invalid/independent'
    }
  }
  fs.writeFileSync(dest, '\uFEFF' + JSON.stringify(packet), 'utf8')
  const saved = await cli('write', id, dest)
  assert.equal((await cli('view', id, 'post', url)).base, saved.seq)
  assert.equal((await cli('rank', id)).rankings.综合[0].grade, 'S')
  const kernel = await cli('view', id, 'kernel', url)
  kernel.data = { line: '翻掌落光', reason: '可识别，回报明确，日常自然，焦点集中', checks: [true, true, true, true], priority: 1 }
  await assert.rejects(pipe(id,kernel),/搜寻前五步/)
  require('./cross-fixture.cjs')(directory)
  for(const worker of [1,2]){
    const group=read(path.join(directory,'coverage.json')).slice(1).filter(a=>a.worker===worker)
    recordReports(directory,worker,group.map(({id,url})=>({id,url,status:'已核',at:to,reason:'边界样本',boundary:'测试边界',posts:[]})))
  }
  await cli('refresh')
  for(const [step,values] of Object.entries({day:{trial:'已读'},scan:{},opening:{},verify:{professional:'前五样本',transfer:'独立复现',spread:'已核同声',feedback:'实测评论'},rank:{}})){
    let p=await cli('view',id,'stage',step)
    Object.assign(p.data,{state:'passed',values})
    await pipe(id,p)
  }
  await pipe(id,{...await cli('view',id,'kernel',url),data:kernel.data})
  assert.equal((await cli('rank', id)).rankings.优先设计, url)
  await assert.rejects(cli('view', id, 'stage', 'design'), /branch/)
  const stage = await cli('view', id, 'stage', 'design', '--branch', url)
  assert.equal(stage.ref, 'design|' + url)
  stage.data.values = { point: '落光', opening: '待核' }
  stage.data.state = 'review'
  await pipe(id, stage)
  assert.equal((await cli('status', id)).flows[url].design, 'review')
  await cli('note', id, '复看原声', '--stage', 'design', '--branch', url, '--url', url, '--label', '待验')
  const dump = JSON.parse(await cli('export', id, 'json'))
  assert.equal(dump.run.notes[0].text, '复看原声')
  assert.equal(dump.run.notes[0].branch, url)
  for (const format of ['csv', 'log']) {
    const output = file(format + '.csv')
    await cli('export', id, format, '--out', output)
    assert.ok(fs.readFileSync(output, 'utf8').includes(url))
  }
  const unchanged = fs.readFileSync(dest)
  await assert.rejects(cli('export', id, 'json', '--out', dest), /已存在/)
  assert.deepEqual(fs.readFileSync(dest), unchanged)
})

test('旧稿、前置证据变化、不同轮次、不同步骤和不完整记录均不能误写', async t => {
  const { cli, file, pipe, report } = await fixture(t)
  const { id, directory } = await cli('new', '--to', to)
  const day = await cli('view', id, 'stage', 'day')
  day.data.values = { trial: '已试读' }
  day.data.state = 'passed'
  const scan = await cli('view', id, 'stage', 'scan')
  await cli('note', id, '只追加一条观察')
  const { seq } = await pipe(id, day)
  day.data.values.trial = '尝试覆盖新版'
  await assert.rejects(pipe(id, day), /版本冲突/)
  assert.equal((await cli('view', id, 'stage', 'day')).base, seq)
  await assert.rejects(pipe(id, scan), /版本冲突/)
  await assert.rejects(pipe(id, { ...day, id: 'wrong' }), /同一轮次/)
  await assert.rejects(pipe(id, { ...day, revision: undefined }), /revision/)
  await assert.rejects(pipe(id, { ...day, ref: 'scan' }), /标识/)
  const broken = file('不完整.json')
  fs.writeFileSync(broken, '{')
  await assert.rejects(cli('write', id, broken), /JSON/)
  report(directory, '旧证据')
  await cli('refresh')
  const post = await cli('view', id, 'post', url)
  post.data.opening = { judgement: '待核' }
  report(directory, '更新后的证据')
  await cli('refresh')
  await assert.rejects(pipe(id, post), /版本冲突/)
  assert.equal((await cli('view', id, 'post', url)).base, 0)
  const current = await cli('view', id, 'post', url)
  current.data.opening = { judgement: '待核' }
  current.data.review = { grade: 'S' }
  await assert.rejects(pipe(id, current), /422/)
})

test('本机响应重定向时中止，不向新路径转发记录', async t => {
  const paths = []
  const redirect = http.createServer((req, res) => {
    paths.push(req.url.split('?')[0])
    req.resume()
    if (paths.at(-1) === '/api/setup') {
      return res.end(JSON.stringify({ health: { service: 'zaizai-studio-v1' }, token: 'test' }))
    }
    res.writeHead(307, { Location: '/must-not-visit' })
    res.end()
  })
  t.after(() => redirect.close())
  await new Promise(resolve => redirect.listen(0, '127.0.0.1', resolve))
  const port = redirect.address().port
  await assert.rejects(execute(['new'], { port }), /拒绝重定向/)
  assert.deepEqual(paths, ['/api/setup', '/api/new'])
})
