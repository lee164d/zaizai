'use strict'
// Isolated long-running validation. Never opens a live database or registers a real worker.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {start}=require('../server.cjs')
const {setTimeout:wait}=require('node:timers/promises')
const until=Date.parse(process.argv[2]||'')||Date.now()+180000
const root=fs.mkdtempSync(path.join(os.tmpdir(),'zz-soak-'))
const outputs=path.join(root,'output')
const file=path.join(root,'checks.jsonl')
const stats={started:new Date().toISOString(),root,mode:'isolated',tests:0,errors:0,notifications:0,restarts:0,worstInterval:0,maxRssMiB:0}
const record=(msg,fields={})=>{let log={at:new Date().toISOString(),msg,...fields};fs.appendFileSync(file,JSON.stringify(log)+'\n');fs.writeFileSync(path.join(root,'status.json'),JSON.stringify({...stats,last:log},null,2))}
;(async()=>{
 console.log('Isolated test:',root, 'until',new Date(until).toISOString())
 let app,url,id,token,source,cancel
 const connect=async()=>{
   app=start({dir:path.join(root,'sqlite'),outputs,port:0,interval:3000})
   url=await app.ready
   token=(await (await fetch(url+'/api/setup')).json()).token
   cancel=new AbortController()
   source=await fetch(url+'/api/stream',{signal:cancel.signal})
   ;(async()=>{try{for await(const b of source.body)stats.notifications+=(b.toString().match(/data:/g)||Buffer.from(b).toString().match(/data:/g)||[]).length}catch{}})()
 }
 const write=async(p,obj)=>{
   let r=await fetch(url+'/api/'+p,{method:'POST',headers:{origin:url,'X-Studio-Token':token,'Content-Type':'application/json'},body:JSON.stringify(obj)})
   let d=await r.json();assert.equal(r.ok,true,d.error);return d
 }
 const read=async p=>{const r=await fetch(url+'/api/'+p);assert.equal(r.status,200);return r.json()}
 await connect()
 id=(await write('new',{workers:3,title:'独立稳定性测试'})).id
 let mark=Date.now(),events=0
 record('start',{id})
 do{
   const t=Date.now()
   try{
     if(stats.tests>0&&stats.tests%60===0){cancel.abort();app.stop();await connect();stats.restarts++}
     const d=await read('data?id='+id)
     assert.equal(d.run.id,id);assert.equal(d.run.stats.posts,0);assert.equal(d.run.stats.running,0)
     assert.equal(d.run.notes.length,events)
     assert.equal(d.run.stats.total,180);assert.equal(d.runs.length,2)
     const a=await read('data?id=v1-20261219')
     assert.equal(a.run.stats.posts,126);assert.equal(a.run.stats.updates,96)
     assert.equal(a.run.notes.length,0)
     assert.equal(a.run.stats.openings,0)
     assert.equal(a.run.stats.frames,7)
     if(stats.tests%5===0){
       await write('write?id='+id,{kind:'note',data:{stage:'day',text:'测试资料 '+stats.tests},base:0})
       events++
     }
     assert.equal((await read('health')).lastError,'')
     stats.tests++
     stats.worstInterval=Math.max(stats.worstInterval,t-mark);mark=t
     stats.maxRssMiB=Math.max(stats.maxRssMiB,Math.round(process.memoryUsage().rss/1048576))
     record('ok',{n:stats.tests,ms:Date.now()-t,events})
   }catch(e){stats.errors++;record('error',{error:String(e.stack)});if(stats.errors>5)break}
   if(Date.now()<until)await wait(Math.min(45000,Math.max(0,until-Date.now())))
 }while(Date.now()<until)
 stats.integrity=app.store.db.prepare('PRAGMA integrity_check').get().integrity_check
 cancel.abort();app.stop();stats.ended=new Date().toISOString()
 record('end');console.log(stats)
 if(stats.errors||stats.integrity!=='ok')process.exitCode=1
})().catch(e=>{console.error(e);record('abort',{error:String(e)});process.exit(1)})

