'use strict'
// Build a month of 24-hour windows out of isolated test reports, without joining any real scan queue.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
const {openStore}=require('../store.cjs'),{createInput}=require('../input.cjs'),{model}=require('../model.cjs')
const {recordReports}=require('../bridge/record.cjs')
const {backup,restore}=require('../operations/index.cjs')
const rounds=Number(process.argv[2]||3),period=Number(process.argv[3]||0)
assert.ok(Number.isInteger(rounds)&&rounds>0&&rounds<=32&&period>=0&&period<=620000)
const logs=path.resolve(__dirname,'../../outputs/studio-v1-qa')
fs.mkdirSync(logs,{recursive:true})
const file=path.join(logs,'archive-'+rounds+'.jsonl')
const iso=t=>new Date(t).toISOString()
const status=(data)=>fs.appendFileSync(file,JSON.stringify({at:iso(Date.now()),...data})+'\n')
async function run(){
 const root=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'zz-archive-'))
 const dir=path.join(root.path,'store'),outputs=path.join(root.path,'reports')
 let db
 const names=[]
 try{
   const begin=Date.now()
   console.log(file)
   for(let i=0;i<rounds;i++){
     if(i&&period)await wait(Math.max(0,begin+i*period-Date.now()))
     const started=Date.now()
     db=openStore(dir)
     const input=createInput(db,outputs),app=model(db,input),reopen=Date.now()-started
     const to=Date.UTC(2026,9,i+1,14,0,0)
     const id=input.create({to:iso(to),workers:1,title:'本机验收隔离日 '+(i+1)})
     const folder=path.join(outputs,id);names.push(id)
     const items=input.pool.accounts.map((a,k)=>({
       id:a.id,url:a.url,at:iso(to+123456),status:'已核',reason:'本机隔离回报',
       boundary:{time:iso(to-86400000),url:'https://example.invalid/'+i+'/'+k+'/boundary'},
       posts:[{url:'https://example.invalid/'+i+'/'+k+'/new',time:iso(to-k*500),title:'临时样本 '+i+'·'+k},
         {url:'https://example.invalid/'+i+'/'+k+'/out',time:iso(to-86400000),title:'边界样本'}]
     }))
     recordReports(folder,1,items)
     input.sweep()
     const now=app.get(id)
     assert.equal(now.stats.checked,180)
     assert.equal(now.stats.posts,180)
     assert.equal(now.stats.updates,180)
     assert.equal(now.stats.independent,180)
     assert.equal(now.stats.openings,0)
     assert.equal(now.stats.running,0)
     assert.equal(now.notes.length,0)
     assert.equal(now.rankings.综合.length,0)
     app.save(id,{kind:'note',base:0,data:{stage:'scan',text:'回放编号 '+i}})
     const n=db.revision(),start=Date.now()
     input.sweep()
     const warm=Date.now()-start
     assert.equal(db.revision(),n)
     assert.equal(db.runs().length,i+2)
     const read=Date.now()
     for(const x of new Set([0,i,Math.floor(i/2)])){
       const old=app.get(names[x])
       assert.equal(old.notes.length,1)
       assert.equal(old.notes[0].text,'回放编号 '+x)
       assert.equal(old.stats.posts,180)
       assert.equal(Date.parse(old.stop)-Date.parse(old.start),86400000)
     }
     const latency=Date.now()-read
     assert.equal(app.get('v1-20261219').stats.posts,126)
     status({ok:true,round:i+1,reopenMs:reopen,warmSweepMs:warm,lookupMs:latency,revision:n,elapsed:Date.now()-started})
     if(i===rounds-1){
       const copy=path.join(root.path,'archives'),target=path.join(root.path,'reopened')
       const snap=await backup(copy,{dir,outputs})
       assert.equal(snap.events,n);assert.equal(snap.runs,rounds+1)
       const recovered=await restore(copy,target)
       const other=openStore(recovered.dir)
       try{
        const merged=createInput(other,recovered.outputs),view=model(other,merged)
        assert.equal(other.revision(),n)
        for(const [x,ref] of names.entries()){
          const obj=view.get(ref)
          assert.equal(obj.stats.posts,180)
          assert.equal(obj.notes[0].text,'回放编号 '+x)
        }
        assert.equal(other.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
       }finally{other.close()}
       status({restored:rounds,events:n,reportFiles:snap.dailyFiles,ok:true})
     }
     db.close();db=null
   }
 }finally{db?.close();root.remove()}
}
run().then(()=>console.log('passed',rounds)).catch(e=>{status({ok:false,error:String(e.stack)});console.error(e);process.exitCode=1})

