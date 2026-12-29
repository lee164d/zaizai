import {state as S,E,enc,num,icon,btn,tool,pill,out,raw,chip,select,selectors,initials,meta,platform,actorTone,acctTone,effective,empty,step,tagLabel,when,dateStr,post,preview,fileURL,assetIcon,filesizes,phaseNames,phaseGroups,tones,stageIcons,agentName,running} from './base.js'
import {heading,logItem,branchChooser} from './overview.js'
const marketFilters=[['','全部市场'],['中国','中国'],['日本','日本'],['韩国','韩国']]
const platformFilters=[['','全部平台'],['tt','TikTok'],['xh','小红书']]
const matches=(...texts)=>!S.q||texts.join(' ').toLowerCase().includes(S.q.trim().toLowerCase())
const filtered=a=>(!S.market||a.country===S.market)&&(!S.platform||a.platform===S.platform)
const terms=(label,options='',extra='')=>`<div class="toolbar"><div class="actions">${options}</div><div class="searchfield">${icon('search')}<input type="search" id="query" value="${E(S.q)}" placeholder="${label}" aria-label="${label}"></div>${extra}</div>`
const facets=(options)=>`<div class="toolbar facets"><div class="actions">${selectors(options,'filter',S.filter)}</div>${btn('重置','reset','refresh','inline')}</div>`
const more=()=>btn('清除条件','reset','refresh','btn soft')
const counters=(sets)=>`<div class="totals">${sets.map(([name,value,cl=''])=>`<div><small>${E(name)}</small><strong class="${cl}">${E(value)}</strong></div>`).join('')}</div>`
const allOptions=()=>select(marketFilters,'market',S.market,'选择市场')+select(platformFilters,'platform',S.platform,'主查平台')
const emptyFilters=()=>empty('manage_search','没有符合条件的记录','可以更换筛选条件或清除关键词。',more())
const matchCount=n=>`<div class="summaryline"><span>${n} 项</span></div>`
export function accounts(){
 const r=S.run,t=r.stats
 const sort=select([['','名单顺序'],['new','新帖数量'],['time','最近读取'],['priority','参考用途']],'order',S.order,'排列顺序')
 const view=select([['','全部用途'],['保留','优先看'],['专项','专项看'],['对比','同类对比'],['待核','依据待核']],'view',S.view,'复核用途')
 const data=r.accounts.filter(a=>{
  const m=meta(a.id)
  return filtered(a)&&(!S.view||S.view===m.verdict)&&(!S.filter||({new:a.posts.some(p=>p.eligible),missing:a.status==='pending',gap:['partial','blocked'].includes(a.status),ig:m.ig,checked:a.status==='checked',read:['checked','observed'].includes(a.status)})[S.filter])&&matches(a.id,a.name,m.role,m.vs?.name,m.ig?.id,m.why,a.reason)
 })
 if(S.order==='new')data.sort((a,b)=>b.posts.filter(p=>p.eligible).length-a.posts.filter(p=>p.eligible).length)
 if(S.order==='time')data.sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0))
 if(S.order==='priority')data.sort((a,b)=>['保留','专项','对比','待核'].indexOf(meta(a.id).verdict)-['保留','专项','对比','待核'].indexOf(meta(b.id).verdict))
 const intro=heading('专业参考库',btn('名单依据','pool','info','btn surface'))+
 counters([['读到边界',t.crossed+' / 180'],['更新账号',t.updates],['窗口新帖',t.posts],['受阻或截断',t.blocked+t.partial],['未回报',180-t.reported]])+
 terms('查找账号、领域或对照人',allOptions()+view+sort)+facets([['','全部'],['new','有新帖'],['read','已读主页'],['checked','已核查'],['gap','受阻或截断'],['missing','未回报'],['ig','有 IG 线索']])
 return intro+`<div class="summaryline"><span>${data.length} 个账号</span><span>外圈为主页状态，内圈为新帖首秒判断进度</span></div>`+
 (data.length?`<div class="tiles">${data.map(a=>{
  const m=meta(a.id),ps=a.posts.filter(p=>p.eligible),n=ps.length,k=ps.filter(p=>p.hasOpening).length
  const frac=a.at&&a.boundary&&['checked','observed'].includes(a.status)?100:0
  return `<button class="tile" data-act="account" data-v="${E(a.id)}">
   <div class="line"><div class="profile"><span class="rings ${a.status}" title="${frac?'已读到边界':'未确认边界'}，已判断 ${k} / ${n} 条首秒" style="--progress:${n?k/n*100:0}%;--read:${frac}%">${initials(m)}</span><span class="grow"><b class="oneline" title="${E(a.name)}">${E(a.name)}</b><small>${a.country} · ${platform(a.platform)}</small></span></div></div>
   <div class="tagline"><span class="oneline">${E(m.role||m.tier)}</span><small>${tagLabel(m.verdict)}</small></div>
   <div class="line">${pill(S.setup.names[a.status]||'未回报',acctTone(a.status))}<span class="tilemetric">${a.status==='pending'?'—':n} <small>新帖</small></span></div>
   </button>`}).join('')}</div>`:emptyFilters())
}
export const grade=(g)=>g?pill(g,'grade grade'+g):pill('待核','neutral')
export const thumb=p=>{
 const img=S.images.find(i=>i.url===p.url)
 return img?`<img class="wthumb" src="${imageSrc(img.id)}" loading="lazy" alt="已有原帧">`:initials(meta(p.author),'workico')
}
const imageSrc=id=>'/api/frame?file='+enc(id)
export function postRow(p,quick=false){
 const m=meta(p.author),has=p.review?.grade||p.draftReview?.grade,gl=p.opening?.judgement
 return `<article class="workrow ${quick?'quick':''}">
 <button type="button" class="worklead" data-act="post" data-v="${E(p.url)}">
 ${thumb(p)}
 <span><b class="oneline">${E(p.title||p.sound||'未提供标题')}</b><small>${E(m.name)}　·　${platform(m.platform)}　·　${when(p.time)}</small></span></button>
 ${quick?'':`<div class="worknum"><b>${E(p.display||'—')}</b><small>${p.r!=null?E(p.r)+' × 前十':'基线待核'}</small></div><div class="workstate">${grade(p.review?.grade)}<small>${gl?'首秒'+E(gl):p.hasFrame?'有抽帧':'未审首秒'}</small></div>`}
 <div class="actions">${quick?'':btn('初筛','blind','visibility_off','btn soft',p.url)}${out(p.url,'','iconbtn','open_in_new').replace('<a ','<a aria-label="打开原帖" title="打开原帖" ')}</div></article>`
}
export function works(){
 const r=S.run,t=r.stats
 const data=S.posts.filter(p=>p.eligible&&filtered(meta(p.author))&&matches(p.url,p.title,p.sound,p.review?.topics||p.topics,meta(p.author).name,p.author,p.review?.gain,p.opening?.visual)&&(!S.filter||({
  pending:!p.hasOpening&&p.review?.grade!=='D',frames:p.hasFrame,marked:p.review?.grade,signal:!!(p.review?.topics||p.topics),passed:p.opening?.judgement==='成立'
 })[S.filter]))
 if(S.order==='ratio')data.sort((a,b)=>(b.r??-1)-(a.r??-1))
 else if(!S.order)data.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))
 const first=data.find(x=>!x.hasOpening&&x.review?.grade!=='D')
 return heading('窗口作品',first?btn('静音初筛','blind','visibility_off','btn primary',first.url):'')+
 counters([['24 小时新帖',t.posts],['按已有链接去重',t.independent],['关联原帧',t.frames],['首秒已判断',t.openings],['评级待核',r.rankings.待核]])+
 terms('查找原帖、音乐或账号',allOptions()+select([['','发布时间'],['ratio','相对本人倍数'],['account','名单顺序']],'order',S.order,'排序'))+
 facets([['','全部'],['pending','待初筛'],['frames','有抽帧'],['passed','首秒成立'],['signal','有市场标签'],['marked','已评级']])+
 `<div class="summaryline"><span>${data.length} 条作品</span><span>${r.kind==='audit'?'发布时刻按作品 ID 估算，展示实读时的累计赞数。':'读数来自回报，未核指标不自动当作点赞。'} 倍数只用于发现异常。</span></div>`+
 (data.length?`<div class="card listcard">${data.map(p=>postRow(p)).join('')}</div>`:S.posts.length?emptyFilters():empty('movie','暂无窗口作品','等分组回报明确的发布时间。置顶和窗外作品分开保留。',btn('看任务实况','nav','hub','btn soft','agents')))
}
export function rankings(){
 const r=S.run,x=r.rankings,ready=r.flows[r.branches[0]||''].slice(0,5).every(f=>f.state==='passed')
 return heading(ready?'候选与适配':'市场三榜',btn('去审作品','nav','movie','btn surface','works'))+
 counters([['综合',x.综合.length+' / 5'],['专项',x.专项.length+' / 5'],['趋势',x.趋势.length+' / 3'],...(ready?[['待评内核',x.内核待评.length],['可设计',x.表现候选.length]]:[['待核',x.待核],['略过',x.略过]])])+
 `<div class="notice">${icon('lightbulb')}<span>${!ready?'只评原作与市场。前五步通过后开放适配。':x.表现候选.length?'四问与全榜比较已完成。市场名次保留，设计按顺位选择。':x.内核待评.length?'请逐条评完综合榜。只有四问全部成立的 S 能获得设计顺序。':'市场有证据、五项齐全才进入综合榜。没有 S 时，保留参考与待核项。'}</span></div>
 <div class="boardcols">${['综合','专项','趋势'].map((k,i)=>`<article class="card rankcol ${tones[i]}"><div class="line"><h2>${k}榜</h2>${pill(['S / A','B','C'][i],'neutral')}</div><p class="dim">${['音画与市场表现等五项加权','按单项强度排序','按核实的独立参与者数量排序'][i]}</p>
 ${x[k].length?x[k].map((j,n)=>{
    const p=post(j.url),y=r.kernels[j.url]
    return `<div class="rankentry">
      <div class="line"><span>${n+1}　${grade(j.grade)}</span><b>${j.score} ${i===2?'位':'分'}</b></div>
      <button class="ranktitle" data-act="post" data-v="${E(j.url)}">${E(p?.title||meta(p?.author).name||'原帖')}</button>
      <p>${E(j.reason)}</p><small>${E(j.gap)}</small>
      ${ready&&y?`<div class="note">${E(y.line)}<br><b>${y.priority?'设计顺位 '+y.priority:'暂缓'}</b></div>`:''}
      <div class="actions">${out(j.url)}${i||!ready?'':btn(y?'复核内核':'比较内核','kernel','lightbulb','btn soft',j.url)}</div></div>`
 }).join(''):empty(['workspace_premium','auto_awesome','trending_up'][i],'暂无'+k+'候选',['首秒、多层证据与五项评审完成后显示。','可单独留下镜头、服装或一个动作。','需要注明近期扩散的时点和依据。'][i])}</article>`).join('')}</div>
 <article class="card lower"><div class="line"><h2>${ready?'适配内核':'搜寻核验'}</h2>${!ready?'':btn('记录取舍','step','edit_note','btn soft','kernel')}</div>
 ${ready?branchChooser():''}<p class="dim">${x.待核} 条待核　·　${x.略过} 条略过　·　${x.窗外} 条窗外　·　${x.时间待核} 条时间待核　·　${x.置顶} 条置顶</p></article>`
}
export function agents(){
 const r=S.run,t=r.stats
 return heading('任务实况',btn('接入说明','help','help','btn surface'))+
 counters([['计划分组',t.groups||'未登记'],['已确认子任务',t.groups?t.workers:'—'],['正在运行',t.groups?running():'—'],['启动失败次数',t.groups?t.failedStarts:'—'],['已回报账号',t.reported]])+
 `<div class="notice">${icon('sensors')}<span>主任务单列。只有平台状态登记能确认 Agent。运行中超过 90 秒未核验，或本机连接断开，显示未知。分组本身不代表启动。</span></div>`+
 (r.agents.length?`<div class="agentgrid">${r.agents.map(a=>{
  let s=effective(a)
  return `<article class="card agent"><div class="line"><h3>${E(agentName(a))}</h3>${pill(S.setup.labels[s]||'未知',actorTone(s))}</div>
  <p>${E(a.name||'未登记任务路径')}</p><small>${a.at?'最近核验 '+dateStr(a.at,'full'):'无核验时间'}</small>
  <div class="agentbar"><span style="width:${a.stats.crossed/a.stats.total*100}%"></span></div>
  <div class="line"><b>${a.stats.crossed} / ${a.stats.total} 已读到边界</b><span>${a.stats.posts} 帖</span></div>
  <p class="dim">${E(a.reason)}${a.status==='running'&&s==='unknown'?' · 状态需重核':''}</p>
  <div class="actions">${btn('查看分工','worker','group','btn soft',a.id)}${a.source?raw(a.source):''}</div></article>`
 }).join('')}</div>`:empty('hub','本次未登记 Agent 数量',r.kind==='audit'?'首版复扫只留存了逐号证据。历史派发和运行数量未知。':'请以主任务登记为准。'))+
 `<article class="card lower"><div class="line"><h2>读取缺口</h2>${btn('查看账号','gaps','arrow_forward','inline arrowend')}</div>${r.issues.length?r.issues.map(s=>`<p>${E(s)}</p>`).join(''):`<p class="dim">${t.blocked} 个受阻 · ${t.partial} 个截断 · ${t.total-t.reported} 个未回报。</p>`}</article>`
}
export function library(){
 const r=S.run
 const files=r.attachments.filter(f=>(!S.filter||S.filter==='files')&&matches(f.name,step(f.stage)?.label))
 const images=S.images.filter(f=>(!S.filter||S.filter==='frames')&&matches(f.title,f.label,f.note))
 return heading('素材与原帧',btn('添加素材','upload','upload','btn primary'))+
 terms('按名称或步骤查找',selectors([['','全部素材'],['files','本轮附件'],['frames','原帖抽帧']],'filter',S.filter))+
 `<div class="summaryline"><span>${files.length+images.length} 份素材</span><span>本机归档 · 不上传到外部服务</span></div>`+
 (files.length?`<div class="filegrid">${files.map(f=>`<button class="filecard" data-act="asset" data-v="${f.id}"><div>${f.mime.startsWith('image/')?`<img src="${fileURL(f.id)}" alt="" loading="lazy">`:icon(assetIcon(f))}</div><b class="oneline">${E(f.name)}</b><small>${E(step(f.stage)?.label)} · ${filesizes(f.size)}</small></button>`).join('')}</div>`:'')+
 (images.length?`<div class="gallery">${[...Map.groupBy(images,x=>x.url)].map(([url,arr])=>`<article class="card shots"><div class="line"><h3>${E(arr[0].title)}</h3>${out(url)}</div><div class="framegrid">${arr.map(i=>preview(i)).join('')}</div><p class="dim">${E(arr[0].note)}</p>${btn('查看作品','post','arrow_forward','inline arrowend',url)}</article>`).join('')}</div>`:'')+
 (!images.length&&!files.length?empty('folder_open','没有匹配的素材','按流程步骤导入原声、纯白模运镜视频、多张写实成图、回片或剪辑版本。'):'' )
}
export function history(){
 const r=S.run
 const data=r.timeline.filter(x=>(!S.filter||x.kind===S.filter||S.filter==='edit'&&['stage','note','kernel','asset','post'].includes(x.kind))&&matches(x.title,x.actor,x.seq,x.ref,r.notes.find(n=>n.seq===x.seq)?.text))
 return heading('全程记录',btn('添加记录','note','add','btn primary'))+
 terms('查找来源、关键词或序号',select([['','全部记录'],['account','逐号回报'],['agent','任务状态'],['run','轮次'],['post','作品评审'],['kernel','内核比较'],['stage','步骤变更'],['asset','素材'],['note','手动记录']],'filter',S.filter,'类别')+btn('导出','export','download','btn surface'))+
 `<div class="summaryline"><span>${data.length} 条记录</span><span>依入库序号倒序 · 时间为事件发生时刻 · 点开可查前版本</span></div>`+
 (data.length?`<article class="card log">${data.map(e=>logItem(e)).join('')}</article>`:emptyFilters())
}

