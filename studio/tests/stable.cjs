'use strict'
// Read one local event stream while taking an isolated online backup. End it after a second heartbeat.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {rootId,location}=require('../operations/inspect.cjs')
const {backup}=require('../operations/index.cjs')
const url='http://127.0.0.1:43180/api/'
async function health(){
 const r=await fetch(url+'health',{redirect:'error',signal:AbortSignal.timeout(5000)})
 assert.equal(r.status,200)
 const x=await r.json()
 assert.equal(x.rootId,rootId(location({})))
 assert.equal(x.service,'zaizai-studio-v1')
 return x
}
async function run(){
 const result={at:new Date().toISOString(),messages:0}
 const before=await health()
 const stream=await fetch(url+'stream',{redirect:'error',signal:AbortSignal.timeout(50000)})
 assert.equal(stream.status,200)
 const reader=stream.body.getReader()
 const temp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'zz-online-copy-'))
 try{
    const consume=async()=>{
      const {done,value}=await reader.read()
      assert.equal(done,false)
      for(const match of Buffer.from(value).toString().matchAll(/data: (.+)/g)){
        const h=JSON.parse(match[1]);assert.equal(h.started,before.started);result.messages++
      }
    }
    await consume()
    const copy=await backup(path.join(temp.path,'verified'))
    const n=result.messages
    while(result.messages<n+2)await consume()
    const after=await health()
    assert.equal(after.started,before.started)
    assert.equal(copy.events,before.revision)
    assert.equal(after.lastError,'')
    Object.assign(result,{started:after.started,events:copy.events,sources:copy.references,ok:true,end:new Date().toISOString()})
    console.log(result)
    fs.writeFileSync(path.resolve(__dirname,'../../outputs/studio-v1-qa/online-backup.json'),JSON.stringify(result,null,2))
 }finally{await reader.cancel();temp.remove()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

