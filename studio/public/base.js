import {resolve as redLink} from './red-links.js'
export const $=(sel,r=document)=>r.querySelector(sel)
export const $$=(sel,r=document)=>[...r.querySelectorAll(sel)]
export const E=s=>String(s??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';')
export const url=s=>{try{let x=new URL(s);if(['https:','http:'].includes(x.protocol))return E(x.href)}catch{}return ''}
export const enc=encodeURIComponent
export const num=n=>Number(n||0).toLocaleString('en-US')
export const icon=(key,cl='')=>`<span class="mi ${cl}" aria-hidden="true">${E(key)}</span>`
export const btn=(text,act,ic='',cl='btn',val='',attrs='')=>`<button type="button" class="${cl}" data-act="${act}" data-v="${E(val)}" ${attrs}>${ic?icon(ic):''}${text?`<span>${E(text)}</span>`:''}</button>`
export const tool=(ic,txt,act,val='',cl='iconbtn')=>btn('',act,ic,cl,val,`aria-label="${E(txt)}" title="${E(txt)}"`)
const externalLink=(u,name='查看原帖',cl='inline',ic='arrow_outward')=>url(u)?`<a class="${cl}" href="${url(u)}" aria-label="${E(name||'打开来源')}" target="_blank" rel="noopener noreferrer">${E(name)}${ic?icon(ic):''}</a>`:''
export const out=(u,name='查看原帖',cl='inline',ic='arrow_outward')=>{
 if(!String(u).includes('xiaohongshu.com'))return externalLink(u,name,cl,ic)
 const p=state.posts?.find(x=>x.url===u)
 const a=redLink(u,p?.sourceHome||(p&&meta(p.author).url),p?.openUrl)
 if(!a)return externalLink(u,name,cl,ic)
 if(!a.href)return '<span>笔记入口待核</span>'
 if(!a.direct)return externalLink(a.account,(name&&name!=='查看原帖'&&name!=='回原帖核对'?name+' · ':'')+'作者主页','inline','person')
 return externalLink(a.href,name,cl,ic)+(a.account&&name? ' '+externalLink(a.account,'作者主页','inline','person'):'')
}
export const raw=(p,label='原始记录')=>p?`<a class="inline" href="/api/raw?path=${enc(p)}" target="_blank" rel="noopener">${E(label)}${icon('open_in_new')}</a>`:''
export const pill=(s,t='',i='')=>`<span class="pill ${t}">${i?icon(i):''}${E(s)}</span>`
export const chip=(s,action,value,on=false,extra='')=>`<button type="button" class="chip ${on?'selected':''}" data-act="${action}" data-v="${E(value)}" aria-pressed="${on}">${on?icon('check'):''}${E(s)}${extra}</button>`
export const dateStr=(stamp,mode='short')=>{
 if(!stamp)return '未记录'
 const t=new Date(stamp)
 if(!Number.isFinite(+t))return String(stamp).slice(0,24)
 const iso=new Date(+t+28800000).toISOString()
 return mode==='clock'?iso.slice(11,19):mode==='min'?iso.slice(11,16):mode==='day'?iso.slice(0,10):mode==='date'?iso.slice(5,10).replace('-','月')+'日':mode==='full'?iso.slice(0,19).replace('T',' '):iso.slice(5,16).replace('T',' ')
}
export const when=(t,m)=>`<time title="${E(dateStr(t,'full'))} · 北京时间">${E(dateStr(t,m))}</time>`
export const windowText=r=>dateStr(r.start)+' — '+dateStr(r.stop)
export const state={
  setup:null,run:null,runs:[],page:'home',prefs:{},branch:'',q:'',market:'',filter:'',order:'',view:'',health:{},connected:false,
  last:0,loading:false,form:null,detail:null,level:0,changed:false,flip:0,search:'',clockDelta:0
}
export const nav=[
 ['home','总览','space_dashboard','每日总览'],['flow','流程','conversion_path','制作流程'],['accounts','账号','group','专业参考库'],['works','作品','movie','窗口作品'],['ranking','候选','workspace_premium','候选与适配'],['agents','任务','hub','任务实况'],['library','素材','folder_open','素材与原帧'],['log','记录','history','全程记录']
]
export const stageIcons=['calendar_today','travel_explore','visibility','fact_check','format_list_numbered','lightbulb','center_focus_strong','graphic_eq','checkroom','animation','photo_library','movie_edit','content_cut','send','monitoring']
export const phaseGroups=['搜寻','适配','制作','发布']
export const phaseNames=['市场搜寻','内核与设计','样片与剪辑','发布与复盘']
export const tones=['violet','peach','teal','blue']
export const meta=id=>state.meta.get(id)||{}
export const account=id=>state.run.accounts.find(a=>a.id===id)
export const step=id=>state.setup.stages.find(s=>s.id===id)
export const flow=()=>state.run.flows[state.branch]||Object.values(state.run.flows)[0]
export const currentStep=()=>flow().find(s=>!['passed','skip'].includes(s.state))||flow().at(-1)
export const post=u=>state.posts.find(p=>p.url===u)
export const actorTone=s=>s==='running'||s==='completed'?'green':s==='unknown'||s==='paused'?'orange':['start_failed','failed','interrupted'].includes(s)?'red':'neutral'
export const acctTone=s=>({observed:'mint',checked:'green',blocked:'red',partial:'orange',pending:'neutral'})[s]||'neutral'
export const icoState=s=>({passed:'check_circle',active:'play_circle',blocked:'error',hold:'pause_circle',review:'schedule',skip:'remove_circle',idle:'radio_button_unchecked'})[s]||'circle'
export const platform=x=>x==='tt'?'TikTok':x==='xh'?'小红书':x==='ig'?'Instagram':x
export const agentName=a=>a.id===1?'主任务':'组 '+a.id
export const evidence=(s)=>s==='frames'?'有抽帧':'主页列表'
export const imgURL=id=>'/api/frame?file='+enc(id)
export const fileURL=(id,dl=false)=>'/api/file?id='+enc(state.run.id)+'&file='+enc(id)+(dl?'&download=1':'')
export const initials=(m,cl='')=>`<span class="avatar ${tones[(Number(m.seat||1)-1)%4]||'violet'} ${cl}" aria-hidden="true">${E([...String(m.name||m.id||'').replace(/^[_@. ]+/,'')].slice(0,/^[A-Za-z0-9]/.test(m.name)?2:1).join('').toUpperCase()||'·')}</span>`
export const empty=(ic,t,s,button='')=>`<div class="empty"><span>${icon(ic)}</span><h3>${E(t)}</h3><p>${E(s)}</p>${button}</div>`
export const section=(title,body,tag='')=>`<div class="section"><div class="line"><h3>${E(title)}</h3>${tag}</div>${body}</div>`
export const row=(label,html)=>`<div class="row"><span>${E(label)}</span><div>${html}</div></div>`
export const grid=(args)=>`<div class="kv">${args.map(([k,v])=>row(k,v)).join('')}</div>`
export const extract=(k,item)=>item?.[k]??''
export const jsonCard=x=>`<details class="json"><summary>查看原始字段</summary><pre>${E(JSON.stringify(x,null,2))}</pre></details>`
export function resolveText(x){
 if(x==null||x==='')return '—'
 if(typeof x==='boolean')return x?'是':'否'
 if(typeof x==='object')return E(JSON.stringify(x))
 if(typeof x==='string'&&x.startsWith('asset:')){
   const f=state.run.attachments.find(f=>'asset:'+f.id===x)
   if(f)return btn(f.name,'asset','attach_file','inline',f.id)
 }
 return url(x)?out(x,'查看来源'):E(x)
}
export const fetchData=async(p,opts={})=>{
 const r=await fetch(p,{cache:'no-store',...opts})
 const body=await r.json().catch(()=>null)
 if(!r.ok||!body)throw Object.assign(new Error(body?.error||'读取资料失败 · '+r.status),{status:r.status})
 return body
}
export const send=(p,data)=>fetchData('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':state.setup.token},body:JSON.stringify(data)})
let timer
export function toast(msg){
 clearTimeout(timer)
 const el=$('#toast')
 el.textContent=msg;el.classList.add('on');timer=setTimeout(()=>el.classList.remove('on'),4400)
}
export const preview=(img,cl='')=>`<button type="button" class="frame ${cl}" data-act="frame" data-v="${E(img.id)}"><img loading="lazy" src="${imgURL(img.id)}" alt="${E(img.title)}"><span>${E(img.label)}</span></button>`
export const assetIcon=f=>f.mime.startsWith('video/')?'movie':f.mime.startsWith('audio/')?'graphic_eq':f.mime.startsWith('image/')?'photo_camera':'description'
export const realNow=()=>Date.now()+state.clockDelta
export function effective(a){
 if((!state.connected||state.run.readError||state.health.lastError||realNow()-Date.parse(state.health.lastSweep)>30000)&&a.status==='running')return 'unknown'
 if(a.status!=='running')return a.status
 const age=realNow()-Date.parse(a.at)
 return age>=0&&age<90000?'running':'unknown'
}
export const running=()=>new Set(state.run.agents.filter(a=>a.id!==1&&a.name!=='/root'&&effective(a)==='running').map(a=>a.name)).size
export const tagLabel=x=>({保留:'优先看',专项:'专项看',对比:'同类对比',待核:'待核'})[x]||x
export const selectors=(arr,key,val)=>arr.map(([v,s])=>chip(s,key,v,val===v)).join('')
export const select=(options,key,value,label)=>`<select data-filter="${key}" aria-label="${E(label)}">${options.map(([v,txt])=>`<option value="${E(v)}" ${value===v?'selected':''}>${E(txt)}</option>`).join('')}</select>`
export const filesizes=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'

