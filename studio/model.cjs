'use strict'
const {stages,validate}=require('./flow/index.cjs')
const {rankRun}=require('./bridge/index.cjs')
const {withCardLinks}=require('./red-note.cjs')
const {fail,now,hash}=require('./store.cjs')
const {randomUUID}=require('node:crypto')
const countries=['中国','日本','韩国']
const valid=x=>typeof x==='string'&&!!x.trim()
const web=x=>{try{return valid(x)&&['https:','http:'].includes(new URL(x).protocol)}catch{return false}}
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const simple=x=>typeof x==='string'||typeof x==='boolean'||Number.isFinite(x)||x===null
const canonical=x=>{try{const u=new URL(x);return u.origin+u.pathname.replace(/\/+$/,'')}catch{return x}}
const packageContext=(values,attachments,branch)=>{
 const beat=values.find(v=>v.id==='beat'&&v.branch===branch)?.values
 return {attachments,branch,duration:beat?.duration,cut:beat?.cut}
}
const phase=(id,branch)=>id+(branch?'|'+branch:'')
const statusText={idle:'待开始',active:'在处理',review:'待核验',blocked:'受阻',passed:'已完成',hold:'已暂缓',skip:'不适用'}
const derivedFields={day:['cutoff'],scan:['cn','jp','kr','posts'],opening:['reviewed','weak','pending'],rank:['s','a','b','c','pending']}
function safeRef(x){
  if(!valid(x)||x.length>2200||/[\x00-\x1f]/.test(x))fail('记录标识不正确')
  return x
}
function stageRef(id,branch,run){
  const n=stages.findIndex(s=>s.id===id)
  if(n<0)fail('找不到对应步骤')
  if(n<6&&branch)fail('前六步使用全榜汇总')
  if(n>=6&&branch&&!run.rankings.表现候选.some(x=>x.url===branch))fail('请重新选择已晋级的候选')
  return phase(id,branch)
}
function model(db,input){
 const all=input.pool.accounts
 const {market,priorWindows}=require('./market.cjs')
 let cacheKey='',prior=[]
 function get(id,clock=Date.now()){
  const run=db.run(id)
  if(!run)fail('轮次不存在',404)
  const rows=db.snapshot(id)
  const map=new Map(rows.map(x=>[x.kind+':'+x.ref,x]))
  const data=(k,n)=>map.get(k+':'+n)?.data
  const byKind=k=>rows.filter(x=>x.kind===k)
  const versions=Object.fromEntries(rows.filter(x=>['stage','post','kernel','account','note'].includes(x.kind)).map(x=>[x.kind+':'+x.ref,x.seq]))
  const plan=new Map(data('run','plan')||[]), issues=[...(data('run','issues')||[])], issue=data('run','failure')?.error
  if(issue)issues.unshift(issue)
  const log=data('run','log-state')?.latest||[]
  const agents=[...new Set(plan.values())].map(n=>{
    const z=log.find(a=>a.worker===n)
    const a=z||{name:'',id:n,worker:n,status:'unknown',reason:'尚无平台登记',rawStatus:'',at:null}
    const age=clock-Date.parse(a.at)
    const stale=a.rawStatus==='running'&&!(age>=0&&age<90000)
    const disabled=!!(issue||a.invalid||!a.at||!a.name||a.invalid||stale||age<0)
    return {...a,status:disabled?'unknown':a.status,stale,reason:[issue?'轮次断开':a.invalid?'登记异常':stale?'已达 90 秒未核验':'',a.reason].filter(Boolean).join(' · ')}
  })
  const pictures=new Set(byKind('asset').filter(x=>x.data.mime?.startsWith('image/')).map(x=>'asset:'+x.ref))
  const sourceAccounts=byKind('account')
  const manifest=data('run','platforms'),links=(data('run','cross')||[]).map(x=>withCardLinks(x,true))
  const flags=data('run','conflicts')||{}
  const cross=manifest?{flags,list:manifest,records:links,checked:links.filter(r=>r.status==='checked').length}:null
  const unique=new Set()
  const accounts=all.map(meta=>{
    const row=withCardLinks(data('account',meta.id),true)
    const x=row||{status:'pending',posts:[]}
    return {...x,id:meta.id,name:meta.name,country:meta.country,platform:meta.platform,url:meta.url,worker:plan.get(meta.id)||null,
      posts:require('./cross.cjs').merge(x.posts||[],links.filter(r=>r.key.startsWith(meta.seat+'/')).flatMap(r=>r.posts),flags[meta.seat]).map(raw=>{
       const local=data('post',raw.url)
       const p={...raw,...(local||{}),url:raw.url,manual:!!local}
       const current=!!(p.inWindow===true&&web(p.url)&&!p.pin&&!p.pinned)
       p.hasOpening=!!(['成立','偏弱'].includes(p.opening?.judgement)&&valid(p.opening?.visual)&&valid(p.opening?.sound))
       p.hasFrame=!!(run.kind==='audit'&&raw.frames?.length)||['f0','f05','f1'].some(k=>pictures.has(p.opening?.[k]))
       p.duplicate=current&&(!!p.crossDuplicate||unique.has(canonical(p.url)))
       if(current)unique.add(canonical(p.url))
       p.eligible=current&&!p.identityHold&&!p.duplicate&&!p.needsComparison
       if(p.review?.grade&&p.review.grade!=='D'&&(!['成立','偏弱'].includes(p.opening?.judgement)||!valid(p.opening?.visual)||!valid(p.opening?.sound))){
         p.draftReview=p.review
         delete p.review
       }
       return p
      })}
  })
  const kernels=Object.fromEntries(byKind('kernel').map(x=>[x.ref,x.data]))
  const fullKernels={...data('run','kernels'),...kernels}
  const rankingAccounts=accounts.map(x=>({posts:x.posts.filter(y=>!y.identityHold&&!y.duplicate&&!y.needsComparison&&web(y.url))}))
  const rankings=rankRun({from:run.start,to:run.stop,accounts:rankingAccounts,kernels:fullKernels})
  const withCounts=a=>{const posts=a.flatMap(x=>x.posts.filter(p=>p.eligible))
    return {total:a.length,reported:a.filter(x=>x.status!=='pending').length,read:a.filter(x=>['observed','checked'].includes(x.status)&&!!x.at).length,
      crossed:a.filter(x=>['observed','checked'].includes(x.status)&&x.at&&x.boundary).length,
      checked:a.filter(x=>x.status==='checked'&&x.at&&x.boundary).length,blocked:a.filter(x=>x.status==='blocked').length,partial:a.filter(x=>x.status==='partial').length,
      updates:a.filter(x=>x.posts.some(y=>y.eligible)).length,posts:posts.length,independent:new Set(posts.map(p=>canonical(p.review?.work||p.url))).size,frames:posts.filter(p=>p.hasFrame).length,
      openings:posts.filter(p=>p.hasOpening).length,
      weak:posts.filter(p=>p.opening?.judgement==='偏弱'&&valid(p.opening?.visual)&&valid(p.opening?.sound)).length}}
  const stats=withCounts(accounts)
  if(cross){
    cross.pending=accounts.flatMap(a=>a.posts).filter(p=>p.needsComparison).length
    cross.duplicates=accounts.flatMap(a=>a.posts).filter(p=>p.crossDuplicate).length
    cross.ready=!issue&&cross.checked===manifest.length&&!cross.pending
  }
  stats.markets=countries.map(country=>({country,...withCounts(accounts.filter(a=>a.country===country))}))
  // A replacement must not erase the original attempt. Count distinct confirmed identities.
  const dispatch=byKind('agent').map(row=>({...row.data,seq:row.seq}))
  const validDispatch=x=>!!(valid(x.name)&&valid(x.reason)&&x.at&&Date.parse(x.at)<=clock&&Object.hasOwn(require('./input.cjs').labels,x.rawStatus))
  const tasks=dispatch.filter(x=>x.worker!==1&&x.name!=='/root'&&validDispatch(x)&&!['start_failed','unknown'].includes(x.rawStatus))
  stats.workers=new Set(tasks.map(x=>x.name)).size
  stats.failedStarts=dispatch.filter(x=>validDispatch(x)&&x.rawStatus==='start_failed').length
  stats.running=new Set(agents.filter(x=>x.worker!==1&&x.name!=='/root'&&x.status==='running').map(x=>x.name)).size
  stats.groups=agents.length
  for(const a of agents)a.stats=withCounts(accounts.filter(x=>x.worker===a.worker))
  const [cn,jp,kr]=stats.markets.map(x=>run.kind==='audit'?x.crossed:x.checked)
  const auto={day:{cutoff:new Date(Date.parse(run.stop)+28800000).toISOString().slice(0,19).replace('T',' ')+' 北京时间'},
    scan:{cn,jp,kr,posts:stats.posts},opening:{reviewed:stats.openings,weak:stats.weak,pending:stats.posts-stats.openings},
    rank:{s:rankings.综合.filter(x=>x.grade==='S').length,a:rankings.综合.filter(x=>x.grade==='A').length,b:rankings.专项.length,c:rankings.趋势.length,pending:rankings.待核}}
  const audit=run.kind==='audit'
  stats.skippedOpening=accounts.flatMap(a=>a.posts).filter(p=>p.eligible&&p.review?.grade==='D'&&!(valid(p.opening?.visual)&&valid(p.opening?.sound)&&['成立','偏弱'].includes(p.opening?.judgement))).length
  auto.opening.pending-=stats.skippedOpening
  if(audit)auto.day.scope='专业库 V1 首版复扫 · 中日韩各 60 个入口。留存主页读数，试读与任务派发未单列。'
  const values=byKind('stage').map(r=>({...r.data,seq:r.seq,at:r.at,actor:r.actor,ref:r.ref}))
  const timeline=db.journal(id).filter(x=>x.ref!=='log-state'||x.kind!=='run')
  const attachments=byKind('asset').map(x=>({...x.data,seq:x.seq,at:x.at}))
  const notes=byKind('note').map(x=>({...x.data,seq:x.seq,at:x.at,actor:x.actor,ref:x.ref}))
  const postUpdates=byKind('post').map(r=>r.seq)
  const listVersion=Math.max(0,map.get('run:cross')?.seq||0,...sourceAccounts.map(r=>r.seq))
  const postVersion=Math.max(listVersion,...postUpdates)
  const decisionVersion=Math.max(postVersion,...byKind('kernel').map(r=>r.seq),map.get('run:kernels')?.seq||0)
  const branches=rankings.表现候选.map(x=>x.url)
  const recordBranches=[...new Set(values.map(x=>x.branch).filter(Boolean))]
  const archived=recordBranches.filter(x=>!branches.includes(x))
  const flows={}
  for(const branch of [...(branches.length?branches:['']),...archived]){
    let stop=false,prior=0,reviewHint=''
    flows[branch]=stages.map((step,i)=>{
      const ref=phase(step.id,i>=6?branch:'')
      const row=map.get('stage:'+ref), manual=row?.data||{}
      const held=manual.state==='hold', prevStop=stop
      let state=manual.state||'idle', hint=manual.note||''
      const basis=Math.max(prior,i===0?0:i===1?listVersion:i<=4?postVersion:decisionVersion)
      let old=!!(row&&manual.state==='passed'&&basis>row.seq)
      if(i>=6&&archived.includes(branch)&&row)old=true
      // Validate old approvals against today's requirements without rewriting the original event.
      if(i>=6&&manual.state==='passed'){
        if(!reviewHint&&validate(step.id,manual.values,packageContext(values,attachments,branch)).length){
          reviewHint='请按现行流程复核「'+step.label+'」，原记录保留'
        }
        if(reviewHint)old=true
      }
      if(!row){
        if(i===0){state=audit||stats.read?'review':'idle';hint=audit?'窗口已固定，缺少单列试读记录':'核对试读与授权范围'}
        if(i===1){
          state=(audit?stats.crossed:stats.checked)===180&&(!cross||cross.ready)?'passed':stats.blocked||stats.partial?'blocked':agents.some(a=>a.status==='running')?'active':stats.reported?'review':'idle'
          hint=stats.crossed+'/180 主入口 · '+(cross?cross.checked+'/'+manifest.length+' 关联入口 · '+cross.pending+' 待判重 · ':'')+stats.posts+' 条新帖'
        }
        if(i===2&&stats.posts){state=auto.opening.pending===0?'passed':'review';hint=stats.openings+'/'+stats.posts+' 首秒已判'+(stats.skippedOpening?' · '+stats.skippedOpening+' 略过':'')}
        if(i===3&&stats.openings)state='review'
        if(i===4&&(auto.rank.s+auto.rank.a+auto.rank.b+auto.rank.c)>0)state='review'
        if(i===5&&rankings.综合.length&&prior>0){state='review';hint='综合榜 '+rankings.综合.length+' 条 · '+rankings.内核待评.length+' 条待比较'}
        if(i>=6&&prevStop)state='skip'
      }
      if(held&&i>=5)stop=true
      if(old){state='review';hint=reviewHint||'依据有新版，请复核本步'}
      if(issue&&i===1)state='blocked'
      if(row)prior=Math.max(prior,row.seq)
      if(state==='active'&&clock-Date.parse(row?.at)>90000){state='review';hint='进度记录已超过 90 秒，待核实'}
      return {id:step.id,state,hint,seq:row?.seq||0,old,ref,basis}
    })
  }
  const historyKey=run.id+'|'+db.runs().filter(x=>x.stop<=run.start).map(x=>x.id+':'+x.revision).join(',')
  if(cacheKey!==historyKey){prior=priorWindows(db,run,new Set(all.map(a=>a.id)));cacheKey=historyKey}
  const signals=market(accounts.flatMap(a=>a.posts.map(p=>({...p,author:a.id}))),prior)
  return {...run,cross,market:signals,revision:rows.at(-1)?.seq||0,accounts,agents,dispatch,stats,rankings,kernels:fullKernels,issues,auto,values,timeline,notes,attachments,versions,flows,branches,archived,source:audit?'studio/pool/audit-2026-12-19.json':'outputs/'+run.id,readError:!!issue}
 }
 function save(id,body){
  if(!record(body)||!record(body.data))fail('需要提交记录内容。')
  let {kind,ref,data,base}=body
  if(!Number.isSafeInteger(base)||base<0)fail('请携带原记录版本号。')
  const current=get(id), agent='本机记录'
  if(!current.readError&&(kind==='kernel'||kind==='stage'&&stages.findIndex(s=>s.id===data.id)>=5)){
    if(!current.flows[current.branches[0]||''].slice(0,5).every(x=>x.state==='passed'))fail('请先完成搜寻前五步并确认三榜，待核期间不进入适配。')
  }
  if(current.readError&&kind!=='note')fail('轮次资料暂不可用，请先检查目录。',409)
  if(body.revision!=null&&body.revision!==current.revision&&['stage','kernel','post'].includes(kind)){
    if(!Number.isSafeInteger(body.revision)||body.revision<0||body.revision>current.revision)fail('记录版本无效，请重新读取。',409)
    const owner=kind==='post'&&current.accounts.find(a=>a.posts.some(p=>p.url===ref&&p.eligible))?.id
    const more=current.timeline.some(t=>t.seq>body.revision&&(kind==='post'?
      t.kind==='account'&&t.ref===owner:['stage','post','account','kernel'].includes(t.kind)||t.kind==='run'&&['kernels','cross'].includes(t.ref)))
    if(more)fail('前置资料已更新，请重新打开并核对。',409)
  }
  let title, payload
  if(kind==='stage'){
   const {id:step,branch='',state,values,note}=data
   ref=stageRef(step,branch,current)
   const stage=stages.find(s=>s.id===step),n=stages.indexOf(stage)
   if(!['active','review','blocked','hold','passed'].includes(state)||!record(values))fail('请确认步骤状态与记录。')
   if(!Object.values(values).every(simple)||!Object.keys(values).every(k=>stage.fields.some(f=>f.key===k)))fail('存在未识别字段。')
   const v={...values,...Object.fromEntries((derivedFields[step]||[]).map(k=>[k,current.auto[step][k]]))}
   if(['blocked','hold'].includes(state)&&!valid(note))fail('请写清受阻或暂缓原因。')
   if(!valid(note)&&!Object.keys(values).some(k=>String(values[k]??'').trim()&&!derivedFields[step]?.includes(k))&&!['passed'].includes(state))fail('请写下实际进展。')
   if(state==='passed'){
    const errors=validate(step,v,packageContext(current.values,current.attachments,branch))
    if(errors.length)fail(errors.join('。'))
    if(step==='scan'&&current.cross&&!current.cross.ready)fail('关联平台未扫完或作品待判重。')
    if(step==='scan'&&(current.kind==='audit'?current.stats.crossed:current.stats.checked)!==180)fail('未读完全部 180 个边界，请保留缺口。')
    if(step==='opening'&&v.pending>0)fail('还有未判断的首秒。请保留待核，或补充作品判断。')
    if(step==='kernel'){
      const critical=current.flows[current.branches[0]||''].slice(0,5).find(x=>x.state!=='passed')
      if(critical)fail('尚未核实「'+stages.find(s=>s.id===critical.id).label+'」。可继续记录，暂不推进制作。')
      if(!current.rankings.表现候选.length||v.decision!=='晋级设计'||!current.branches.includes(v.url))fail('没有已通过四问的 S 级候选，请先完成全榜比较。无晋级时可选暂缓。')
    }
    if(n>=6){
      if(!current.branches.includes(branch))fail('只有通过全榜比较的 S 可进入制作。可保存草稿或暂缓。')
      const needed=current.flows[branch].slice(0,n).find(x=>x.state!=='passed')
      if(needed)fail('请先核实「'+stages.find(s=>s.id===needed.id).label+'」。')
      const conditions={beat:v.mode!=='待核',design:v.opening==='成立',look:['商业优先','内容优先'].includes(v.decision),demo:v.decision==='通过',frames:v.decision==='通过',generate:v.decision==='通过',edit:v.decision==='通过',publish:v.decision==='已发布',review:v.decision==='已对照'}
      if(!conditions[step])fail('本步仍有待核、暂缓或返工，请先保存为待核验。')
    }
   }
   const basis=current.flows[branch||current.branches[0]||'']?.[n]?.basis||0
   payload={id:step,branch,state,basis,values:v,note:String(note??'').trim()}
   title=stage.label+' · '+statusText[state]
  }else if(kind==='post'){
   const account=current.accounts.find(a=>a.posts.some(p=>p.url===ref&&p.eligible))
   if(!account)fail('这条作品不在本轮可核时间范围内。')
   const {opening:o={},review:r={}}=data
   if(!record(o)||!record(r)||!Object.values(o).every(simple)||!Object.entries(r).every(([k,x])=>simple(x)||k==='marks'&&Array.isArray(x)&&x.length===5&&x.every(simple)))fail('请检查首秒和分榜内容。')
   if(!['成立','偏弱','待核'].includes(o.judgement))fail('请选择首秒判断。')
   if(o.judgement!=='待核'&&(!valid(o.visual)||!valid(o.sound)))fail('请分别记录静音期待和开声后的实际感受。')
   if(r.grade&&!['S','A','B','C','D'].includes(r.grade))fail('无效的参考级别。')
   if(r.grade==='D'&&!valid(r.reason))fail('请写明略过的依据。')
   if(r.grade&&r.grade!=='D'){
     if(o.judgement==='待核')fail('请先核实首秒，未完成时保留待核。')
     if(r.grade==='S'&&!web(r.remake))fail('请附独立改拍的完整原帖链接。')
     if(!web(r.work))fail('请填写原作链接。')
     const score=rankRun({accounts:[{posts:[{url:ref,time:current.stop,review:r}]}],from:current.start,to:current.stop})
     if(score.待核)fail('评级资料未齐。核对相对表现、结构、看点、帧位、依据与该榜必填项，或保留为待核。')
   }
   payload={opening:o,review:r}; title=account.name+' · '+(r.grade?'参考 '+r.grade:'首秒'+o.judgement)
  }else if(kind==='kernel'){
   const post=current.rankings.综合.find(x=>x.url===ref)
   if(!post)fail('只比较本轮综合榜作品。')
   const {line,checks,reason,priority}=data
   if(!valid(line)||!valid(reason)||!Array.isArray(checks)||checks.length!==4||!checks.every(x=>[true,false,null].includes(x))||!Number.isInteger(priority)||priority<0||priority>5)fail('补充一句话、四问、取舍和设计顺序。')
   if(priority>0&&(post.grade!=='S'||!checks.every(x=>x===true)))fail('只有四问全部成立的 S 可以晋级。')
   if(priority>0&&current.rankings.综合.some(x=>x.url!==ref&&current.kernels[x.url]?.priority===priority))fail('这个设计顺序已经使用。')
   payload={line,checks,reason,priority};title='内核比较 · '+(priority?'顺位 '+priority:'暂缓')
  }else if(kind==='note'){
   ref=randomUUID()
   if(!valid(data.text))fail('请写明观察或结论。')
   if(data.url&&!web(data.url))fail('请填写完整的网页链接。')
   const item=stages.find(x=>x.id===data.stage)
   payload={stage:item?.id||'',text:data.text.trim(),url:data.url||'',label:String(data.label||'观察').slice(0,20),branch:String(data.branch||'')}
   title=(item?item.label+' · ':'')+payload.text.slice(0,45)
  }else fail('未知记录类型。')
  return db.tx(()=>db.write(id,kind,safeRef(ref),payload,title,agent,{base}))
 }
 return {get,save}
}
module.exports={model,countries,statusText,derivedFields,web}

