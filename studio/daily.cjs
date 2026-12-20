'use strict'
// Static, printable local snapshot. No script, remote font, analytics or live URL dependencies.
const {stages}=require('./flow/index.cjs')
const {statusText}=require('./model.cjs')
const {names,labels}=require('./input.cjs')
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';')
const date=t=>Number.isFinite(Date.parse(t))?new Date(Date.parse(t)+28800000).toISOString().slice(0,19).replace('T',' '):'待核'
const label=v=>v===true?'是':v===false?'否':v==null||v===''?'—':typeof v==='object'?JSON.stringify(v):v
function link(s,title){
 try{const u=new URL(s)
 if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)return `<a target="_blank" rel="noopener noreferrer" href="${esc(u.href)}">${esc(title||s)} ↗</a>`
 }catch{}
 return esc(title||label(s))
}
function table(keys,values){
 const row=(v,tag='td')=>'<tr>'+v.map(x=>'<'+tag+'>'+x+'</'+tag+'>').join('')+'</tr>'
 return '<div class="x"><table><thead>'+row(keys,'th')+'</thead><tbody>'+values.map(x=>row(x)).join('')+'</tbody></table></div>'
}
function daily(r,pool,refs,at=new Date().toISOString()){
 const t=r.stats,h=r.rankings,meta=new Map(pool.accounts.map(x=>[x.id,x]))
 const owner=new Map(r.accounts.flatMap(a=>a.posts.map(p=>[p.url,a.name])))
 const phase=(s)=>s.map(x=>stages.find(z=>z.id===x.id)?.label)
 const stamp=`${r.date} · ${r.title}`
 const problem=[...r.issues,...(r.kind==='audit'?refs.issues:[])]
 const imgs=r.kind==='audit'?refs.items:[]
 const reportFiles=new Map(r.attachments.map(x=>['asset:'+x.id,x]))
 const readable=x=>reportFiles.has(x)?'附件 #'+reportFiles.get(x).seq+' · '+esc(reportFiles.get(x).name):link(label(x))
 const branchName=u=>esc(r.kernels[u]?.line||owner.get(u)||u)
 const summary=`<header><div class="eyebrow">在在　/　专业库 V1　　　每日制作记录</div>
 <h1>${esc(stamp)}</h1><p>${date(r.start)} — ${date(r.stop)}　·　北京时间，含截止时刻</p>
 <div class="kpis">${[['读到边界',t.crossed+' / 180'],['更新账号',t.updates],['新帖',t.posts],['首秒已判',t.openings],['晋级设计',r.branches.length]].map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join('')}</div></header>
 <p class="muted">导出于 ${date(at)}　·　版本 #${r.revision}　·　${r.timeline.length} 条可查记录
 ${r.kind==='audit'?'复扫按作品 ID 估算发布时间，首秒和完整内容需独立审核。':''}</p>
 ${problem.length?'<aside>'+problem.map(esc).join('<br>')+'</aside>':''}
 <h2>市场观察</h2>
 ${table(['市场','读到边界','更新','新帖','受阻 / 截断','未回报','首秒已判'],t.markets.map(x=>[x.country,x.crossed+' / '+x.total,x.updates,x.posts,x.blocked+' / '+x.partial,x.total-x.reported,x.openings]))}
 <p>已知链接去重后 ${t.independent} 件作品。${t.frames} 条有关联原帧，${t.skippedOpening} 条有理由略过首秒，${t.posts-t.openings-t.skippedOpening} 条首秒待核。</p>
 <p>${t.groups?'计划 '+t.groups+' 组，累计确认 '+t.workers+' 个不同的子任务，'+t.failedStarts+' 次启动失败。':'没有留存可核实的任务派发记录。'}</p>
 <h2>参考与取舍</h2>
 <p>综合 ${h.综合.length}　·　专项 ${h.专项.length}　·　趋势 ${h.趋势.length}　·　评级待核 ${h.待核}　·　略过 ${h.略过}</p>
 ${['综合','专项','趋势'].map(name=>h[name].length?'<h3>'+name+'</h3>'+table(['原帖','参考','核心看点','理由和缺口','内核与顺序'],h[name].map(x=>{
   const k=r.kernels[x.url]
   return [link(x.url,owner.get(x.url)),esc(x.grade)+(x.score!=null?' · '+esc(x.score):''),esc(x.gain||x.structure),esc([x.reason,x.gap].filter(Boolean).join(' · ')),k?esc(k.line)+'<br>'+esc(k.priority?'顺位 '+k.priority:'暂缓')+' · '+esc(k.reason):'—']
 })):'').join('')}
 ${r.branches.length?'':`<aside>${h.待核||h.内核待评.length?'核验尚未结束。当前没有确认晋级的方案。':'本轮尚未登记晋级方案。'}</aside>`}`
 const phaseList=(items,title)=>{
  const heads=phase(items)
  return `<h3>${title}</h3>${table(['步骤','本版状态','判断、依据和下一步'],items.map((it,i)=>{
   const data=r.values.find(v=>v.seq===it.seq)
   const step=stages.find(o=>o.id===it.id)
   const fields=data?step.fields.filter(f=>![null,'',undefined].includes(data.values[f.key])).map(f=>`<div><small>${esc(f.label)}　</small>${readable(data.values[f.key])}</div>`).join(''):''
   return [esc(heads[i]),`<span class="${it.state}">${esc(statusText[it.state])}</span>${it.seq?'<br><small>#'+it.seq+'</small>':''}`,esc(it.hint||(!data?'未登记':''))+fields]
  }))}`
 }
 const flow=Object.entries(r.flows)
 const workflow='<h2>制作进度</h2>'+phaseList(flow[0][1].slice(0,6),'全轮共同判断')+flow.map(([url,list])=>phaseList(list.slice(6),url?(r.archived.includes(url)?'已归档 · ':'方案 · ')+branchName(url):'后续制作')).join('')
 const pictures=imgs.length?`<h2>留存原帧</h2><p>以下为实际存档的局部时刻。不能据此推断完整动作、音乐或首秒。</p>
 <div class="frames">${imgs.map(x=>{
  const img=refs.files.get(x.id)
  return img?`<figure><img alt="${esc(x.label)}" src="data:${img.type};base64,${img.bytes.toString('base64')}"><figcaption>${link(x.url,x.title)}<br>${esc(x.label)}</figcaption></figure>`:''
 }).join('')}</div>`:''
 const evidence=`${r.notes.length?'<h2>决策与观察</h2>'+r.notes.map(n=>'<p><b>#'+n.seq+' · '+esc(n.label)+'</b> '+esc(n.text)+(n.url?'　'+link(n.url,'来源'):'')+'</p>').join(''):''}
 ${r.attachments.length?'<h2>本机素材索引</h2>'+table(['编号','文件','步骤','入库时间'],r.attachments.map(f=>['#'+f.seq,esc(f.name),esc(stages.find(x=>x.id===f.stage)?.label),date(f.at)])):''}
 ${r.agents.length?'<h2>任务状态快照</h2>'+table(['分组','任务','导出时状态','最近回报','依据'],r.agents.map(a=>[a.id,esc(a.name||'未登记'),esc(labels[a.status]),date(a.at),esc(a.reason)])):''}`
 const details=`<h2>附录 · ${t.total} 个入口</h2><p>原帖与主页可点击。新帖按本轮时间与去重口径列出，历史版本和未入榜的原始字段保存在制作台记录包。</p>${table(['市场','账号与主页','状态','读取时间','窗口原帖'],r.accounts.map(a=>{
   const p=a.posts.filter(q=>q.eligible)
   return [esc(a.country),link(a.url,meta.get(a.id)?.name),esc(names[a.status]),date(a.at),p.length?p.map(x=>link(x.url,x.title||date(x.time))+' '+esc(x.review?.grade||'待核')).join('<br>'):['checked','observed'].includes(a.status)?'无更新':'未核实']
 }))}`
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(stamp)} · 在在日报</title>
 <style>body{margin:auto;max-width:980px;padding:3vw;color:#292637;font-family:"Microsoft YaHei",sans-serif;font-size:14px;line-height:1.6}header{background:#ebe6ff;padding:28px;border-radius:28px}.eyebrow,small,.muted{color:#696478}h1{margin:12px 0 0;line-height:1.24;overflow-wrap:anywhere}h2{margin:32px 0 8px;border-top:2px solid #e9e3f6;padding-top:16px}p{white-space:pre-wrap;overflow-wrap:anywhere}.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.kpis div{padding:14px;background:#fff;border-radius:20px}.kpis b{display:block;font-size:24px;color:#5642bb;font-variant-numeric:tabular-nums}
 .x{overflow:auto}table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:10px;text-align:left;border-bottom:1px solid #eae6f1;vertical-align:top;line-height:1.65;max-width:44ch;overflow-wrap:anywhere;white-space:pre-line}th{background:#f2f0fa;white-space:nowrap}td:first-child,td:nth-child(2){min-width:5em}a{color:#513fbe;text-underline-offset:3px}.passed{color:#18735d}.review,.blocked{color:#a14426}
 aside{background:#ffedda;padding:16px;border-radius:16px}.frames{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}figure{margin:0}img{width:100%;height:240px;object-fit:contain;background:#f6f5fb;border-radius:14px}figcaption{font-size:12px}
 @media screen and (max-width:620px){header{padding:16px}.kpis,.frames{grid-template-columns:1fr 1fr}}
 @page{size:A4;margin:12mm}@media print{body{font-size:10pt;padding:0;print-color-adjust:exact}.kpis b{font-size:14pt}th,td{font-size:8.5pt;padding:5px}tr,figure,.kpis{break-inside:avoid}.x{overflow:visible}h2,h3{break-after:avoid}img{height:150px}a{color:#30287c}}
 </style><main>${summary}${workflow}${evidence}${pictures}${details}</main></html>`
}
module.exports={daily}

