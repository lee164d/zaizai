import {resolve as redLink} from './red-links.js'
const $=id=>document.getElementById(id)
const P={tt:'TikTok',ig:'Instagram',xh:'小红书'},T={verified:'已核关联',primary:'主入口',pending:'身份待核',blocked:'受阻',not_found:'未找到',checked:'已核边界',partial:'截断',observed:'仅读主页'}
const E=s=>String(s??'').replace(/[&"'<>]/g,c=>'&#'+c.charCodeAt(0)+';')
const anchor=(u,t)=>/^https:\/\//i.test(u)?'<a target="_blank" rel="noopener noreferrer" href="'+E(u)+'">'+E(t)+' ↗</a>':E(t)
const link=(u,t,home,original)=>{
 const a=redLink(u,home,original)
 return !a?anchor(u,t):!a.href?E(t)+' · 入口待核':a.direct?anchor(a.href,t):anchor(a.href,t+' · 作者主页')
}
let items=[],rev='',lock=false
const id=new URL(location.href).searchParams.get('run')
async function get(p){const r=await fetch(p,{cache:'no-store'});if(!r.ok)throw Error(r.status);return r.json()}
async function load(){
 if(lock)return
 lock=true
 try{
 const {run:r}=await get('/api/data'+(id?'?id='+encodeURIComponent(id):''))
 $('err').textContent=''
 $('stamp').textContent=r.title+'　·　'+new Date(r.stop).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' 北京时间截止　·　同步于 '+new Date().toLocaleTimeString()
 const version=[r.id,r.revision,r.readError].join()
 if(rev===version)return
 const [{pool},extra]=await Promise.all([get('/api/setup'),get('/cross-pool.txt')])
 const c=r.cross
 $('back').href='/?run='+encodeURIComponent(r.id)
 items=pool.accounts.map(a=>{
 const main=r.accounts.find(x=>x.id===a.id)
 const rows=extra.filter(x=>x.seat===a.seat)
 const flag=c?.flags?c.flags[a.seat]:rows.find(x=>x.primaryFlag)?.primaryFlag
 const slots=Object.keys(P).map(platform=>{
 const primary=platform===a.platform,key=a.seat+'/'+platform
 const frozen=c?.list.find(x=>x.key===key)
 const x=primary?{status:'primary',url:a.url,reason:flag?.reason||'专业库 V1 主入口，仅代表观察来源。',evidence:flag?.evidence||[a.url]}:frozen||rows.find(v=>v.platform===platform)
 const obs=primary?main:c?.records.find(x=>x.key===key)
 const track=primary||!!frozen
 const posts=main.posts.filter(p=>(p.platform||a.platform)===platform&&p.inWindow)
 const state=track?(obs?.status==='pending'||!obs?'待扫描':T[obs.status]||'待核'):''
 return {...x,key,platform,obs,posts,state,track,primary,flag:primary&&flag}
 })
 return {...a,slots}
 })
 const slots=items.flatMap(a=>a.slots),total=k=>slots.filter(s=>s.status===k).length
 const summary=[['平台位置',slots.length],['主入口',total('primary')],['已核关联',total('verified')],['身份待核',total('pending')],['未找到',total('not_found')],['核查受阻',total('blocked')]]
 $('stats').innerHTML=summary.map(([t,n])=>'<div>'+t+'<b>'+n+'</b></div>').join('')
 $('scope').textContent=(r.readError?'数据源异常，以下为上次记录。':'')+(c?'本轮已核边界 '+(r.stats.checked+c.checked)+' / '+(180+c.list.length)+'　·　合并同作 '+c.duplicates+'　·　待判重 '+c.pending+'　·　纳入 '+r.stats.posts+' 条':'历史轮次仅查主入口，关联账号展示当前档案，未补算历史。')+'　主入口身份冲突 '+slots.filter(s=>s.flag).length+' 席。点击姓名查看依据。'
 rev=version;paint()
 }catch(e){rev='';$('err').textContent='连接异常，暂停更新。'+e.message}
 finally{lock=false}
}
function paint(){
 const open=new Set([...document.querySelectorAll('details[open]')].map(d=>d.id))
 const q=$('query').value.toLowerCase().trim(),p=$('platform').value,k=$('filter').value,m=$('country').value
 const result=items.filter(a=>(!m||m===a.country)&&[a.seat,a.name,...a.slots.map(s=>s.url)].join(' ').toLowerCase().includes(q)&&a.slots.some(s=>(!p||p===s.platform)&&(!k||s.status===k||k==='todo'&&s.state==='待扫描'||k==='blocked'&&s.obs?.status==='blocked'||k==='dup'&&s.posts.some(y=>y.crossDuplicate||y.needsComparison)||k==='flag'&&s.flag)))
 $('msg').textContent=result.length+' / 180 席　·　未找到仅指本次可查范围。已核关联按来源认定。'
 $('rows').innerHTML=result.map(a=>'<article><small>'+a.country+'　'+String(a.seat).padStart(3,'0')+'</small><details id="s'+a.seat+'" '+(open.has('s'+a.seat)?'open':'')+'><summary>'+E(a.name)+' ⌄</summary>'+a.slots.map(s=>'<p><strong>'+P[s.platform]+'</strong> '+E(s.reason)+' '+E(s.readAt?'主页读取 '+s.readAt:s.checkedOn?'核查日 '+s.checkedOn:'')+' '+(s.evidence||[]).map((u,i)=>link(u,'依据'+(i+1))).join(' ')+'<br>'+E(s.obs?.reason||'')+' '+E(s.obs?.at||'')+' '+(s.obs?.boundary?.url?link(s.obs.boundary.url,'边界',s.url):'')+s.posts.map(v=>'<br>'+link(v.url,v.title||'原帖',s.url,v.openUrl)+' '+E(v.display)+' '+E(v.time)+' '+(v.needsComparison?'待判重':v.crossDuplicate?link(v.sameAs,'并入原作'):'')+' '+E(v.comparison)).join('')+'</p>').join('')+'</details>'+a.slots.map(s=>'<div class="slot">'+link(s.url,P[s.platform])+'<span class="tag '+(s.flag||s.obs?.status==='blocked'||s.status==='blocked'?'bad':s.status==='verified'||s.obs?.status==='checked'?'ok':s.status==='pending'?'wait':'')+'">'+(s.flag?'归属冲突':T[s.status])+(s.state?' · '+s.state:'')+'</span></div>').join('')+'</article>').join('')
}
for(const n of ['country','platform','filter','query'])$(n).oninput=paint
$('refresh').onclick=()=>{rev='';load()}
load();setInterval(()=>{if(!document.hidden)load()},15000)
