import {out,meta,state as S,nav,icon,btn,tool,chip,num,E,pill,agentName,effective,running,when,dateStr,windowText,flow,step,currentStep,stageIcons,phaseGroups,phaseNames,tones,icoState,preview,empty,realNow} from './base.js'
export function rail(){
  return `<a class="mark" href="#home" title="在在 Studio · 总览"><img src="/mark.svg" alt="在在"></a><div class="navitems">${nav.map(([k,n,i])=>`<a href="#${k}" ${k===S.page?'aria-current="page"':''}><span>${icon(i)}</span>${n}</a>`).join('')}</div>
  <div class="navEnd">${tool('help','使用说明','help')}</div>`
}
export function bar(){
 const r=S.run, idx=S.runs.findIndex(x=>x.id===r.id)
 return `<div class="brand">在在 <span>Studio</span></div>
 <div class="datebox">
 ${btn(dateStr(r.stop,'day').replace(/-/g,'.'),'dates','calendar_month','datechoose')}
 ${tool('expand_more','选择日期与轮次','dates')}
 </div>
 <div class="spacer"></div><button class="signal" data-act="health" id="signal"></button>
 <div class="bar-tools">${tool('search','查找账号、作品或记录  Ctrl + K','find')+tool('download','导出与备份','export')+tool(document.documentElement.dataset.theme==='dark'?'light_mode':'dark_mode','切换明暗主题','theme')+tool('help','使用说明','help','','mobilehelp iconbtn')}</div>
 ${btn('新建轮次','new','add','btn primary newrun')}`
}
export function liveBadge(){
  const offline=!S.connected, trouble=!!(S.health.lastError||S.health.issues?.length||S.run.issues.length)
  return `<i class="dot ${offline?'off':trouble?'warn':''}"></i>${offline?'连接中断':trouble?'同步待核':'实时同步'}`
}
export function heading(title,side=''){
 const r=S.run
 return `<div class="headrow"><div><h1>${E(title)}${r.kind==='audit'?pill('V1 复扫','lav'):pill('专业库 V1','lav')}</h1>
 <div class="context"><button data-act="dates">${E(r.title)}${icon('expand_more')}</button><span class="separator"></span><span title="北京时间，含截止点">${E(windowText(r))}</span> <span>· 24 小时</span></div></div><div class="actions">${side}</div></div>`
}
function hero(){
 const {stats:t,rankings:r}=S.run
 const n=t.posts-t.openings-t.skippedOpening
 const next=currentStep(), index=flow().indexOf(next), ready=t.crossed===180&&(!S.run.cross||S.run.cross.ready)
 let score=ready?t.posts:t.crossed,label=ready?'条新帖':'个已读到边界',cap=ready?'窗口作品':'主页进度'
 let action=ready?'查看新帖':'查看账号',target=ready?'works':'accounts'
 const hint=ready?`<b>${t.updates}</b> 个账号更新<span class="gapdot">·</span><b>${n}</b> 条待审首秒`:`<b>${t.total}</b> 个账号<span class="gapdot">·</span>已发现 <b>${t.posts}</b> 条新帖`
 return `<article class="hero">
   <div class="hero-text"><div class="hero-top">${icon('movie_filter')}${cap}</div>
   <div class="headline"><strong>${num(score)}</strong><span>${label}</span></div>
   <div class="hero-hint">${hint}</div>
   ${btn(action,'nav','arrow_forward','btn primary arrowend',target)}
   </div><img class="mascot" alt="" src="/cat.svg"></article>`
}
function market(){
 const t=S.run.stats
 const key=S.chart==='boundary'?'crossed':'updates'
 const groups=t.markets
 return `<article class="card market"><div class="line"><h2>三国覆盖</h2>
  <div class="seg small">${[['updates','有更新'],['boundary','读到边界']].map(([v,s])=>`<button data-act="chart" data-v="${v}" aria-pressed="${key==='updates'?v===key:v==='boundary'}">${s}</button>`).join('')}</div></div>
  <div class="countrydata">
  <button class="chart" data-act="nav" data-v="accounts" aria-label="查看账号覆盖">
  <svg viewBox="0 0 176 176" aria-hidden="true">${groups.map(({[key]:n},i)=>`<g transform="rotate(-90 88 88)"><circle cx="88" cy="88" r="${78-15*i}" class="track"/><circle cx="88" cy="88" r="${78-15*i}" class="ring c${i}" pathLength="100" stroke-dasharray="${n/60*100} 100" ${n?'':'style="display:none"'}/></g>`).join('')}</svg>
  <div><strong>${t[key]}</strong><small>/ 180</small></div></button>
  <div class="countries"><div class="country eyebrow"><span>市场</span><span>账号</span><span>新帖</span></div>
  ${groups.map((m,i)=>`<button data-act="country" data-v="${m.country}" class="country"><span><i class="swatch c${i}"></i>${m.country}</span><span>${m[key]}<small> / 60</small></span><b>${m.posts}</b></button>`).join('')}</div>
 </div></article>`
}
export function branchChooser(){
 const r=S.run
 return r.branches.length||r.archived.length?`<div class="branchline"><label>${icon('conversion_path')} 适配方案</label><select aria-label="适配方案" data-filter="branch">${[...(r.branches.length?r.branches:['']),...r.archived].map(u=>`<option value="${E(u)}" ${S.branch===u?'selected':''}>${u?E((r.archived.includes(u)?'已归档 · ':'顺位 '+r.kernels[u]?.priority+' · ')+(r.kernels[u]?.line||u)):'全榜概况'}</option>`).join('')}</select></div>`:''
}
export function chain(full=false){
 const data=flow(),done=data.filter(s=>s.state==='passed').length,next=currentStep()
 return `<article class="card pipeline ${full?'full':''}">
  <div class="line"><div class="line start"><h2>${full?'全部步骤':'制作流程'}</h2>${pill(done+' / '+data.length+' 完成','neutral')}</div>
  ${full?btn('记一笔','note','add','btn soft'):btn('全部步骤','nav','arrow_forward','inline arrowend','flow')}</div>
  ${branchChooser()}
  <div class="steps">${phaseGroups.map((g,i)=>{
   const rows=data.filter(x=>step(x.id).group===g)
   const groupDone=rows.filter(x=>x.state==='passed').length
   return `<section class="phase ${tones[i]}"><div class="phasehead"><span>${icon(['travel_explore','auto_awesome','movie','send'][i])}${phaseNames[i]}</span><small>${groupDone}/${rows.length}</small></div>
    <div class="stepgroup">${rows.map(x=>{
      let j=data.indexOf(x),s=step(x.id),focus=next===x&&x.state!=='passed'
      return `<button class="step ${x.state} ${focus?'focus':''}" title="${E(x.hint||s.description)}" data-act="step" data-v="${s.id}">
        <span class="stepstatus">${icon(full?stageIcons[j]:icoState(x.state))}</span>
        <span class="steptext"><b>${s.label}</b>${full?`<small>${E(x.hint||s.description)}</small>`:''}</span>
        ${full?pill(S.setup.statusText[x.state],x.state,icoState(x.state)):focus?icon('chevron_right'):''}
       </button>`}).join('')}</div></section>`
  }).join('')}</div>
  ${full?'':`<div class="next"><span>${icon('center_focus_strong')}${next.state==='passed'?'最后一步':'当前步骤'}　<b>${step(next.id).label}</b></span>${btn(next.hint||'打开记录','step','chevron_right','inline arrowend',next.id)}</div>`}</article>`
}
export function logItem(e,short=false){
 const [i,t]=({run:['inventory_2','violet'],agent:['hub','blue'],account:['person','teal'],stage:['checklist','violet'],note:['edit_note','peach'],asset:['folder','blue'],kernel:['lightbulb','peach'],post:['movie','violet']})[e.kind]||['info','blue']
 return `<button data-act="event" data-v="${e.seq}" class="event ${short?'compact':''}"><span class="eic ${t}">${icon(i)}</span><span><b>${E(e.title)}</b><small>${E(e.actor)}　·　#${e.seq}${e.parent?'　·　修订':''}</small></span>${when(e.at,short?'min':'full')}${short?'':icon('chevron_right')}</button>`
}
function recent(){
 return `<article class="card activity"><div class="line"><h2>最近动态</h2>${tool('arrow_forward','全部记录','nav','log')}</div><div class="events">${S.run.timeline.slice(0,4).map(x=>logItem(x,true)).join('')}</div>${btn('添加记录','note','add','btn soft stretch')}</article>`
}
function metrics(){
 const t=S.run.stats,r=S.run.rankings,done=t.crossed
 const items=[
  ['账号覆盖',done,' / 180','accounts','group','按实读到窗口边界统计'],
  ['候选入榜',r.综合.length+r.专项.length+r.趋势.length,' 条','ranking','workspace_premium','综合、专项与趋势三榜'],
  ['素材留档',S.run.attachments.length+(S.run.id===S.setup.baseline?S.setup.images.length:0),' 份','library','photo_library','可追溯素材与截图'],
  ['运行中 Agent',t.groups?running():'—',t.groups?' / '+t.workers:' 未登记','agents','hub','当前运行 / 确认曾启动的子任务']
 ]
 return `<section class="statsbar">${items.map(([s,n,u,p,i,h],j)=>`<button class="stat" title="${h}" data-act="nav" data-v="${p}"><span class="tileicon ${tones[j]}">${icon(i)}</span><span><span>${s}</span><strong ${j===3?'id="running"':''}>${n}</strong><small>${u}</small></span>${icon('chevron_right')}</button>`).join('')}</section>`
}
function changes(){
 const groups=S.run.market||[],t=S.run.stats
 const sources=a=>a.map(p=>out(p.url,meta(p.author).name||p.author)).join(' · ')
 const item=g=>`<details><summary><span>${E(g.label)}</span><strong>${g.authors} 号</strong><small>${g.sound?'仅同署名':g.added===null?'历史不足':'历史外 '+g.added+' 号'}</small></summary>
 <div>${sources(g.works)}<p>此前 ${g.periods.map(p=>p.days+' 天 '+(p.windows?p.authors+' 号（覆盖 '+p.windows+' 天）':'缺记录')).join('　')}</p>${g.past.length?'旧帖　'+sources(g.past):''}</div></details>`
 return `<section class="signals11"><header><b>今日市场变化</b>${pill('V1.1','lav')}<small>${t.posts} 条参与比对 · ${groups.length} 组线索</small></header>
 ${groups.length?groups.slice(0,4).map(item).join(''):'<p>暂无标注或跨账号同署名。在作品复核里标出可对照的细节。</p>'}
 ${groups.length>4?'<details><summary>展开其余 '+(groups.length-4)+' 组</summary>'+groups.slice(4).map(item).join('')+'</details>':''}
 <p>点开查原帖。账号数不等于独立团队数。仅对照此前完整窗口，无记录不判新增。</p></section>`
}
function estimate(){
 const r=S.run
 const history=(r.notes||[]).filter(n=>/^工时[｜|]/.test(n.text||'')).sort((a,b)=>b.seq-a.seq)
 const latest=history[0]
 const budget=[['试读','3–5','平台可读性'],['遍历','15–45','180 个入口'],['初筛','10–15','异常与采用'],['重叠','10–15','跨日查重'],['音画','20–35','首秒与实听'],['归因','15–30','独立改拍'],['三榜','5–10','原帧和缺口']]
 return `<article class="card" style="margin-bottom:14px">
 <div class="line" style="flex-wrap:wrap"><h2>搜寻预算 · 分钟</h2>${pill('并行参考 75–120','neutral')}${btn('记录工时','note','schedule','btn soft','budget')}</div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:6px;margin:12px 0">${budget.map(([name,n,why])=>`<div style="padding:10px;border-radius:14px;background:var(--soft);color:var(--strong)"><b>${name}　${n}</b><br><small>${why}</small></div>`).join('')}</div>
 ${latest?`<button type="button" class="event" data-act="event" data-v="${latest.seq}">${icon('schedule')}<span style="white-space:normal;overflow-wrap:anywhere">${E(latest.text)}</span>${when(latest.at,'min')}</button>`:'<small>本轮未报工时。开工逐步估时，初筛后更新剩余时间，交付记实耗。预算不计入进度。</small>'}
 </article>`
}
function direction(){
 return `<article class="card" style="margin-bottom:14px"><div class="line"><h2>七秒，只传达一种感受</h2></div>
 <p>交完三榜再适配。千赞仅供优先查看，新歌当天可选。核实两位独立跟拍，再决定七秒里非看到不可的反应。</p>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:8px">${[['07','选曲定段','全球近十年含今天 · 实听七秒'],['08','运镜短测','先画图 · 同条件比较固定和设计机位'],['09–10','分镜与小样','趣音画只为一个感受 · 完整七秒 CODE']].map(([k,t,d])=>`<div style="background:var(--soft);color:var(--strong);padding:12px;border-radius:16px"><b>${k}　${t}</b><br><small>${d}</small></div>`).join('')}</div></article>`
}
export function home(){
 return heading('每日总览',btn('查看记录','nav','history','btn surface','log'))+
 `<article class="card" style="margin-bottom:14px"><div class="line"><h2>三平台核验</h2><a class="btn surface" href="/cross.html?run=${encodeURIComponent(S.run.id)}">查看 540 个位置 ↗</a></div><p>${S.run.cross?S.run.stats.checked+'/180 主入口 · '+S.run.cross.checked+'/'+S.run.cross.list.length+' 关联入口 · '+S.run.cross.duplicates+' 同作合并 · '+S.run.cross.pending+' 待判重':'历史轮次仅记录主入口，未核的关联平台不计为零更新。'}</p></article>${estimate()}${changes()}<div class="homeTop">${hero()}${market()}</div>${metrics()}
 <div class="homeBottom">${chain()}${recent()}</div>`
}
export function workflow(){
 const r=S.run
 return heading('制作流程',btn('查看候选','nav','workspace_premium','btn surface','ranking'))+
 estimate()+direction()+`<div class="notice">${icon('info')}<span>${r.archived.includes(S.branch)?'当前是已归档的方案，保留每次评审记录。':r.branches.length?'市场排名与设计顺序分开记录。选择方案查看各自的样片、关键帧及验收。':'制作前先完成综合榜比较。只有四问均成立的 S 进入设计，未晋级时可以记录暂缓原因。'}</span></div>`+chain(true)
}

