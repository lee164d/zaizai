'use strict'
// Measurement stays outside discovery. The editor can tag a single strong clue.
const day=86400000
const key=u=>String(u).split(/[?#]/)[0].replace(/\/+$/,'')
function tags(p){
  const manual=String(p.review?.topics||p.topics||'').split(/[；;\n]/).map(x=>x.trim()).filter(Boolean)
  const sound=String(p.sound||p.title?.match(/ 使用 (.+?) 创作的/)?.[1]||'').trim()
  return [...new Set([...manual,...(sound&&!/^(原声|original sound|オリジナル楽曲|未知|待核)$/i.test(sound)?['署名 · '+sound]:[])])]
}
function collect(rows){
  const groups=new Map(),seen=new Set()
  for(const p of rows){
    if(!p.eligible||!p.author||!p.url)continue
    const k=key(p.review?.work||p.url)
    if(seen.has(k))continue
    seen.add(k)
    for(const tag of tags(p)){
      if(!groups.has(tag))groups.set(tag,[])
      groups.get(tag).push({author:p.author,url:p.url,time:p.time})
    }
  }
  return groups
}
function market(rows,history=[]){
  const groups=collect(rows),count=a=>new Set(a.map(x=>x.author)).size
  const prior=history.map(x=>({...x,groups:collect(x.rows)}))
  return [...groups].map(([label,works])=>{
    const sound=label.startsWith('署名 · ')
    const past=prior.flatMap(h=>h.groups.get(label)||[])
    const known=new Set(past.map(x=>x.author))
    const added=prior.length?count(works.filter(w=>!known.has(w.author))):null
    const periods=[3,7,30].map(days=>{
      const valid=prior.filter(h=>h.age<=days)
      const matches=valid.flatMap(h=>h.groups.get(label)||[])
      return {days,windows:valid.length,authors:valid.length?count(matches):null}
    })
    return {label,works,sound,authors:count(works),added,periods,past}
  }).filter(x=>!x.sound||x.authors>1)
    .sort((a,b)=>Number(a.sound)-Number(b.sound)||b.authors-a.authors||String(a.label).localeCompare(b.label,'zh'))
}
// Only disjoint complete 24 h windows before the current window. Never count retries as days.
function priorWindows(db,run,ids){
  let before=Date.parse(run.start),end=before
  const out=[]
  for(const r of db.runs().filter(r=>r.kind==='live'&&r.date!==run.date&&Date.parse(r.stop)<=end&&Date.parse(r.start)>=end-30*day).sort((a,b)=>Date.parse(b.stop)-Date.parse(a.stop))){
    if(Date.parse(r.stop)>before||Date.parse(r.stop)-Date.parse(r.start)!==day)continue
    const snapshot=db.snapshot(r.id)
    const accounts=snapshot.filter(x=>x.kind==='account').map(x=>x.data)
    if(accounts.length!==ids.size||accounts.some(x=>!ids.has(x.id)||x.status!=='checked'||!x.boundary))continue
    const latest=ref=>snapshot.find(x=>x.kind==='run'&&x.ref===ref)?.data
    const extra=latest('platforms'),received=latest('cross')||[],flags=latest('conflicts')||{}
    if(extra){
      if(received.length!==extra.length||received.some(x=>x.status!=='checked')||latest('failure')?.error)continue
      const list=require('./pool/index.cjs').loadPool().accounts
      for(const a of accounts){
        const seat=list.find(x=>x.id===a.id)?.seat
        a.posts=require('./cross.cjs').merge(a.posts,received.filter(y=>y.key.startsWith(seat+'/')).flatMap(y=>y.posts),flags[seat])
      }
      if(accounts.some(a=>a.posts.some(p=>p.needsComparison)))continue
    }
    const reviews=new Map(snapshot.filter(x=>x.kind==='post').map(x=>[x.ref,x.data.review]))
    out.push({age:Math.ceil((end-Date.parse(r.start))/day),rows:accounts.flatMap(a=>a.posts.map(p=>({...p,author:a.id,eligible:!p.identityHold&&!p.crossDuplicate&&p.inWindow===true&&!p.pin&&!p.pinned,review:reviews.get(p.url)||p.review})))})
    before=Date.parse(r.start)
  }
  return out
}
module.exports={market,priorWindows}
