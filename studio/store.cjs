'use strict'
const fs=require('node:fs'), path=require('node:path')
const {DatabaseSync,backup}=require('node:sqlite')
const {createHash}=require('node:crypto')
const hash=x=>createHash('sha256').update(x).digest('hex')
const fail=(msg,code=422)=>{const e=new Error(msg); e.codeNumber=code;throw e}
const dayOf=x=>new Date(Date.parse(x)+28800000).toISOString().slice(0,10)
const now=()=>new Date().toISOString()
const dec=r=>r&&({...r,data:JSON.parse(r.data)})
function openStore(dir){
  fs.mkdirSync(dir,{recursive:true})
  const db=new DatabaseSync(path.join(dir,'studio.sqlite'),{timeout:5000})
  db.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;")
  db.exec([
   'CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL, stop TEXT NOT NULL, kind TEXT NOT NULL, created TEXT NOT NULL)',
   'CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, run TEXT NOT NULL REFERENCES runs(id), kind TEXT NOT NULL, ref TEXT NOT NULL, at TEXT NOT NULL, saved TEXT NOT NULL, actor TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, digest TEXT NOT NULL, parent INTEGER NOT NULL)',
   'CREATE INDEX IF NOT EXISTS entry ON events(run,kind,ref,seq DESC)',
   'CREATE INDEX IF NOT EXISTS ledger ON events(run,seq DESC)',
   'CREATE TRIGGER IF NOT EXISTS no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,"immutable");END',
   'CREATE TRIGGER IF NOT EXISTS no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,"immutable");END'
  ].join(';\n')+';')
  const query=s=>db.prepare(s)
  const last=query('SELECT * FROM events WHERE run=? AND kind=? AND ref=? ORDER BY seq DESC LIMIT 1')
  const append=query('INSERT INTO events(run,kind,ref,at,saved,actor,title,data,digest,parent) VALUES(?,?,?,?,?,?,?,?,?,?)')
  const all=query('SELECT * FROM events WHERE run=? ORDER BY seq')
  const view=query('SELECT * FROM events WHERE seq IN (SELECT MAX(seq) FROM events WHERE run=? GROUP BY kind,ref) ORDER BY seq')
  const tick=query('SELECT IFNULL(MAX(seq),0) AS seq FROM events')
  function tx(fn){db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}
  function write(run,kind,ref,data,title,actor,opts={}){
    const previous=last.get(run,kind,ref), payload=JSON.stringify(data), digest=hash(payload)
    if(previous?.digest===digest)return previous.seq
    if(opts.base!=null && opts.base!==(previous?.seq||0))fail('记录已更新，请重新打开后核对。你的草稿仍保留在当前窗口。',409)
    const stamp=now()
    const at=opts.at&&Number.isFinite(Date.parse(opts.at))?new Date(opts.at).toISOString():stamp
    return Number(append.run(run,kind,ref,at,stamp,actor,title,payload,digest,previous?.seq||0).lastInsertRowid)
  }
  return {
   tx,write,dir,db,latest:(...args)=>dec(last.get(...args)),
   run:id=>query('SELECT * FROM runs WHERE id=?').get(id),
   create:(id,title,from,to,kind)=>query('INSERT INTO runs VALUES(?,?,?,?,?,?,?)').run(id,title,dayOf(to),from,to,kind,now()),
   runs:()=>query('SELECT r.*, (SELECT MAX(seq) FROM events WHERE run=r.id) AS revision, (SELECT count(*) FROM events WHERE run=r.id AND NOT (kind=\'run\' AND ref=\'log-state\')) AS journalCount, (SELECT count(*) FROM events WHERE run=r.id AND kind=\'asset\') AS assetCount, (SELECT saved FROM events WHERE run=r.id ORDER BY seq DESC LIMIT 1) AS updated FROM runs r ORDER BY stop DESC, created DESC').all(),
   snapshot:id=>view.all(id).map(dec), history:id=>all.all(id).map(dec),
   event:(id,seq)=>dec(query('SELECT * FROM events WHERE run=? AND seq=?').get(id,seq)),
   journal:id=>query('SELECT seq,kind,ref,at,saved,actor,title,digest,parent FROM events WHERE run=? ORDER BY seq DESC').all(id),
   revision:()=>tick.get().seq,
   backup:file=>backup(db,file),close:()=>db.close()
  }
}
module.exports={openStore,hash,fail,dayOf,now}

