'use strict'
const {restore,verify}=require('../operations/index.cjs')
const {start}=require('../server.cjs')
const os=require('node:os'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
async function test(){
  const key=process.argv[2]
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(key))throw Error('Specify an existing timestamped backup name.')
  const input=path.resolve(__dirname,'../../backups',key),out=path.resolve(__dirname,'../../outputs/studio-v1-qa/restore-day.json')
  const before=await verify(input)
  const temp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'zz-restore-'))
  let db
  try{
    const root=path.join(temp.path,'working')
    await restore(input,root)
    db=start({root,port:0})
    const url=await db.ready
    const read=async p=>await (await fetch(url+'/api/'+p,{redirect:'error'})).json()
    const {run,runs}=await read('data?id=v1-20261219')
    const setup=await read('setup')
    const s=db.status()
    assert.equal(s.revision,before.events)
    assert.equal(runs.length,before.runs)
    assert.equal(run.stats.total,180)
    assert.equal(run.stats.posts,126)
    assert.equal(run.stats.updates,96)
    assert.equal(setup.images.length,12)
    assert.equal(run.stats.frames,7)
    assert.deepEqual(s.issues,[])
    const h=await fetch(url+'/api/daily?id=v1-20261219')
    const report=await h.text()
    assert.equal(h.status,200)
    assert.ok(report.includes('缺少单列试读记录'))
    assert.equal(report.match(/<img /g).length,12)
    for(const f of setup.images){
      const data=await (await fetch(url+'/api/frame?file='+f.id)).arrayBuffer()
      assert.equal(require('node:crypto').createHash('sha256').update(Buffer.from(data)).digest('hex'),f.id)
    }
    const result={verifiedAt:new Date().toISOString(),copy:key,mode:'restored in disposable directory',...before,accounts:run.stats.total,posts:run.stats.posts,frames:setup.images.length,integrity:db.store.db.prepare('PRAGMA integrity_check').get().integrity_check}
    assert.equal(result.integrity,'ok')
    fs.writeFileSync(out,JSON.stringify(result,null,2));console.log(result)
  }finally{db?.stop();temp.remove()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

