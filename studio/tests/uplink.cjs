'use strict'
// Strictly read-only checks of the existing local application. No platform access or real task edits.
const fs=require('node:fs'),path=require('node:path')
const {setTimeout:wait}=require('node:timers/promises')
const {location,rootId}=require('../operations/inspect.cjs')
const {defaultPort}=require('../server.cjs')
const root=path.resolve(__dirname,'../../outputs/studio-v1-qa')
fs.mkdirSync(root,{recursive:true})
const now=()=>new Date().toISOString()
const deadline=Date.parse(process.argv[2]||'')||Date.now()
const out=path.join(root,'health-'+Date.now()+'.jsonl')
const base='http://127.0.0.1:'+defaultPort
const summary={out,started:now(),samples:0,errors:0,until:new Date(deadline).toISOString()}
async function data(route){
 const response=await fetch(base+'/api/'+route,{redirect:'error',signal:AbortSignal.timeout(7000)})
 if(!response.ok)throw Error('Read status '+response.status)
 return response.json()
}
async function once(){
 const t=Date.now(),entry={at:now()}
 try{
   const x=await data('health')
   if(x.service!=='zaizai-studio-v1'||x.rootId!==rootId(location({})))throw Error('Service or dataset mismatch')
   const delay=Date.parse(x.now)-Date.parse(x.lastSweep)
   Object.assign(entry,{started:x.started,delay,revision:x.revision,issues:x.issues.length})
   if(!Number.isFinite(delay)||delay>30000||x.lastError)throw Error('Scan unavailable')
   if(summary.samples%10===0){
     const r=await data('data?id=v1-20261219')
     if(r.run.stats.total!==180||r.run.stats.posts!==126||r.run.stats.updates!==96||Date.parse(r.run.stop)-Date.parse(r.run.start)!==86400000)throw Error('V1 data changed')
     entry.data=true
   }
   entry.ok=true
 }catch(e){summary.errors++;entry.ok=false;entry.error=e.message}
 entry.ms=Date.now()-t
 summary.samples++;fs.appendFileSync(out,JSON.stringify(entry)+'\n')
 if(summary.samples===1)console.log(entry)
 if(summary.samples===1&&!entry.ok)throw Error('First read failed')
}
;(async()=>{
 console.log(summary)
 do{await once();if(Date.now()<deadline)await wait(Math.min(60000,deadline-Date.now()))}while(Date.now()<deadline)
 console.log({...summary,ended:now()})
})().catch(e=>{console.error(e);process.exitCode=1})

