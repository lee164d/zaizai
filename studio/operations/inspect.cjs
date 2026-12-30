'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { createHash } = require('node:crypto')
const { isDeepStrictEqual: equal } = require('node:util')
const { loadPool, loadAudit } = require('../pool/index.cjs')
const { readRun } = require('../bridge/index.cjs')
const { withCardLinks } = require('../red-note.cjs')
const { baseline } = require('../input.cjs')
const { hash, dayOf } = require('../store.cjs')
const sourceHashes = require('./sources.json')

const project = path.resolve(__dirname, '../..')
const home = 'outputs/studio-v1-local'
const dbName = home + '/studio.sqlite'
const reviewNotes = 'outputs/expansion-1219/audit-3/README.md'
const frozen = ['studio/pool/v1.json', 'studio/pool/audit-2026-12-19.json', 'studio/pool/hashes.json']
const daily = /^search-v1-[A-Za-z0-9-]{1,65}$/
const groupFile = /^(?:(?:coverage|cross|cross-queue|search-current|kernels|session|ledger|comment-core-library|w\d+(?:\.receipt)?)\.json|agents\.ndjson|continuation\.md)$/
const must = (condition, message) => { if (!condition) throw Error(message) }

function location({ root = project, outputs = path.join(root, 'outputs'), dir = path.join(outputs, 'studio-v1-local') } = {}) {
  return { root: path.resolve(root), outputs: path.resolve(outputs), dir: path.resolve(dir) }
}

function rootId(base) {
  const keys = [base.root, base.outputs, base.dir].map(p => process.platform === 'win32' ? p.toLowerCase() : p)
  return hash(JSON.stringify(keys)).slice(0, 24)
}

// Relative file names are generated from this installation's fixed V1 list,
// validated run ids, and content hashes. Do not follow paths in imported data.
function regular(root, name) {
  const file = path.join(root, name)
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  must(stat?.isFile(), '文件缺失或路径异常 · ' + name)
  const relative = path.relative(fs.realpathSync.native(root), fs.realpathSync.native(file))
  must(!relative.startsWith('..') && !path.isAbsolute(relative), '路径超出资料目录 · ' + name)
  return file
}

function fingerprint(file) {
  const h = createHash('sha256')
  const block = Buffer.allocUnsafe(Math.min(fs.statSync(file).size + 1, 256 * 1024))
  const fd = fs.openSync(file, 'r')
  let size = 0
  try {
    let n
    while ((n = fs.readSync(fd, block, 0, block.length, null)) > 0) {
      size += n
      h.update(block.subarray(0, n))
    }
  } finally { fs.closeSync(fd) }
  return { size, sha256: h.digest('hex') }
}

// Validate before opening a restored database. The application can safely use
// its own immutable pool modules only when these three records agree.
function validateFrozen(root) {
  const expected = [loadPool(), loadAudit(), require('../pool/hashes.json')]
  for (const [i, name] of frozen.entries()) {
    const actual = JSON.parse(fs.readFileSync(regular(root, name), 'utf8'))
    must(equal(actual, expected[i]), 'V1 名单或快照版本不符 · ' + name)
  }
}

async function reader(dir, action) {
  let file = regular(dir, 'studio.sqlite')
  const sidecars = ['-wal', '-shm', '-journal']
  for (const ext of sidecars) {
    const stat = fs.lstatSync(file + ext, { throwIfNoEntry: false })
    must(!stat || stat.isFile(), '数据库辅助文件路径异常 · ' + ext)
  }
  must(!fs.existsSync(file + '-journal'), '数据库正在切换日志，请稍后重试。')
  let temp, db
  try {
    // When a closed WAL database lacks its sidecars, even opening readOnly
    // would create them. Use a private copy in that case only.
    if (!fs.existsSync(file + '-wal') || !fs.existsSync(file + '-shm')) {
      const stamp = () => ['', ...sidecars].map(ext => {
        const s = fs.statSync(file + ext, { throwIfNoEntry: false, bigint: true })
        return s ? [s.ino, s.mtimeNs, s.size] : null
      })
      const initial = stamp()
      temp = fs.mkdtempSync(path.join(os.tmpdir(), 'zaizai-check-'))
      const copy = path.join(temp, 'studio.sqlite')
      fs.copyFileSync(file, copy, fs.constants.COPYFILE_EXCL)
      if (initial[1]) fs.copyFileSync(file + '-wal', copy + '-wal', fs.constants.COPYFILE_EXCL)
      must(equal(initial, stamp()), '数据库连接状态已变化，请重新检查。')
      file = copy
    }
    db = new DatabaseSync(file, { readOnly: true, timeout: 5000 })
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN')
    return await action(db)
  } finally {
    db?.close()
    if (temp) {
      for (const ext of ['', ...sidecars]) {
        const item = path.join(temp, 'studio.sqlite' + ext)
        if (fs.existsSync(item)) fs.unlinkSync(item)
      }
      fs.rmdirSync(temp)
    }
  }
}

function events(db) {
  must(db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok', '数据库完整性检查未通过。')
  must(!db.prepare('PRAGMA foreign_key_check').get(), '记录指向了不存在的轮次。')
  const runs = db.prepare('SELECT * FROM runs ORDER BY id').all()
  const files = new Map(), previous = new Map(), latest = new Map(), logs = new Map()
  let count = 0, assets = 0
  for (const row of db.prepare('SELECT * FROM events ORDER BY seq').iterate()) {
    const label = '事件 ' + row.seq + ' · '
    const key = JSON.stringify([row.run, row.kind, row.ref])
    must(row.seq === ++count, label + '序号不连续')
    must(row.parent === (previous.get(key) || 0), label + '前版本不符')
    must(hash(row.data) === row.digest, label + '内容摘要不符')
    must(Number.isFinite(Date.parse(row.at)) && Number.isFinite(Date.parse(row.saved)), label + '时间无效')
    let data
    try { data = JSON.parse(row.data) } catch { throw Error(label + '数据无法解析') }
    if (row.kind === 'asset') {
      must(data.id === row.ref && /^[a-f0-9]{64}$/.test(data.sha) && Number.isSafeInteger(data.size) && data.size > 0,
        label + '附件索引异常')
      must(!files.has(data.sha) || files.get(data.sha) === data.size, label + '附件长度不一致')
      files.set(data.sha, data.size)
      assets++
    }
    previous.set(key, row.seq)
    if (row.kind === 'agent') {
      must(row.ref === data.line + '-' + hash(row.data).slice(0, 12), label + '分组登记索引不符')
      logs.set(row.run + '/' + data.line, data)
    }
    if (['run', 'account'].includes(row.kind)) latest.set(key, data)
  }
  const last = db.prepare("SELECT seq FROM sqlite_sequence WHERE name='events'").get()?.seq || 0
  must(last === count, '事件末尾缺失。')
  must(db.prepare("SELECT COUNT(*) n FROM sqlite_schema WHERE type='trigger' AND tbl_name='events' AND name IN ('no_update','no_delete')").get().n === 2, '事件保护规则缺失。')
  return { runs, files, assets, count, logs, get: (...key) => latest.get(JSON.stringify(key)) }
}

function references(pool, audit) {
  const sources = new Map([
    ...frozen.map(name => [name]), [reviewNotes, sourceHashes[reviewNotes]],
    [audit.gallery, audit.gallerySha256], [audit.source, audit.sha256]
  ])
  for (const [k, file] of Object.entries(pool.sources)) sources.set(file, pool.sha256[k])
  for (const x of audit.accounts) sources.set(x.source, x.sha256)
  for (const x of pool.accounts) {
    for (const file of [x.selection.source, x.selection.report, x.followersSource, x.ig?.snapshot]) {
      if (file && !sources.has(file)) {
        must(sourceHashes[file], '缺少 V1 来源校验值 · ' + file)
        sources.set(file, sourceHashes[file])
      }
    }
  }
  return sources
}

// Absolute and project-relative prefixes change after recovery. Keep the
// archived records untouched, comparing just run and filename for this field.
function localRecord(row) {
  return { ...row, source: row.source?.split('/').slice(-2).join('/') }
}

function inspectRun(base, run, registry, add, warnings) {
  const dir = path.join(base.outputs, run.id)
  must(fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory(), '缺少每日轮次目录 · ' + run.id)
  const files = fs.readdirSync(dir).filter(n => groupFile.test(n)).sort()
  for (const name of files) add('outputs/' + run.id + '/' + name, regular(dir, name))
  const live = readRun(dir)
  const errors = live.integrity?.errors || []
  const structural = live.issues.find(x => /^(?:w\d+|kernels)\.json (?:·|需要|应为)|^agents\.ndjson 第 \d+ 行(?:无法解析|分组号无效)/.test(x))
  must(!errors.length && !structural, run.id + ' · ' + (errors.join('。') || structural))
  const plan = live.accounts.map(a => [a.id, a.worker])
  const get = (kind, ref) => registry.get(run.id, kind, ref)
  const hint = run.id + ' · 原始回报与已存事件不一致，请先刷新工作台 · '
  must(live.from === run.start && live.to === run.stop, hint + '24 小时窗口')
  must(equal(get('run', 'plan'), plan), hint + '分组清单')
  for (const a of live.accounts) {
    const row = get('account', a.id)
    if (!row && a.status === 'pending' && !a.posts.length) continue
    must(row && equal(localRecord(a), localRecord(withCardLinks(row))), hint + a.id)
  }
  const storedLog = get('run', 'log-state')
  must((storedLog?.n || 0) === (live.log.at(-1)?.line || 0), hint + '分组登记')
  for (const entry of live.log) {
    const prior = registry.logs.get(run.id + '/' + entry.line)
    must(prior && equal(localRecord(prior), localRecord(entry)), hint + '分组登记第 ' + entry.line + ' 行')
  }
  must(equal(get('run', 'kernels') || {}, live.kernels), hint + '内核')
  for (const issue of live.issues) warnings.push(run.id + ' · ' + issue)
}

function inspect(db, base) {
  const pool = loadPool(), audit = loadAudit()
  const registry = events(db), files = [], warnings = []
  const add = (name, file, sha, size) => {
    const facts = fingerprint(file)
    must(!sha || facts.sha256 === sha, '文件摘要不符 · ' + name)
    must(size == null || facts.size === size, '文件长度不符 · ' + name)
    files.push({ name, file, ...facts })
  }
  const original = references(pool, audit)
  for (const [sha, size] of registry.files) add(home + '/media/' + sha, regular(base.dir, 'media/' + sha), sha, size)
  const pending = new Set(fs.readdirSync(base.outputs, { withFileTypes: true }).filter(x => x.isDirectory() && daily.test(x.name)).map(x => x.name))
  must(registry.runs.some(r => r.id === baseline && r.kind === 'audit'), '缺少专业库 V1 复扫记录。')
  for (const run of registry.runs) {
    const init = registry.get(run.id, 'run', 'init')
    must(Date.parse(run.stop) - Date.parse(run.start) === 86400000 && run.date === dayOf(run.stop)
      && Date.parse(init?.from) === Date.parse(run.start) && Date.parse(init?.to) === Date.parse(run.stop)
      && equal(init?.pool, pool.sha256), '轮次窗口或名单摘要不符 · ' + run.id)
    if (run.id === baseline) {
      must(init.sha256 === audit.sha256 && equal(registry.get(run.id, 'run', 'sealed')?.pool, pool.sha256), '历史复扫摘要不符。')
      for (const x of audit.accounts) {
        const row = registry.get(run.id, 'account', x.id)
        must(row?.source === x.source && row.sha256 === x.sha256 && row.status === x.status &&
          equal(row.posts, x.posts.map(p => ({ ...p, inWindow: true }))), '历史复扫来源不符 · ' + x.id)
      }
    } else {
      must(run.kind === 'live' && daily.test(run.id), '每日轮次标识无效。')
      pending.delete(run.id)
      inspectRun(base, run, registry, add, warnings)
    }
  }
  must(!pending.size, '仍有轮次未同步，请先刷新工作台 · ' + [...pending].join('、'))
  validateFrozen(base.root)
  // Earlier backups contained the 445 original files and no review summary.
  // Never substitute the installation's own copy for a missing local source.
  if (base.root !== project && !fs.existsSync(path.join(base.root, reviewNotes))) {
    original.delete(reviewNotes)
    warnings.push('本副本未附逐席复核说明 · ' + reviewNotes)
  }
  for (const [name, digest] of original) add(name, regular(base.root, name), digest)
  files.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  const summary = {
    runs: registry.runs.length, events: registry.count, assets: registry.assets, media: registry.files.size,
    references: original.size, dailyFiles: files.length - original.size - registry.files.size, warnings
  }
  return { files, summary }
}

module.exports = { project, home, dbName, location, rootId, regular, fingerprint, must, reader, inspect, validateFrozen, references }
