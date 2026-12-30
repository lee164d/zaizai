'use strict'
const fs=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {loadPool,loadAudit}=require('./pool/index.cjs')
const {initRun,readRun}=require('./bridge/index.cjs')
const {hash,fail,dayOf,now}=require('./store.cjs')
const {instant}=require('./bridge/manifest.cjs')
const cross=require('./cross.cjs')
const {isDeepStrictEqual:equal}=require('node:util')
const {withCardLinks}=require('./red-note.cjs')
const baseline='v1-20261219'
const names={observed:'已读主页',checked:'已核边界',blocked:'受阻',partial:'截断',pending:'未回报'}
const labels={unknown:'未知',running:'运行中',completed:'已完成',paused:'暂停',failed:'执行失败',interrupted:'中断',closed:'已关闭',start_failed:'启动失败'}
const field=(s,n=100)=>typeof s==='string'?s.trim().slice(0,n):''
function createInput(db,outputs){
  fs.mkdirSync(outputs,{recursive:true})
  const pool=loadPool(),byId=new Map(pool.accounts.map(x=>[x.id,x])), checked=new Map(), unstable=new Map()
  function baselineRun(){
    if(db.run(baseline))return
    const a=loadAudit()
    db.tx(()=>{
      db.create(baseline,'首版复扫',new Date(a.from).toISOString(),new Date(a.to).toISOString(),'audit')
      db.write(baseline,'run','init',{from:a.from,to:a.to,pool:pool.sha256,source:a.source,sha256:a.sha256,timeBasis:a.timeBasis,scope:a.scope},'复扫窗口锁定 · 专业库 V1','历史导入',{at:a.to})
      for(const x of [...a.accounts].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))){
        const record={...x,reason:'公开主页列表 · '+x.cards+' 张可见卡片。发布时间由作品 ID 估算。',posts:x.posts.map(p=>({...p,inWindow:true}))}
        const title=byId.get(x.id).name+' · '+(x.posts.length?x.posts.length+' 条新帖':'无窗口新帖')
        db.write(baseline,'account',x.id,record,title,'历史导入',{at:x.at})
      }
      db.write(baseline,'run','sealed',{version:pool.version,confirmedAt:pool.confirmedAt,pool:pool.sha256,source:'studio/pool/v1.json'},'确认专业库 V1 · 中日韩各 60 个','名单冻结',{at:pool.confirmedAt})
    })
  }
  function capture(b,title){
    const id=b.id
    if(b.integrity?.errors.length)fail(b.integrity.errors.join('。'))
    const bad=b.issues.find(x=>/^(w\d+|kernels)\.json (?:·|需要|应为)/.test(x))
    if(bad)fail(bad)
    for(const row of [...b.accounts,...b.log,...b.agents])if(row.source)row.source='outputs/'+id+'/'+path.basename(row.source)
    db.tx(()=>{
      let prev=db.run(id)
      if(!prev){
        db.create(id,title||b.title,b.from,b.to,'live')
        db.write(id,'run','init',{from:b.from,to:b.to,pool:pool.sha256,source:'outputs/'+id+'/coverage.json',groups:b.agents.length},'建立 24 小时轮次 · '+b.agents.length+' 个计划分组','本机建档')
      }else if(prev.start!==b.from||prev.stop!==b.to)fail('轮次窗口变动，已保留原始记录。')
      const manifest=db.latest(id,'run','platforms')?.data
      if(manifest){
        const reports=cross.validate(manifest,cross.read(path.join(outputs,id),'cross.json'),b)
        const prior=db.latest(id,'run','cross')?.data||[]
        for(const x of prior){
          const next=reports.find(y=>y.key===x.key)
          if(!next||Date.parse(next.at)<Date.parse(x.at)||x.status==='checked'&&next.status!=='checked')fail('跨平台回报不能回退 '+x.key)
        }
        if(reports.length&&!equal(prior.map(x=>withCardLinks(x)),reports))db.write(id,'run','cross',reports,'跨平台已回报 '+reports.length+' / '+manifest.length,'跨平台')
      }
      const plan=b.accounts.map(x=>[x.id,x.worker])
      const last=db.latest(id,'run','plan')
      if(last&&JSON.stringify(last.data)!==JSON.stringify(plan))fail('分工变化，已保留原始分工。')
      if(!last)db.write(id,'run','plan',plan,'生成分工清单 · 未据此判断任务启动','本机建档')
      for(const x of b.accounts){
        if(!byId.has(x.id))fail('不属于本期的账号')
        if(x.status==='pending'){
          const previous=db.latest(id,'account',x.id)
          if(previous&&previous.data.status!=='pending')fail('w'+x.worker+'.json 缺少已回报的入口 '+x.id+'，保留上次读数。')
          if(!previous&&!x.posts.length)continue
        }
        // A derived card link alone is not a fresh account observation.
        if(x.posts.some(p=>p.sourceHome)&&equal(withCardLinks(db.latest(id,'account',x.id)?.data),x))continue
        const title=byId.get(x.id).name+' · '+names[x.status]+' · '+x.posts.length+' 条记录'
        db.write(id,'account',x.id,x,title,'分组 '+x.worker,{at:x.at})
      }
      const existing=db.latest(id,'run','log-state')?.data||{n:0}
      if((b.log.at(-1)?.line||0)<existing.n)fail('任务日志不完整，保留上次读数，运行状态待核。')
      const before=db.latest(id,'run','kernels')?.data
      if(before&&Object.keys(before).some(u=>!Object.hasOwn(b.kernels||{},u)))fail('外部内核比较缺失，保留上次读数。')
      // Keep each line, even if a batch was written between two refreshes.
      for(const x of b.log){
        const ref=x.line+'-'+hash(JSON.stringify(x)).slice(0,12)
        if(x.line<=existing.n&&db.latest(id,'agent',ref))continue
        db.write(id,'agent',ref,x,(x.name||'分组 '+x.worker)+' · '+(labels[x.rawStatus]||'未知'),'平台登记',{at:x.at})
      }
      if(b.log.length||existing.n){
        const latest=b.agents.filter(x=>x.rawStatus).map(({stale,...x})=>({...x,status:x.rawStatus,reason:b.log.find(i=>i.line===x.line)?.reason||x.reason,
          invalid:x.invalid===true}))
        db.write(id,'run','log-state',{n:b.log.at(-1)?.line||0,latest},'同步任务登记','本机同步')
      }
      if(b.issues.length||db.latest(id,'run','issues'))db.write(id,'run','issues',b.issues,b.issues.length?'发现 '+b.issues.length+' 个数据缺口':'已恢复读取','数据检查')
      if(Object.keys(b.kernels||{}).length||db.latest(id,'run','kernels'))db.write(id,'run','kernels',b.kernels||{},'更新外部适配内核','本机同步')
    })
  }
  function create({to,title,workers}){
    const end=to?instant(to):now()
    if(!end||Date.parse(end)>Date.now()+1000)fail('截止时间须带时区且不晚于现在。')
    if(!Number.isInteger(workers)||workers<1||workers>180)fail('分组数须为 1～180 的整数。')
    const id='search-v1-'+dayOf(end).replaceAll('-','')+'-'+randomUUID().slice(0,8)
    const from=new Date(Date.parse(end)-86400000).toISOString()
    const run=initRun(path.join(outputs,id),{accounts:pool.accounts,workers,from,to:end})
    const list=cross.queue(pool)
    const dir=path.join(outputs,id)
    fs.writeFileSync(path.join(dir,'cross-queue.json'),JSON.stringify(list,null,2),{flag:'wx'})
    fs.writeFileSync(path.join(dir,'cross.json'),'[]',{flag:'wx'})
    capture(run,field(title,55)||'每日搜寻')
    db.tx(()=>{
      db.write(id,'run','platforms',list,'锁定 '+list.length+' 个附加平台入口','本机建档')
      db.write(id,'run','conflicts',cross.conflicts(),'分离归属冲突入口','本机建档')
    })
    return id
  }
  function sweep(force=false){
    const dirs=fs.readdirSync(outputs,{withFileTypes:true}).filter(d=>d.isDirectory()&&/^search-v1-[a-zA-Z0-9-]{1,65}$/.test(d.name))
    const missing=new Set(db.runs().filter(r=>r.kind==='live').map(r=>r.id))
    for(const {name:id} of dirs){
      missing.delete(id)
      const dir=path.join(outputs,id)
      try{
        const files=fs.readdirSync(dir).filter(n=>/^(?:w\d+(?:\.receipt)?\.json|agents\.ndjson|coverage\.json|cross\.json|kernels\.json|search-current\.json)$/.test(n)).sort()
        const meta=files.map(n=>{let s=fs.lstatSync(path.join(dir,n),{bigint:true});return n+':'+s.size+':'+s.mtimeNs+':'+s.ino}).join('/')
        const last=checked.get(id)
        if(!force&&last?.meta===meta&&(Date.now()-last.at)<60000&&!unstable.has(id))continue
        const b=readRun(dir)
        capture(b)
        checked.set(id,{meta,at:Date.now()})
        if(unstable.has(id)||db.latest(id,'run','failure')?.data?.error)db.tx(()=>db.write(id,'run','failure',{error:''},'轮次重新连接','数据检查'))
        unstable.delete(id)
      }catch(e){report(id,e.message)}
    }
    for(const id of missing)report(id,'找不到本轮目录，展示最后成功读取的记录。')
  }
  function report(id,msg){
    const error=field(msg,450)
    if(unstable.get(id)===error)return
    unstable.set(id,error)
    if(db.run(id))db.tx(()=>db.write(id,'run','failure',{error},'读取失败 · 状态待核','数据检查'))
  }
  baselineRun()
  sweep(true)
  return {pool,create,sweep,unstable}
}
module.exports={createInput,baseline,names,labels}


