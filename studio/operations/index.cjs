#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { parseArgs, isDeepStrictEqual: equal } = require('node:util')
const { DatabaseSync, backup: onlineBackup } = require('node:sqlite')
const { hash } = require('../store.cjs')
const { home, dbName, location, regular, fingerprint, must, reader, inspect } = require('./inspect.cjs')

const format = 'zaizai-studio-backup-v1'
const help = [
  'node studio/operations/index.cjs check [--root 项目目录] [--outputs 轮次总目录] [--dir 数据目录]',
  'node studio/operations/index.cjs backup [新备份目录] [--root 项目目录] [--outputs 轮次总目录] [--dir 数据目录]',
  'node studio/operations/index.cjs verify 备份目录',
  'node studio/operations/index.cjs restore 备份目录 另一空目录',
  '备份和恢复均不覆盖已有文件。未指定备份目录时使用项目下的 backups/时间戳。'
].join('\n')

function destination(input, excluded) {
  must(typeof input === 'string' && input.trim(), '需要指定空目录。')
  const target = path.resolve(input)
  let ancestor = target
  while (!fs.existsSync(ancestor)) {
    const parent = path.dirname(ancestor)
    must(parent !== ancestor, '目标目录不可用。')
    ancestor = parent
  }
  const canonical = path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, target))
  for (const source of excluded) {
    const relative = path.relative(fs.realpathSync(source), canonical)
    must(path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep), '请将目标放在来源目录之外。')
  }
  const stat = fs.lstatSync(target, { throwIfNoEntry: false })
  must(!stat || (stat.isDirectory() && !fs.readdirSync(target).length), '目标不是空目录，已保留原有内容。')
  if (!stat) fs.mkdirSync(target, { recursive: true })
  return target
}

function copy(files, target) {
  const block = Buffer.allocUnsafe(1024 * 1024)
  for (const { file, name, size, sha256 } of files) {
    const dest = path.join(target, name)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    const source = fs.openSync(file, 'r')
    try {
      const output = fs.openSync(dest, 'wx')
      try {
        let n
        while ((n = fs.readSync(source, block, 0, block.length, null)) > 0) {
          fs.writeFileSync(output, block.subarray(0, n))
        }
        fs.fsyncSync(output)
      } finally { fs.closeSync(output) }
    } finally { fs.closeSync(source) }
    const value = fingerprint(dest)
    must(value.size === size && value.sha256 === sha256, '复制期间来源发生变化或写入失败 · ' + name)
  }
}

async function check(options) {
  const base = location(options)
  return reader(base.dir, db => inspect(db, base).summary)
}

async function backup(target, options) {
  const base = location(options)
  if (target == null) target = path.join(path.dirname(base.outputs), 'backups', new Date().toISOString().replace(/[:.]/g, '-'))
  const dest = destination(target, [base.outputs, base.dir])
  const file = path.join(dest, dbName)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  // Reserve our new file exclusively. Never use the online backup API on
  // an existing file chosen by the caller.
  fs.closeSync(fs.openSync(file, 'wx'))
  await reader(base.dir, db => onlineBackup(db, file))
  // A portable archive cannot depend on WAL files. This change is made
  // only to our new private backup, never to the running database.
  const snapshot = new DatabaseSync(file)
  let inventory
  try {
    must(snapshot.prepare('PRAGMA journal_mode=DELETE').get().journal_mode === 'delete', '备份无法合并日志。')
    snapshot.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF')
    inventory = inspect(snapshot, base)
  } finally { snapshot.close() }
  const fd = fs.openSync(file, 'r+')
  try { fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  copy(inventory.files, dest)
  const files = [{ name: dbName, ...fingerprint(file) }, ...inventory.files.map(({ file, ...facts }) => facts)]
  const manifest = { format, created: new Date().toISOString(), summary: inventory.summary, files }
  const text = JSON.stringify(manifest, null, 2) + '\n'
  // A directory without both of these final files is not a valid backup.
  fs.writeFileSync(path.join(dest, 'manifest.json'), text, { flag: 'wx', flush: true })
  fs.writeFileSync(path.join(dest, 'manifest.sha256'), hash(text) + '\n', { flag: 'wx', flush: true })
  return verify(dest)
}

async function validated(input) {
  const root = path.resolve(input)
  const text = fs.readFileSync(regular(root, 'manifest.json'), 'utf8')
  must(hash(text) === fs.readFileSync(regular(root, 'manifest.sha256'), 'utf8').trim(), '备份目录清单已变化。')
  const manifest = JSON.parse(text)
  must(manifest.format === format && Array.isArray(manifest.files), '备份格式无效。')
  const db = regular(root, dbName)
  const database = { name: dbName, ...fingerprint(db) }
  must(equal(manifest.files[0], database), '备份数据库摘要不符。')
  for (const ext of ['-wal', '-shm', '-journal']) must(!fs.existsSync(db + ext), '备份含额外数据库日志，请使用未经运行的原始备份。')
  // The manifest is never a copy plan. Rebuild the list using V1, SQLite
  // and the approved file names, then compare the whole list to it.
  const base = location({ root })
  const { summary, files } = await reader(base.dir, handle => inspect(handle, base))
  files.unshift({ ...database, file: db })
  must(equal(manifest.files, files.map(({ file, ...rest }) => rest)), '文件缺失或备份摘要不符。')
  return { files, report: { ...summary, directory: root, created: manifest.created, files: files.length } }
}

async function verify(source) { return (await validated(source)).report }

async function restore(source, target) {
  const { files: [database, ...files] } = await validated(source)
  const dest = destination(target, [source])
  // Publish the database only after all its dependencies have been copied.
  copy([...files, database], dest)
  const summary = await check({ root: dest })
  return { ...summary, directory: dest, dir: path.join(dest, home), outputs: path.join(dest, 'outputs') }
}

async function cli() {
  const { values, positionals: args } = parseArgs({
    allowPositionals: true,
    options: { root: { type: 'string' }, outputs: { type: 'string' }, dir: { type: 'string' }, help: { type: 'boolean' } }
  })
  if (values.help || !args.length) return console.log(help)
  const [task, first, second] = args
  let result
  if (task === 'check' && args.length === 1) result = await check(values)
  else if (task === 'backup' && args.length <= 2) result = await backup(first, values)
  else if (task === 'verify' && args.length === 2 && !Object.keys(values).length) result = await verify(first)
  else if (task === 'restore' && args.length === 3 && !Object.keys(values).length) result = await restore(first, second)
  else throw Error(help)
  console.log(JSON.stringify(result, null, 2))
}
if (require.main === module) cli().catch(error => { console.error('未完成 · ' + error.message); process.exitCode = 1 })
module.exports = { check, backup, verify, restore }
