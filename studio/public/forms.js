import {state as S,E,enc,icon,tool,btn,pill,out,raw,empty,section,grid,when,dateStr,meta,platform,initials,step,flow,currentStep,stageIcons,agentName,post,preview,assetIcon,filesizes,fileURL,imgURL,jsonCard,effective,windowText,tagLabel,resolveText,fetchData,realNow} from './base.js'
import {beatView} from './beats.js'
import {info,rowbtn} from './details.js'
const escopt=(v,t,on)=>`<option value="${E(v)}" ${on?'selected':''}>${E(t)}</option>`
const options=(opts,v,empty='未选择')=>(empty?escopt('',empty,v==null||v===''):'')+opts.map(o=>Array.isArray(o)?escopt(o[0],o[1],v===o[0]):escopt(o,o,v===o)).join('')
const field=(key,label,type='text',v='',hint='',attr='',opts=[])=>{
 const attrs=`name="${E(key)}" ${attr}`
 let control
 if(type==='bool')return `<label class="checkrow"><input type="checkbox" ${attrs} ${v===true?'checked':''}>${E(label)}</label>`
 if(type==='long')control=`<textarea rows="3" ${attrs}>${E(v)}</textarea>`
 else if(type==='choice')control=`<select ${attrs}>${options(opts,v)}</select>`
 else if(type==='file')control=`<input type="file" ${attrs}>`
 else control=`<input type="${type}" value="${E(v)}" ${attrs}>`
 return `<label class="field"><span>${E(label)}${attr.includes('required')?'<em> *</em>':''}</span>${control}${hint?`<small>${E(hint)}</small>`:''}</label>`
}
function group(label,inside){return `<fieldset class="edgroup"><legend>${E(label)}</legend>${inside}</fieldset>`}
const selectStage=v=>field('stage','所属步骤','choice',v,'','required',S.setup.stages.map((x,i)=>[x.id,(i+1)+' · '+x.label]))
const form=(title,html,button,kind,ref='',extra={},cl='drawer')=>({
 ...info(title,`<form class="editform" id="editor" autocomplete="off">${html}</form>`,
 `<div id="formerr" class="formerror" role="alert"></div><small id="editStatus">仅写入本机</small>${btn('取消','close','','btn text')}<button type="submit" form="editor" class="btn primary">${icon(kind==='new'?'add':'save')}${E(button)}</button>`,cl),
 form:{kind,ref,run:S.run.id,base:S.run.versions[kind+':'+ref]||0,revision:S.run.revision,...extra}
})
export function create(){
 const stop=dateStr(realNow(),'full').slice(0,16).replace(' ','T')
 return form('新建每日轮次',`<div class="notice">${icon('calendar_today')}<span>中日韩各 60 个入口。新轮次从空候选开始，首版名单和其他轮次保持不变。</span></div>`+
 field('title','轮次名称','text','','留空使用「每日搜寻」。','maxlength="55" placeholder="每日搜寻"')+
 field('to','窗口截止时间 · 北京时间','datetime-local',stop,'向前取整整 24 小时，排除起点、包含截止点。','max="'+stop+'" required')+
 field('workers','计划分组数（含主任务）','number',1,'按可独立浏览的页面分组。分工表不会启动 Agent。','min="1" max="180" step="1" required')+
 `<div class="note">创建后先试读一个真实主页，再由主任务登记实际派发。未经登记的运行状态保持未知。</div>`,'创建轮次','new','',{},'')
}
export function note(mode){
 const budget=mode==='budget'
 return form(budget?'搜寻工时':'添加记录',selectStage(currentStep().id)+field('label','类型','choice','观察','','',['观察','决策','缺口','返工','审核','复盘'])+
 field('text',budget?'分步估时、调整理由或实际耗时':'实际发生了什么','long',budget?'工时｜':'',budget?'保留前缀。写初估、初筛后剩余或实耗，区分等待与并行。':'写下事实、取舍与未确认部分。',budget?'required minlength="5"':'required')+field('url','证据链接','url','','选填，支持 HTTP 或 HTTPS。'),'保存记录','note','',{branch:S.branch},'')
}
export function upload(stage=''){
 return form('添加本机素材',selectStage(step(stage)?.id||currentStep().id)+
 field('files','选择文件','file','','支持图片、音频、视频、PDF、CSV、JSON 与文本。单份上限 512 MB，保留原文件。','multiple required accept=".png,.jpg,.jpeg,.avif,.gif,.webp,.mp4,.mov,.webm,.mp3,.wav,.m4a,.aac,.ogg,.pdf,.txt,.md,.json,.csv"')+
 `<progress id="transfer" hidden max="100" value="0"></progress><p class="dim">文件会复制到本机素材目录。每次导入都有单独的时间和内容摘要。</p>`,'添加素材','upload','',{branch:S.branch},'')
}
function attachmentField(f,v,stage){
 const files=S.run.attachments.filter(x=>!x.branch||x.branch===S.branch)
 return `<div class="fileslot">${field(f.key,f.label,'text',v,f.hint||'填写来源链接、素材路径或选择本轮文件。')}
 <div class="filetools">${files.length?`<select data-attach="${f.key}" aria-label="选择本轮素材">${options(files.map(x=>['asset:'+x.id,x.name]),v,'选择已入库文件')}</select>`:''}
 <label class="btn soft">${icon('attach_file')}导入文件<input type="file" data-inline="${f.key}" data-step="${stage}" hidden></label></div></div>`
}
// Keep the same field identifiers in the editor, CLI and records.
function brief(id,branch){
 if(!branch||!['design','look','demo','frames','generate','edit'].includes(id))return ''
 const record=S.run.values.find(v=>v.id==='beat'&&v.branch===branch)?.values
 const passed=flow().find(s=>s.id==='beat')?.state==='passed'
 if(!passed||!record)return '<div class="note">请先核实第七步的选曲、感受和七秒片段。本步可以保留草稿。</div>'
 const {version,start,end,feeling,reaction,postA,postB,source,cut}=record
 return group('本条只传达这一种感受',grid([
   ['观众感受',E(feeling)],['必要反应',E(reaction)],['选定版本',E(version)],
   ['源片区间',E(start)+'–'+E(end)+' 秒 · 片内 '+E(cut)+' 秒切换']
 ])+'<div class="actions">'+out(source,'传播数据')+out(postA,'跟拍 A')+out(postB,'跟拍 B')+'</div>')
}
function stageFields(s,v,render){
 const parts={
   beat:{fit:'热点与选曲',postA:'两位独立创作者',feeling:'一种观众感受',start:'实听七秒与必要反应'},
   design:{point:'首帧和第一秒',file:'先画运镜图',trial:'再做同条件短测'},
   look:{story:'按选定机位细化分镜',states:'选品与取舍'}
 }[s.id]
 const groups=[]
 for(const f of s.fields){
   if(f.legacy&&!v[f.key])continue
   const label=parts?.[f.key]
   if(!groups.length||label)groups.push({label,html:''})
   groups.at(-1).html+=render(f)
 }
 return groups.map(({label,html})=>label?group(label,html):html).join('')
}
export function stageForm(id){
 const s=step(id),i=S.setup.stages.indexOf(s),r=S.run,a=flow()[i],branch=i>=6?S.branch:''
 const x=r.values.find(z=>z.ref===a.ref)||{}
 const v={...(r.auto[id]||{}),...(x.values||{})}
 const derived=S.setup.derivedFields[id]||[]
 for(const k of derived)v[k]=r.auto[id][k]
 if(id==='kernel'&&S.branch&&!v.url){v.url=S.branch;v.line=r.kernels[S.branch]?.line}
 const archived=branch&&r.archived.includes(branch)
 const files=r.attachments.filter(x=>x.stage===id&&(!x.branch||x.branch===branch))
 const priors=r.timeline.filter(e=>e.kind==='stage'&&e.ref===a.ref)
 const target=({scan:'accounts',opening:'works',verify:'works',rank:'ranking',kernel:'ranking',demo:'library',frames:'library',generate:'library',edit:'library'})[id]
 const display=`<div><div class="line"><span>${pill(s.group+'　'+String(i+1).padStart(2,'0')+' / 15','lav')}　${pill(S.setup.statusText[a.state],a.state)}</span>${target?btn('查看关联资料','nav','arrow_forward','inline arrowend',target):''}</div>
 <p style="margin-top:12px">${E(s.description)}</p>
 ${r.kind==='audit'&&id==='day'?`<div class="note">历史复扫只存了逐号读取结果。试读没有单独存档，缺证据时请保留待核。 ${raw(r.source,'复扫原件')}</div>`:''}
 ${id==='scan'?`<div class="note">${r.stats.crossed} 个入口已读到边界。${r.kind==='audit'?'此处仅表示主页采集范围。':'其中 '+r.stats.checked+' 个已提交核查依据。'} ${btn('逐号核查','nav','arrow_forward','inline','accounts')}</div>`:''}
 ${branch?`<div class="note">${E(r.kernels[branch]?.line||branch)} ${out(branch,'候选原帖')}</div>`:''}
 ${i>=6&&!branch?`<div class="note">尚无晋级方案。可以记录待核或暂缓，不能通过制作验收。</div>`:''}
 ${a.old?'<div class="note">'+E(a.hint||'前置依据已有更新，请对照已保存值重新核实。')+'</div>':''}
  ${brief(id,branch)}
 ${files.map(f=>rowbtn('asset',f.id,assetIcon(f),f.name,filesizes(f.size))).join('')}
 ${priors.length?`<details class="json"><summary>${priors.length} 次步骤记录 · 查看前版</summary>${priors.map(e=>rowbtn('event',e.seq,'history',e.title,dateStr(e.at,'full'))).join('')}</details>`:''}</div>`
 if(archived)return info('归档 · '+s.label,display+grid(s.fields.map(f=>[f.label,resolveText(v[f.key])])))
 let fields=stageFields(s,v,f=>{
   if(f.type==='file')return attachmentField(f,v[f.key],id)
   if(id==='frames'&&f.key==='shots'){
     const pics=r.attachments.filter(x=>(!x.branch||x.branch===branch)&&x.mime.startsWith('image/'))
     return field(f.key,f.label,'long',v.shots,f.hint,'placeholder="0 | 首帧.png&#10;3.5 | 揭晓.png&#10;6.98 | 尾帧.png"')+
       `<div class="filetools">${pics.length?`<select data-shot aria-label="追加本轮写实成图">${options(pics.map(x=>['asset:'+x.id,x.name]),'','追加已入库成图')}</select>`:''}
       <label class="btn soft">${icon('attach_file')}批量导入成图<input type="file" data-inline="shots" data-step="frames" multiple accept=".png,.jpg,.jpeg,.webp,.avif" hidden></label></div>`
   }
   let attr=derived.includes(f.key)?'readonly aria-readonly="true"':f.type==='number'?`min="${f.min||0}" ${f.max!=null?'max="'+f.max+'"':''} step="${f.step||'any'}"`:''
   if(id==='kernel'&&f.key==='url'&&r.branches.length)return field('url','选择已晋级候选','choice',v.url,'','',r.branches.map(u=>[u,r.kernels[u].line]))
   const link=f.type==='url'&&v[f.key]?out(v[f.key],'回查来源'):''
   return (id==='beat'&&f.key==='beats'?beatView():'')+field(f.key,f.label,f.type,v[f.key],f.hint,attr,f.options)+link
 })
 if(['beat','edit'].includes(id))fields+=`<div class="miniBeat" id="miniBeat"></div>`
 return form(s.label,display+fields+
 field('note','判断、阻碍或下一步','long',x.note,'受阻和暂缓时请写原因。')+
 field('state','保存为','choice',a.old?'review':x.state||'review','只有标为已完成才校验本步必填项。不会触发外部操作。','required',[
 ['review','待核验'],['active','记录处理中进展'],['blocked','受阻'],['hold','暂缓'],['passed','已完成']]),'保存步骤','stage',a.ref,{id,branch})
}
const selectors0=['成立','偏弱','待核']
const scopes=[['f0','首帧'],['f05','约 0.5 秒'],['f1','1 秒前']]
function openingFields(o){
 const frames=S.run.attachments.filter(a=>a.mime.startsWith('image/'))
 return group('首秒初筛',scopes.map(([k,title])=>`<div class="frameref">${field(k,title,'text',o[k],'','placeholder="原帧出处、时间码或待核说明"')}${frames.length?`<label class="field"><span>关联原帧</span><select data-attach="${k}" aria-label="${title}原帧">${options(frames.map((a,i)=>['asset:'+a.id,'图片 '+(i+1)]),o[k],'选择已入库图片')}</select></label>`:''}</div>`).join('')+
 field('visual','静音时看见什么，下一秒想等什么','long',o.visual)+field('sound','开声后新增的节拍或情绪线索','long',o.sound)+field('judgement','首秒判断','choice',o.judgement||'待核','','required',selectors0)+field('gap','未核实部分','text',o.gap))
}
export function blind(url){
 const p=post(url),o=p.opening||{},r=p.review||p.draftReview||{}
 const clips=S.run.attachments.filter(f=>/^(video|image)\//.test(f.mime))
 return form('静音初筛',`<div class="notice">${icon('visibility_off')}<span>本页隐藏账号和数据。只有开头 1 秒以内的可核画面适用于静音初筛。外部原帖可能显示作者和互动数。</span></div>
 <div id="blindzone"><div class="blindview"><div>${icon('movie')}<p>请选择这一条的开头片段</p></div></div></div>
 <div class="filetools">
 <label class="btn soft">${icon('upload_file')}本机预览<input type="file" id="localclip" accept="video/*,image/*" hidden></label>
 ${clips.length?`<select id="blindfile" aria-label="选择已归档原片">${options(clips.map((f,i)=>[f.id,(f.mime.startsWith('image/')?'图片 ':'片段 ')+(i+1)]),o.clip,'选择已入库原片')}</select>`:''}
 ${out(p.url,'回原帖核对')}</div><p class="dim">本机预览不保存文件。已入库素材可关联到本条记录。</p>`+
 openingFields(o),'保存初筛','post',url,{blind:true,review:r,opening:o})
}
const gradeLabels=[['','未评级'],['S','S · 综合，可比较内核'],['A','A · 综合，待补证'],['B','B · 专项参考'],['C','C · 趋势参考'],['D','D · 略过']]
export function assess(url){
 const p=post(url),o=p.opening||{},r=p.review||p.draftReview||{}
 const rankMarks=['音画结构 25%','市场验证 25%','原作视觉表现 20%','观众反馈 20%','独立扩散 10%']
 return form('作品复核',`<div><h3>${E(p.title||meta(p.author).name)}</h3>${out(p.url)}<p class="dim">只评原作及市场证据。未核完可先存为未评级。缺少证据就留空，评分 0 代表已有反证。</p></div>`+
 openingFields(o)+field('grade','参考分榜','choice',r.grade,'','',gradeLabels.slice(1))+
 field('topics','市场标签','text',r.topics,'同一细节用同一名称，多个用分号隔开。可只存线索，不评级。')+field('reason','入选或略过理由','long',r.reason)+
 `<div class="fields" data-grades="SABC_">${field('work','统一原作链接','url',r.work||p.url,'跨平台同作使用同一个原帖。')+field('frame','关键帧或秒点','text',r.frame)+field('baseline','与本人平时相比','long',r.baseline,'注明采样时间、帖龄、基线和样本数。分列同龄实测、异龄快照、试算与缺口。')+field('structure','原帖动作、镜头与音画关系','long',r.structure)+field('gain','观众回应的瞬间与原评','long',r.gain)+field('rgap','限制与待验项','text',r.gap)}</div>`+
 `<div class="fields" data-grades="SA">${group('综合榜证据',
 field('femaleOriginal','已核为女性个人原作','bool',r.femaleOriginal)+field('verifiedLikes','已核点赞数','number',r.verifiedLikes,'选填，仅供对照。','step="1" min="0"')+
 field('marketEvidence','市场验证','long',r.marketEvidence,'分列专业者、中小创作者、扩散时间与反例。')+
 field('feedback','目标女性回报','long',r.feedback,'分开记录评论原话和自己的推断。')+
 field('remake','独立改拍原帖','url',r.remake,'S 级须核实同段同玩法，不能用同一原作。'))}
 ${group('五项评分',`<div class="pair">${rankMarks.map((label,i)=>field('m'+i,label,'number',r.marks?.[i],'','min="0" max="5" step="1"')).join('')}</div><div class="note" id="markScore"></div>`)}</div>
 <div class="fields" data-grades="B">${field('specialty','专项性质','text',r.specialty)+field('strength','单项强度','number',r.strength,'3 至 5 分。','min="3" max="5" step="1"')}</div>
 <div class="fields" data-grades="C">${field('signal','近期信号、日期、来源','long',r.signal)+field('independent','已核独立作者数','number',r.independent,'未知时先不评级。','min="0" step="1"')}</div>`,'保存复核','post',url,{opening:o,review:r})
}
export function kernel(url){
 const k=S.run.kernels[url]||{},p=post(url),grade=p.review.grade
 return form('适配内核',`<div><h3>${E(p.title||meta(p.author).name)}</h3>${out(url)}${pill(grade+' 级','lav')}<p class="dim">综合榜全评后，晋级的 S 逐条核曲。此处只提感受假设，暂不定分镜。</p></div>`+
 field('line','一句适配内核','long',k.line,'熟悉的信号、将发生的变化，以及一个待核的观众感受。','required')+
 ['玩法仍可辨认吗？','目标女性能直接感到好处吗？','女主和在在的日常能承载吗？','能集中到唯一的看点吗？'].map((l,i)=>field('q'+i,l,'choice',k.checks?.[i]==null?'?':k.checks[i]?'yes':'no','','required',[['yes','成立'],['no','不成立'],['?','待核']])).join('')+
 field('reason','四问依据与横向取舍','long',k.reason,'写明为什么晋级或暂缓。','required')+field('priority','设计顺序','number',k.priority||0,grade==='S'?'0 暂缓，1–5 为不重复顺位。':'A 级保留为 0。',grade==='S'?'min="0" max="5" step="1" required':'readonly'),'保存比较','kernel',url)
}
export function collect(formData){
 const f=$form(),g=k=>f.elements.namedItem(k)?.value?.trim()||'',n=k=>g(k)===''?null:Number(g(k)),b=k=>!!f.elements.namedItem(k)?.checked
 const {kind,ref,base,revision}=formData
 let data={}
 if(kind==='new')return {title:g('title'),workers:n('workers'),to:g('to')+':00+08:00'}
 if(kind==='note')data={stage:g('stage'),text:g('text'),label:g('label'),url:g('url'),branch:formData.branch}
 if(kind==='stage'){
   const s=step(formData.id)
   const values=Object.fromEntries(s.fields.map(x=>[x.key,x.type==='bool'?b(x.key):x.type==='number'?n(x.key):g(x.key)]))
   data={id:s.id,branch:formData.branch,state:g('state'),note:g('note'),values}
 }
 if(kind==='post'){
   const opening={...formData.opening,...Object.fromEntries(['f0','f05','f1','visual','sound','gap','judgement'].map(k=>[k,g(k)]))}
   if(document.querySelector('#blindfile'))opening.clip=document.querySelector('#blindfile').value
   let review={...formData.review}
   if(!formData.blind)review={...review,...Object.fromEntries(['topics','work','frame','baseline','structure','gain','reason','marketEvidence','feedback','remake','specialty','signal','grade'].map(k=>[k,g(k)])),gap:g('rgap'),strength:n('strength'),independent:n('independent'),verifiedLikes:n('verifiedLikes'),femaleOriginal:b('femaleOriginal'),marks:[0,1,2,3,4].map(i=>n('m'+i))}
   if(opening.judgement==='待核'&&formData.blind&&review.grade!=='D')review.grade=''
   data={opening,review}
 }
 if(kind==='kernel')data={line:g('line'),reason:g('reason'),priority:n('priority'),checks:[0,1,2,3].map(i=>g('q'+i)==='yes'?true:g('q'+i)==='no'?false:null)}
 return {kind,ref,base,data,revision}
}
const $form=()=>document.getElementById('editor')
export function liveForm(){
 const el=$form()
 if(!el)return
 const g=k=>el.elements.namedItem(k)?.value||''
 const grade=g('grade')||'_'
 el.querySelectorAll('[data-grades]').forEach(x=>{x.hidden=!x.dataset.grades.includes(grade);x.querySelectorAll('input,textarea,select').forEach(input=>input.disabled=x.hidden)})
 const sum=document.getElementById('markScore')
 if(sum){
    const pts=[0,1,2,3,4].map(i=>g('m'+i))
    sum.textContent=pts.every(p=>p!=='')?'加权分 '+pts.reduce((s,x,i)=>s+Number(x)*[5,5,4,4,2][i],0)+' / 100':'五项齐全后显示加权分。'
 }
 const beat=document.getElementById('miniBeat')
 if(beat){
    const d=Number(g('duration')),t=Number(g('cut'))
    beat.innerHTML=d>0&&t>0&&d>t?`<small>期待 ${t.toFixed(2)} 秒　·　切换后 ${(d-t).toFixed(2)} 秒</small><div><i style="width:${100*t/d}%"></i></div>`:'<small>填入实测总时长和切换点后显示时长分配。</small>'
 }
}

