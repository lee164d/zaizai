#!/usr/bin/env node
'use strict'
const http = require('node:http')
const fs = require('node:fs')
const { parseArgs } = require('node:util')
const { stages } = require('./flow/index.cjs')
const { defaultPort } = require('./server.cjs')

const help = `在在制作台 · 本机记录
用法  node studio/cli.cjs 命令 [参数]

  status [轮次]                         查看指定轮次或最近一轮，省略命令时默认只读
  runs                                  查看轮次编号和起止时间
  new [--workers 1] [--title 标题] [--to 带时区的截止时间]
                                        建立过去 24 小时的空轮次，返回 id 和 directory
  refresh                               立即同步本地分组回报
  posts 轮次                            查本轮可审核原帖、首秒和评级
  rank 轮次                             查三榜、待核、内核与设计顺序
  fields [步骤]                         离线查看步骤编号、字段和选项
  view 轮次 post 原帖                  读取首秒与评级
  view 轮次 kernel 原帖                读取综合榜四问与设计顺序
  view 轮次 stage 步骤 [--branch 原帖] 读取步骤，设计及之后按晋级原帖区分
  write 轮次 文件或-                    保存单条 view 记录，- 从标准输入读取
  note 轮次 "内容" [--stage 步骤] [--branch 原帖] [--url 来源] [--label 标签]
  export 轮次 json|csv|log              完整记录、作品表或操作日志

查询及导出可加 --out 新文件，保留已有文件。JSON 使用 UTF-8。
先用 view 加 --out 取单条记录，只改 data，再用 write 写回。遇到版本冲突重新读取核对。
post 的 data 包含 opening 和 review。未核实首秒时填 judgement 为「待核」并留空评级。
kernel 的 data 含 line、checks、reason、priority。暂缓填 0，四问按顺序用 true、false 或 null。
stage 的 data 含 id、branch、state、values、note。状态用 active、review、blocked、hold 或 passed。
示例  node studio/cli.cjs view 轮次 stage day --out 开工.json
      node studio/cli.cjs write 轮次 开工.json

仅连接 127.0.0.1:${defaultPort}，不启动服务或浏览器。分组登记另见 node studio/bridge/record.cjs --help。
`

const commands = {
  status: [0, 1, 'out'], runs: [0, 0, 'out'], new: [0, 0, 'workers', 'title', 'to'],
  refresh: [0, 0], posts: [1, 1, 'out'], rank: [1, 1, 'out'], fields: [0, 1, 'out'],
  view: [3, 3, 'out', 'branch'], write: [2, 2], note: [2, 2, 'stage', 'branch', 'url', 'label'],
  export: [2, 2, 'out']
}
const object = x => x && typeof x === 'object' && !Array.isArray(x)
const serial = x => Number.isSafeInteger(x) && x >= 0
const encode = x => Buffer.isBuffer(x) ? x : Buffer.from(JSON.stringify(x, null, 2) + '\n')
const check = (ok, message) => { if (!ok) throw Error(message) }

// The executable always uses the Studio port. In-process tests can supply a
// numeric ephemeral port. The host and API paths never come from input.
function client(port) {
  check(Number.isInteger(port) && port >= 1 && port <= 65535, '本机端口无效。')
  const hostname = '127.0.0.1'
  const origin = 'http://' + hostname + ':' + port
  function request(endpoint, query, data, token) {
    const body = data && Buffer.from(JSON.stringify(data))
    const headers = body ? {
      Origin: origin, 'X-Studio-Token': token,
      'Content-Type': 'application/json', 'Content-Length': body.length
    } : {}
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname, port, agent: false, path: '/api/' + endpoint + '?' + new URLSearchParams(query),
        method: body ? 'POST' : 'GET', headers, signal: AbortSignal.timeout(30_000)
      }, res => {
        const code = res.statusCode
        if (code >= 300 && code < 400) {
          res.resume()
          return reject(Error('已拒绝重定向，请检查本机制作台。'))
        }
        const chunks = []
        res.on('error', reject)
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const raw = Buffer.concat(chunks)
          if (code === 200 && endpoint === 'export') return resolve(raw)
          let result
          try { result = JSON.parse(raw) } catch { return reject(Error('本机制作台响应格式不正确。')) }
          if (code < 200 || code >= 300) return reject(Error('HTTP ' + code + ' · ' + (result?.error || '操作失败')))
          resolve(result)
        })
      })
      req.on('error', e => reject(e.code === 'ECONNREFUSED'
        ? Error('请先启动本机在在制作台。') : e.name === 'AbortError'
          ? Error('等待本机响应超时，请核对最新记录后再操作。') : e))
      req.end(body)
    })
  }
  async function send(endpoint, data, id) {
    const setup = await request('setup')
    check(setup?.health?.service === 'zaizai-studio-v1' && typeof setup.token === 'string' && setup.token,
      '未识别到本机在在制作台。')
    if (port === defaultPort) {
      const { location, rootId } = require('./operations/inspect.cjs')
      check(setup.health.rootId === rootId(location({})), '当前端口对应另一套资料，未执行写入。请核对启动目录。')
    }
    return request(endpoint, id ? { id } : {}, data, setup.token)
  }
  return { request, send }
}

function target(run, kind, key, branch = '') {
  const ref = kind === 'stage' && branch ? key + '|' + branch : key
  const base = run.versions[kind + ':' + ref] || 0
  const packet = { id: run.id, revision: run.revision, kind, ref, base }
  if (kind !== 'stage') check(!branch, '只有步骤记录使用 --branch。')
  if (kind === 'post') {
    const post = run.accounts.flatMap(a => a.posts).find(p => p.eligible && p.url === key)
    check(post, '请使用 posts 中可审核的原帖链接。')
    packet.data = { opening: post.opening || {}, review: post.review || post.draftReview || {} }
  } else if (kind === 'kernel') {
    check(run.rankings.综合.some(x => x.url === key), '请使用综合榜原帖链接。')
    packet.data = run.kernels[key] || { line: '', checks: [null, null, null, null], reason: '', priority: 0 }
  } else if (kind === 'stage') {
    const index = stages.findIndex(s => s.id === key)
    check(index >= 0, '步骤编号无效，请先用 fields 查看。')
    if (index < 6) check(!branch, '前六步共用一份记录。')
    else if (branch || run.branches.length) check(run.branches.includes(branch), '请用 --branch 指定本轮晋级原帖。')
    const row = run.values.find(x => x.ref === ref)
    packet.data = { id: key, branch, state: row?.state || 'review', values: row?.values || {}, note: row?.note || '' }
  } else throw Error('记录类别应为 post、kernel 或 stage。')
  return packet
}

async function readPacket(file, stdin) {
  const chunks = []
  const stream = file === '-' ? stdin : fs.createReadStream(file)
  let size = 0
  for await (const chunk of stream) {
    size += Buffer.byteLength(chunk)
    check(size <= 2 * 1024 * 1024, '记录文件过大，请只提交一条记录。')
    chunks.push(Buffer.from(chunk))
  }
  const bytes = Buffer.concat(chunks)
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8'
  try { return JSON.parse(new TextDecoder(encoding, { fatal: true }).decode(bytes)) }
  catch { throw Error('无法读取 JSON，请使用 view 保存的完整记录。') }
}

function checkedWrite(run, packet) {
  check(object(packet) && packet.id === run.id && object(packet.data) && serial(packet.base) && serial(packet.revision),
    '请使用同一轮次的完整 view 记录，保留 base 和 revision。')
  const { kind, data, ref, base, revision } = packet
  const item = kind === 'stage' ? target(run, kind, data.id, data.branch) : target(run, kind, ref)
  check(ref === item.ref, '记录标识与步骤或分支不符。')
  if (kind === 'post') check(object(data.opening) && object(data.review), '请同时保留 opening 和 review。')
  const newer = run.timeline.some(event => {
    if (event.seq <= revision) return false
    if (kind === 'post') {
      return event.kind === 'account' && run.accounts.some(a => a.id === event.ref && a.posts.some(p => p.url === ref))
    }
    return ['stage', 'post', 'account', 'kernel'].includes(event.kind) || event.kind === 'run' && event.ref === 'kernels'
  })
  check(item.base === base && revision >= base && revision <= run.revision && !newer,
    '版本冲突，原记录或前置资料已更新。请重新 view 核对，原文件保留。')
  return { kind, ref, base, revision, data }
}

async function execute(argv, { port = defaultPort, stdin = process.stdin } = {}) {
  if (argv.includes('--help') || argv.includes('-h')) return Buffer.from(help)
  const [command = 'status', ...args] = argv
  check(Object.hasOwn(commands, command), '命令无效，请用 --help 查看。')
  const [min, max, ...flags] = commands[command]
  const options = Object.fromEntries(flags.map(key => [key, { type: 'string' }]))
  const { values: opts, positionals } = parseArgs({ args, options, allowPositionals: true })
  check(positionals.length >= min && positionals.length <= max &&
    [...positionals, ...Object.values(opts)].every(s => s.trim()), '请核对参数，可用 --help 查看。')
  const [id, key, ref] = positionals
  const { request, send } = client(port)
  async function commandResult() {
    if (command === 'fields') {
      if (!id) return stages
      const item = stages.find(s => s.id === id)
      check(item, '未找到该步骤。')
      return item
    }
    if (command === 'new') {
      const workers = Number(opts.workers || 1)
      check(Number.isInteger(workers) && workers >= 1 && workers <= 180, '分组数应为 1～180 的整数。')
      const created = await send('new', { workers, title: opts.title, to: opts.to })
      return { id: created.id, directory: created.directory || 'outputs/' + created.id }
    }
    if (command === 'refresh') return send('refresh', {})
    if (command === 'export') {
      check(['json', 'csv', 'log'].includes(key), '导出格式应为 json、csv 或 log。')
      return request('export', { id, format: key })
    }
    if (command === 'note') {
      check(!opts.stage || stages.some(s => s.id === opts.stage), '备注步骤编号无效。')
      return send('write', { kind: 'note', data: { ...opts, text: key }, base: 0 }, id)
    }
    const packet = command === 'write' ? await readPacket(key, stdin) : null
    const { run, runs, health } = await request('data', id ? { id } : {})
    if (command === 'runs') return runs
    if (command === 'view') return target(run, key, ref, opts.branch)
    if (command === 'write') return send('write', checkedWrite(run, packet), id)
    if (command === 'rank') return { id, revision: run.revision, rankings: run.rankings, kernels: run.kernels }
    if (command === 'posts') {
      const posts = run.accounts.flatMap(a => a.posts.filter(p => p.eligible).map(p => ({
        account: a.id, country: a.country, url: p.url, time: p.time, title: p.title,
        display: p.display, opening: p.opening?.judgement, grade: p.review?.grade
      })))
      return { id, revision: run.revision, posts }
    }
    const flows = Object.fromEntries(Object.entries(run.flows).map(([branch, rows]) =>
      [branch, Object.fromEntries(rows.map(row => [row.id, row.state]))]))
    return {
      id: run.id, title: run.title, kind: run.kind, revision: run.revision, source: run.source,
      from: run.start, to: run.stop, stats: run.stats, auto: run.auto, flows, branches: run.branches,
      issues: [...health.issues, ...run.issues], lastSweep: health.lastSweep, lastError: health.lastError
    }
  }
  const result = await commandResult()
  if (!opts.out) return result
  try { await fs.promises.writeFile(opts.out, encode(result), { flag: 'wx', mode: 0o600 }) }
  catch (e) {
    if (e.code === 'EEXIST') throw Error('目标文件已存在，请换用新文件名。')
    throw e
  }
  return { saved: opts.out }
}

module.exports = { execute }
if (require.main === module) {
  execute(process.argv.slice(2)).then(result => process.stdout.write(encode(result))).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}
