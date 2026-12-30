import {state as S,E,enc,icon,tool,btn,pill,out,raw,empty,section,grid,when,dateStr,meta,platform,initials,step,flow,currentStep,actorTone,acctTone,agentName,post,preview,assetIcon,filesizes,fileURL,imgURL,jsonCard,effective,windowText,tagLabel,resolveText,fetchData,realNow} from './base.js'
import {postRow,grade} from './lists.js'
export const info=(title,body,footer='',cl='drawer')=>({title,body,footer,cl})
export const rowbtn=(act,v,i,title,sub='',cl='')=>`<button class="rowbtn ${cl}" data-act="${act}" data-v="${E(v)}" type="button">${icon(i)}<span><b>${E(title)}</b>${sub?`<small>${E(sub)}</small>`:''}</span>${icon('chevron_right')}</button>`
const sources=(urls=[])=>`<div class="actions">${urls.map((u,i)=>out(u,'原帖 '+(i+1))).join('')}</div>`
const accountInfo=m=>`<div class="detailshead">${initials(m)}<div class="grow"><h3>${E(m.name)}</h3><small>${m.country}　·　${platform(m.platform)}　·　${E(m.id)}</small></div></div>`
export function acct(id){
 const a=S.run.accounts.find(x=>x.id===id),m=meta(id),ig=m.ig,b=a.boundary
 const embedded=a.posts.filter(p=>p.eligible),others=a.posts.filter(p=>!p.eligible)
 const early=(m.selection?.proofs||[]).map(x=>x.url||x)
 const next=m.proofs.filter(x=>!early.includes(x))
 const source=a.source?raw(a.source,'查主页记录'):''
 return info('账号依据',accountInfo(m)+`<div class="actions">${out(m.url,'打开主页','btn soft')}${source}${pill(S.setup.names[a.status]||'未回报',acctTone(a.status))}</div>`+
 section('本轮观测',grid([
  ['分工',a.worker?'第 '+a.worker+' 组':'未登记分组'],['读取时刻',when(a.at,'full')],['主页依据',E(a.reason||'尚未回报')],['时间边界',b?.url?out(b.url,dateStr(b.time,'full')):E(b||'未核实')],['窗口内',embedded.length+' 条新帖'+(a.cards?' · 主页读到 '+a.cards+' 张卡片':'')]
 ])+embedded.map(p=>postRow({...p,author:id},true)).join('')+(others.length?`<details class="json"><summary>其余 ${others.length} 条 · 窗外、重复、置顶或待核时间</summary>${others.map(p=>out(p.url,p.title||p.url)+when(p.time)).join('<br>')}</details>`:''))+
 section('为什么入选',grid([['观察用途',E(m.role||m.tier)],['入选依据',E(m.selection?.why||'待核')],['本轮复核',E(m.why)],['粉丝数',m.followers?E(m.followers)+' · '+when(m.followersAt)+' '+raw(m.followersSource,'来源'):'未核实'],['原分组',E(m.tier)]]),pill(tagLabel(m.verdict),'lav'))+
 section('库外对照',m.vs?out(m.vs.url,m.vs.name)+`<p>${E(m.vs.why)} ${E(m.vs.note)}</p>`+sources(m.vs.proofs):`<p>${E(m.comparisonGap||'暂无合适的同用途对照。')}</p>`)+
 section('Instagram 身份',ig?out(ig.url,'@'+ig.id)+pill(ig.level||'待核','neutral')+`<p>${E(ig.reason)} ${E(ig.issue)}</p>`+raw(ig.source)+raw(ig.snapshot,'主页快照'):'<p>未收录可追踪的身份依据。</p>')+
 section('入选原帖',early.length?sources(early):'没有单列入选原帖')+(next.length?section('追加复核原帖',sources(next)):'')+raw('studio/pool/v1.json','冻结名单')+jsonCard({seat:m.seat,source:m.selection,sha256:a.sha256}))
}
export function work(url){
 const p=post(url),m=meta(p.author),o=p.opening||{},r=p.review||p.draftReview,images=S.images.filter(x=>x.url===url)
 return info('作品证据',accountInfo(m)+`<h3>${E(p.title||'原帖标题待核')}</h3>
 <div class="actions">${out(p.url,'查看原帖')}${btn('查看账号','account','person','inline',p.author)}${grade(r?.grade)}</div>`+
 grid([['发布',when(p.time,'full')],['页面读数',E(p.display||'未记录')],['前十中位数',p.med!=null?E(p.med):'待核'],['相对倍数',p.r!=null?E(p.r)+' 倍':'待核'],['音乐署名',E(p.sound||'未核，不推断原声')]])+
 (images.length?section('可核原帧',`<div class="framegrid">${images.map(x=>preview(x)).join('')}</div><p>${E(images[0].note)}</p>`):`<div class="note">仅凭主页卡片无法确定首秒、配乐或动作。需打开原帖或导入实测资料。</div>`)+
 section('第零项 · 首秒',grid([['判断',E(o.judgement||'待核')],['静音期待',E(o.visual||'未记录')],['原声增量',E(o.sound||'未记录')]]))+
 (['f0','f05','f1'].some(k=>o[k])?grid([['首帧',resolveText(o.f0)],['约半秒',resolveText(o.f05)],['首秒末',resolveText(o.f1)]]):'')+
 (r?section('复核记录',grid([['常态对比',resolveText(r.baseline)],['原作结构',resolveText(r.structure)],['观众回应',resolveText(r.gain)],['市场证据',resolveText(r.marketEvidence)],['观众回报',resolveText(r.feedback)],['依据',resolveText(r.reason)],['缺口',resolveText(r.gap)]])+jsonCard(r)):'')+
 raw(S.run.accounts.find(x=>x.id===p.author).source,'查看分组记录'),
 btn('静音初筛','blind','visibility_off','btn soft',url)+btn('记录复核','assess','edit_note','btn primary',url))
}
export function frame(id){
 const f=S.images.find(i=>i.id===id)
 return info('实读抽帧',`<img class="playback" src="${imgURL(f.id)}" alt="${E(f.label)}"><h3>${E(f.title)}</h3><p>${E(f.label)}</p><p>${E(f.note)}</p>`,
 out(f.url,'原帖','btn soft')+btn('作品详情','post','arrow_forward','btn primary',f.url),'')
}
export function asset(id){
 const f=S.run.attachments.find(x=>x.id===id),url=fileURL(id)
 let view=f.mime.startsWith('image/')?`<img class="playback" src="${url}" alt="${E(f.name)}">`:f.mime.startsWith('video/')?`<video class="playback" controls preload="metadata" playsinline src="${url}"></video>`:f.mime.startsWith('audio/')?`<audio class="playback" controls preload="metadata" src="${url}"></audio>`:''
 return info('本轮素材',view+`<h3>${E(f.name)}</h3>`+grid([['归档时刻',when(f.at,'full')],['归属步骤',E(step(f.stage)?.label)],['方案',f.branch?out(f.branch,'候选原帖'):'全轮共享'],['文件大小',filesizes(f.size)],['SHA-256',E(f.sha)]]),
 `<a href="${fileURL(id,true)}" class="btn primary">${icon('download')}保存原件</a>`,'')
}
export function worker(id){
 const a=S.run.agents.find(x=>x.worker===+id)
 return info(agentName(a)+' · '+(a.name||'未登记'),grid([['平台状态',E(S.setup.labels[effective(a)])],['核验时间',when(a.at,'full')],['依据',E(a.reason)]])+
 section('历次任务登记',S.run.dispatch.filter(x=>x.worker===+id).reverse().map(x=>rowbtn('event',x.seq,'hub',(x.name||'未登记')+' · '+(S.setup.labels[x.rawStatus]||'待核'),dateStr(x.at,'full')+' · '+x.reason)).join('')||'<p class="dim">尚无平台登记</p>')+
 section('账号分工',S.run.accounts.filter(x=>x.worker===+id).map(x=>rowbtn('account',x.id,'person',x.name,x.country+' · '+platform(x.platform)+' · '+S.setup.names[x.status])).join('')))
}
function comparison(e,prior){
 if(!prior||!['stage','account','post','kernel'].includes(e.kind))return ''
 const flat=x=>e.kind==='stage'?{state:x.state,note:x.note,...x.values}:e.kind==='post'?{...x.opening,...x.review,openingGap:x.opening?.gap}:x
 const a=flat(prior.data),b=flat(e.data)
 const names={line:'适配内核',checks:'四问判断',priority:'设计顺序',reason:'依据',visual:'静音期待',sound:'开声判断',judgement:'首秒结论',grade:'评级',state:'状态',note:'判断或阻碍',status:'回报',at:'读取时刻',posts:'作品列表',boundary:'时间边界',marks:'五项分数',verifiedLikes:'已核点赞',baseline:'相对表现',structure:'结构',gain:'主看点',feedback:'观众反馈',marketEvidence:'市场依据',frame:'帧位',openingGap:'首秒缺口',gap:'待核项',clip:'初筛原片',...Object.fromEntries((step(e.data.id)?.fields||[]).map(f=>[f.key,f.label]))}
 const changes=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!['basis','opening','review'].includes(k)&&JSON.stringify(a[k])!==JSON.stringify(b[k]))
 const cell=(k,v)=>k==='state'?E(S.setup.statusText[v]||v):k==='status'?E(S.setup.names[v]||v):k==='posts'&&Array.isArray(v)?v.length+' 条 · '+v.map(p=>out(p.url,p.title||'原帖')).join(' '):resolveText(v)
 return section('与前版 #'+prior.seq+' 对照',changes.length?`<div class="changes"><div><span>前一版</span><span>本次</span></div>${changes.map(k=>`<b>${E(names[k]||k)}</b><div><span>${cell(k,a[k])}</span><span>${cell(k,b[k])}</span></div>`).join('')}</div>`:'<p class="dim">重新核对了依据，填写内容相同。</p>')
}
export async function event(seq){
 const e=await fetchData('/api/event?id='+enc(S.run.id)+'&seq='+enc(seq))
 const d=e.data,ref=e.ref,r=S.run
 const prior=e.parent?await fetchData('/api/event?id='+enc(S.run.id)+'&seq='+enc(e.parent)):null
 let content='',link=''
 if(e.kind==='account'){
   const m=meta(ref)
   content=accountInfo(m)+grid([['主页',out(m.url,'打开原主页')],['回报',E(d.reason)],['作品',d.posts.length+' 条'],['来源',raw(d.source,S.run.kind==='audit'?'原始档案':'当前分组文件')]])+d.posts.map(x=>out(x.url,x.title||'原帖')).join('')
   link=btn('查看最新回报','account','person','btn soft',ref)
 }else if(e.kind==='stage'){
   const s=step(d.id)
   content=grid([['步骤',E(s.label)],['状态',E(S.setup.statusText[d.state])],['判断记录',E(d.note||'—')],['方案',out(d.branch,'查看对应作品')||'全轮'],...s.fields.map(f=>[f.label,resolveText(d.values[f.key])])])
   link=d.branch&&d.branch!==S.branch&&Object.hasOwn(r.flows,d.branch)?btn('查看对应方案','updatebranch','checklist','btn soft',d.branch):btn('当前步骤','step','checklist','btn soft',d.id)
 }else if(e.kind==='post'||e.kind==='kernel'){
   content=out(ref,'查看原帖')+grid(e.kind==='kernel'?[['适配内核',E(d.line)],['取舍',E(d.reason)],['顺位',d.priority||'暂缓']]:[['首秒判断',E(d.opening.judgement)],['静音期待',E(d.opening.visual)],['依据',E(d.review.reason)],['评分',E(d.review.grade||'待核')]])
   if(post(ref))link=btn('作品详情','post','movie','btn soft',ref)
 }else if(e.kind==='agent')content=grid([['名称',E(d.name)],['原始回报',E(S.setup.labels[d.rawStatus]||'待核')],['说明',E(d.reason)],['来源',raw(d.source,'当前登记文件')]])
 else if(e.kind==='asset')link=btn('查看素材','asset','attach_file','btn soft',ref)
 else if(e.kind==='note')content=`<div class="note">${E(d.text)}</div>${out(d.url,'打开来源')}`
 else if(d.source)content=raw(d.source)
 return info('记录 #'+seq,`<h3>${E(e.title)}</h3>`+grid([['事件时间',when(e.at,'full')],['入库时间',when(e.saved,'full')],['来源',E(e.actor)],['轮次',E(r.title)]])+content+comparison(e,prior)+
 `<p class="dim">SHA-256　${E(e.digest)}</p>`+jsonCard(d),
 (e.parent?btn('前一版 #'+e.parent,'event','history','btn outline',e.parent):'')+link,'drawer')
}
export function dates(){
 const current=S.run
 return info('日期与轮次',`<label class="field"><span>按北京时间筛选</span><input type="date" id="dayFilter" max="${dateStr(realNow(),'day')}"></label><br>`+
 S.runs.map(x=>`<div data-date="${x.date}">${rowbtn('run',x.id,'calendar_today',x.date+' · '+x.title,windowText(x)+' · '+(x.kind==='audit'?'复扫存档':'V1 · 24 小时')+' · '+x.journalCount+' 条记录 · '+x.assetCount+' 个附件',x.id===current.id?'selected':'')}</div>`).join('')+
 `<p id="noDay" hidden>这一天尚未建档。</p><p class="helper">每日从空候选开始。历史按窗口截止日归档，后续记录仍留在原轮次。</p>`,btn('新建轮次','new','add','btn primary'),'')
}
export function exp(){
 return info('导出与备份',`<p class="note">${E(S.run.title)}　·　${E(S.run.date)}　·　北京时间</p>`+
 `<div class="actions"><a class="btn soft" target="_blank" rel="noopener" href="/api/daily?id=${enc(S.run.id)}">${icon('description')}打开日报</a><a class="btn surface" href="/api/daily?id=${enc(S.run.id)}&amp;download=1" download>${icon('download')}保存离线日报</a></div><p class="dim">含本次覆盖、取舍、原帧和 180 个入口。可用浏览器打印。</p>`+
 [['csv','table_chart','逐号作品表','含未更新、截断、受阻账号和作品原帖'],['log','history','全程流水表','记录发生和入库时间、前一版序号及摘要'],['json','data_object','完整记录包','含 V1 名单、当前数据、全部历史和附件索引']].map(([fmt,i,t,s])=>`<a class="rowbtn" href="/api/export?id=${enc(S.run.id)}&format=${fmt}" download>${icon(i)}<span><b>${t}</b><small>${s}</small></span>${icon('download')}</a>`).join('')+
 section('本机备份','<p>导出表不包含媒体文件。完整备份另存数据库、分组回报、证据快照和附件。只写入本机的新目录。</p>')+
 `<div id="backupResult"></div>`,btn('创建本机备份','backup','backup','btn primary'),'')
}
export function health(){
 const h=S.health,t=S.run.stats
 return info('连接与数据',grid([['本机服务',S.connected?'已连接':'未连接，显示最后数据'],['启动时间',when(h.started,'full')],['最近同步检查',when(h.lastSweep,'full')],['轮次版本','#'+S.run.revision],['实际回报',t.reported+' / 180'],['任务登记',t.groups?t.groups+' 个分组，'+t.workers+' 个子任务已确认':'未登记'],['数据目录',E(S.run.source)]])+
 section('可见范围','<p>服务每 3 秒检查分组回报和任务记录，变动即时推送。超过 90 秒没有核验的运行状态转为未知。浏览器断开时保留最后读数，重连后重新拉取。</p><p>即梦交付包需一条纯白模运镜视频与多张完成态写实关键帧。交付不触发生成。即梦回片、剪映和发布状态按实际素材与审核记录更新。未接到证据的步骤保持待核。</p>')+
 (h.lastError||h.issues?.length?`<div class="note">${E([h.lastError,...h.issues].join('\n'))}</div>`:''),btn('重新同步','refresh','refresh','btn primary'),'')
}
export function pool(){
 const p=S.setup.pool
 return info('专业库 V1',`<p>中日韩各 60 个入口，128 个 TikTok、52 个小红书。每轮只覆盖截止前 24 小时，单独保存读取时刻与发布时间。账号使用文字头像，未核实粉丝数时留空。</p>`+
 grid([['确认时间',when(p.confirmedAt,'full')+' 左右'],['三国范围','中国、日本、韩国'],['首版用途',['保留','专项','对比','待核'].map(k=>p.accounts.filter(x=>x.verdict===k).length+' 个'+tagLabel(k)).join('、')+'。全部进入每日遍历。'],['参考基准','Mumei 的跨题频率、参与时点和个人相对表现分开核实。']])+
 section('核对底稿',raw('studio/pool/v1.json','冻结名单')+raw('studio/pool/audit-2026-12-19.json','首版复扫')+raw('outputs/expansion-1219/audit-3/README.md','逐席复核结论')+raw('studio/pool/hashes.json','资料摘要')),'','')
}
export function help(){
 return info('怎样使用制作台',section('每天从空候选开始','<p>右上角新建轮次，选择实际窗口截止点和计划分组。建档只创建 V1 分工表，试读、派发与内容判断由真实任务执行。日期栏可回到任一轮。</p>')+
 section('查进度与证据','<p>总览看三国更新和 15 个步骤。打开账号查看原帖、分工与对照。任务页单列主任务、启动失败、中断与失联。原始资料的发布时间与入库时间分列。</p>')+
 section('先审首秒，再排参考','<p>在作品页选静音初筛。先看素材，再写期待和开声增量。原帖需回源，缺少开头画面可导入实测首帧或视频。完成作品评审后查看综合、专项和趋势榜。综合榜逐条比较内核，四问均成立的 S 才能晋级。</p>')+
 section('跟进制作与复盘','<p>选曲定段先核两位独立跟拍和实听七秒。写一个感受和必要反应，先画运镜图并短测，再定分镜和完整七秒小样。发布页只记录核验结果，不执行发布。复盘用相近时长、相同帖龄的数据，缺少数据时保留待验。</p>')+
 section('留档与连接','<p>服务运行时读取分组文件并推送变动。手工登记只代表当时的记录，不能代替平台状态。关闭网页不丢失已保存内容。使用导出与备份保留版本、素材和来源。</p>')+
 `<div class="actions">${raw('studio/README.md','本机说明')+raw('CHARACTER_BIBLE.md','角色核对')+btn('查看连接','health','sensors','inline')}</div>`,'','drawer')
}
export function findHtml(q){
 const f=(...x)=>x.join(' ').toLowerCase().includes(q.trim().toLowerCase())
 return [section('流程',S.setup.stages.filter(x=>f(x.label,x.description,x.group)).slice(0,5).map(x=>rowbtn('step',x.id,'checklist',x.label,x.group)).join('')||'<small>未匹配</small>'),
 section('账号',S.run.accounts.filter(x=>f(x.name,x.id,meta(x.id).role)).slice(0,7).map(x=>rowbtn('account',x.id,'person',x.name,x.country+' · '+platform(x.platform))).join('')||'<small>未匹配</small>'),
 section('作品',S.posts.filter(p=>p.eligible&&f(p.title,p.sound,p.url,p.author)).slice(0,6).map(x=>rowbtn('post',x.url,'movie',x.title||x.sound||'原帖',meta(x.author).name)).join('')||'<small>未匹配</small>'),
 section('记录',S.run.timeline.filter(x=>f(x.title,x.seq,x.actor,S.run.notes.find(y=>y.seq===x.seq)?.text)).slice(0,7).map(x=>rowbtn('event',x.seq,'history',x.title,'#'+x.seq)).join('')||'<small>未匹配</small>')].join('')
}
export function find(){
 return info('查找本轮内容',`<div class="searchfield">${icon('search')}<input type="search" id="find" placeholder="输入账号、作品、步骤或记录" aria-label="查找本轮内容" autofocus></div><div id="findResults">${findHtml('')}</div>`,'','drawer')
}

