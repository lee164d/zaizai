import {$,$$,state as S,E,icon,tool,btn,pill,when,dateStr,flow,step,nav,post,empty,fetchData,send,toast,enc,fileURL,realNow,running} from './base.js'
import {rail,bar,liveBadge,home,workflow} from './overview.js'
import {accounts,works,rankings,agents,library,history as journal} from './lists.js'
import * as details from './details.js'
import {mountBeats} from './beats.js'
import * as forms from './forms.js'
const views={home,flow:workflow,accounts,works,ranking:rankings,agents,library,log:journal}
const modals={account:details.acct,post:details.work,frame:details.frame,asset:details.asset,worker:details.worker,event:details.event,dates:details.dates,export:details.exp,health:details.health,pool:details.pool,help:details.help,find:details.find,new:forms.create,note:forms.note,upload:forms.upload,step:forms.stageForm,blind:forms.blind,assess:forms.assess,kernel:forms.kernel}
let stream,prevKey='',lastSign='',ticket=0,blob='',stack=[],saving=false,roundChanges=false,busyUploads=0
const dlg=()=>$('#panel')
const pageKey=()=>Object.hasOwn(views,location.hash.slice(1))?location.hash.slice(1):'home'
const initialRun=new URL(location.href).searchParams.get('run')
document.documentElement.dataset.theme=localStorage.getItem('zz.theme')||'light'
let probing=false,lastProbe=0
function sync(){
 if(!S.run)return
 const ok=S.connected&&Date.now()-S.last<29000
 if(!ok)S.connected=false
 const warn=S.health.issues||[],problem=S.health.lastError||S.run.issues[0]||warn[0]
 const latest=S.runs[0]
 const sig=$('#signal')
 if(sig)sig.innerHTML=liveBadge()
 const alert=$('#issue')
 const notice=!ok?`<div class="banner">${icon('cloud_off')}<span>本机服务未连接。显示最后一次记录，运行状态待核。</span>${btn('重连','refresh','refresh','inline')}</div>`:
 problem?`<div class="banner">${icon('warning')}<span>${E(problem)}</span>${btn('查看详情','nav','arrow_forward','inline','agents')}</div>`:latest&&latest.id!==S.run.id?`<div class="banner latest">${icon('calendar_month')}<span>正在查看往期记录。最新轮次为 ${E(latest.title)} · ${dateStr(latest.stop,'full')}</span>${btn('切到最新','run','arrow_forward','inline',latest.id)}</div>`:''
 if(alert.dataset.html!==notice){alert.innerHTML=notice;alert.dataset.html=notice}
 const count=$('#running')
 if(count)count.textContent=S.run.stats.groups?running():'—'
 $('#foot').innerHTML=`<span>专业库 V1　·　北京时间　·　本机存储</span><button type="button" data-act="health">${ok?'最近检查 '+dateStr(S.health.lastSweep,'clock'):'最后连接 '+dateStr(S.health.now,'clock')}　${icon(ok?'cloud_done':'cloud_off')}</button>`
 const needsReview=flow().some(x=>x.state==='active'&&(x.seq?Date.parse(S.run.values.find(v=>v.seq===x.seq)?.at)+90000<=realNow():x.id==='scan'&&!S.run.agents.some(a=>a.status==='running'&&Date.parse(a.at)+90000>realNow())))
 if((!ok||needsReview)&&!probing&&Date.now()-lastProbe>9000){
   lastProbe=Date.now();probing=true
   load(S.run.id,needsReview).catch(()=>{S.connected=false}).finally(()=>{probing=false})
 }
 const key=S.run.agents.map(a=>a.status==='running'&&Date.parse(a.at)+90000>realNow()&&ok).join(',')
 if(prevKey!==key&&S.page==='agents')renderMain()
 prevKey=key
}
function renderMain(){
 if(!S.run)return
 const focused=document.activeElement,query=focused?.id==='query',at=query?focused.selectionStart:0
 const main=$('#main')
 main.innerHTML=views[S.page]()
 if(query&&$('#query')){$('#query').focus({preventScroll:true});$('#query').setSelectionRange(at,at)}
}
function paint(){
 $('#rail').innerHTML=rail()
 $('#bar').innerHTML=bar()
 document.title=nav.find(x=>x[0]===S.page)[3]+' · 在在 Studio'
 renderMain();sync()
}
function reset(){Object.assign(S,{market:'',order:'',q:'',filter:'',platform:'',view:''})}
function go(p,settings={}){
 if(!Object.hasOwn(views,p))return
 if(!tryClose())return
 S.page=p;reset();Object.assign(S,settings)
 if(location.hash!=='#'+p)history.pushState({},'','#'+p)
 paint();scrollTo({top:0});$('#main').focus({preventScroll:true})
}
function status(h){
 S.health=h;S.connected=true;S.last=Date.now();S.clockDelta=Date.parse(h.now)-Date.now()
}
async function load(id,force=false){
 const next=++ticket
 const d=await fetchData('/api/data'+(id?'?id='+enc(id):''))
 if(next!==ticket)return
 if(S.health?.started&&S.health.started!==d.health.started){
   S.setup=await fetchData('/api/setup')
   S.meta=new Map(S.setup.pool.accounts.map(x=>[x.id,x]))
   if(next!==ticket)return
 }
 const switched=d.run.id!==S.run?.id,previous=S.run?.revision
 S.run=d.run;S.runs=d.runs;status(d.health)
 if(switched){reset();S.branch='';roundChanges=false}
 if(!Object.hasOwn(S.run.flows,S.branch))S.branch=Object.keys(S.run.flows)[0]||''
 S.posts=d.run.accounts.flatMap(a=>a.posts.map(p=>({...p,author:a.id})))
 S.images=d.run.id===S.setup.baseline?S.setup.images:[]
 const old=$('#newData')
 if(old&&previous!==d.run.revision)old.remove()
 if(dlg().open&&previous!==d.run.revision&&!saving){
    const notice=document.createElement('div')
    notice.className='notice';notice.id='newData';notice.textContent='有新记录。此窗口保留打开时的内容，重开可查最新版本。'
    $('.modalbody').prepend(notice)
 }
 const address=new URL(location.href)
 address.searchParams.set('run',d.run.id)
 history.replaceState({},'',address)
 if(force||switched||previous!==d.run.revision)paint()
 else sync()
}
function live(){
 stream?.close()
 stream=new EventSource('/api/stream')
 stream.onmessage=async e=>{
  try{
    const h=JSON.parse(e.data)
    if(h.started!==S.health.started){
     S.setup=await fetchData('/api/setup')
     S.meta=new Map(S.setup.pool.accounts.map(x=>[x.id,x]))
     await load(S.run.id,true)
     return
    }
    const reload=h.revision!==S.health.revision||!S.connected||JSON.stringify(h.issues)!==JSON.stringify(S.health.issues)
    if(reload){await load(S.run.id);return}
    status(h);sync()
  }catch(e){S.connected=false;sync()}
 }
 stream.onerror=()=>{S.connected=false;sync()}
}
function revoke(){
 if(blob){URL.revokeObjectURL(blob);blob=''}
}
function tryClose(){
 if(!dlg().open)return true
 if(saving||busyUploads)return false
 if(S.changed){askLeave();return false}
 closeAll();return true
}
function closeAll(){
 if($('#over').open)$('#over').close()
 if(dlg().open)dlg().close()
 revoke();dlg().innerHTML='';stack=[]
 S.form=null;S.detail=null;S.changed=false
}
function askLeave(){
 const top=$('#over')
 top.innerHTML=`<div class="modalhead"><h2 id="over-title">尚有未保存的填写</h2></div><div class="modalbody">放弃后只关闭本次编辑，已保存的版本与素材仍保留。</div><div class="dialogfoot">${btn('继续填写','stay','','btn soft')}${btn('放弃填写','discard','','btn outline')}</div>`
 top.showModal()
}
function back(){
 if(saving||busyUploads)return
 if(S.changed){askLeave();return}
 if(stack.length){
   const before=stack.pop()
   open(before.a,before.v,true).then(()=>{$('.modalbody').scrollTop=before.scroll})
 }else closeAll()
}
async function open(a,v='',old=false){
 if(!Object.hasOwn(modals,a))return
 if(S.changed&&!old){toastError('请先保存或取消当前填写。');return}
 if(saving||busyUploads)return
 const modal=await modals[a](v)
 if(!old&&dlg().open&&S.detail)stack.push({...S.detail,scroll:$('.modalbody')?.scrollTop||0})
 S.detail={a,v};S.form=modal.form||null;S.changed=false
 revoke()
 const d=dlg()
 d.className=modal.cl||''
 d.innerHTML=`<div class="modalhead">${stack.length?tool('arrow_back','返回上一层','back'):''}<h2 id="modal-title">${E(modal.title)}</h2>${tool('close','关闭','close')}</div>
 <div class="modalbody">${modal.body}</div>${modal.footer?`<div class="dialogfoot">${modal.footer}</div>`:''}`
 if(!d.open)d.showModal()
 $('.modalbody').scrollTop=0
 if($('#find'))$('#find').focus()
 else $('#modal-title').setAttribute('tabindex','-1'),$('#modal-title').focus({preventScroll:true})
 forms.liveForm()
 mountBeats()
 if(a==='blind'&&$('#blindfile')?.value)setClip($('#blindfile').value)
}
function toastError(s){
 const message=s instanceof Error?s.message:s
 if($('#formerr'))$('#formerr').textContent=message
 else if(dlg().open){
   let el=$('#infoError')
   if(!el){el=document.createElement('div');el.id='infoError';el.className='formerror';$('.modalbody').prepend(el)}
   el.textContent=message
 }else toast(message)
}
function uploading(file,stage,branch,cb){
 const api='/api/upload?id='+enc(S.run.id)+'&stage='+enc(stage)+'&branch='+enc(branch)+'&name='+enc(file.name)
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest()
  xhr.open('POST',api)
  xhr.setRequestHeader('X-Studio-Token',S.setup.token)
  xhr.upload.onprogress=e=>{if(e.lengthComputable)cb(e.loaded/e.total)}
  xhr.onload=()=>{let r;try{r=JSON.parse(xhr.responseText)}catch{}
    if(xhr.status!==201||!r?.id)reject(Error(r?.error||'导入失败。'))
    else resolve(r)}
  xhr.onerror=()=>reject(Error('导入中断，请检查本机服务。'))
  xhr.send(file)
 })
}
async function save(){
 if(saving||busyUploads||!S.form)return
 const f=S.form,submit=$('button[type=submit]',dlg())
 const err=$('#formerr')
 err.textContent=''
 if(!S.connected){toastError('服务尚未连接。请保留本页，重连后再保存。');return}
 saving=true;submit.disabled=true
 try{
  let id=S.run.id,after=''
  if(f.kind==='upload'){
    const files=[...$('#editor input[type=file]').files],stage=$('#editor [name=stage]').value
    const bar=$('#transfer')
    bar.hidden=false
    for(let i=f.done||0;i<files.length;i++){
      $('#editStatus').textContent='正在导入 '+(i+1)+' / '+files.length
      await uploading(files[i],stage,f.branch,p=>bar.value=100*(i+p)/files.length)
      f.done=i+1
    }
    after='已保存 '+files.length+' 份本机素材'
  }else{
    const body=forms.collect(f)
    if(f.kind==='new'){
      const res=await send('new',body)
      id=res.id;S.page='home';after='已创建分工表，尚未启动任务'
      history.replaceState({},'','#home')
    }else{
      const res=await send('write?id='+enc(id),body)
      after='记录已保存 · #'+res.seq
    }
  }
  S.changed=false;closeAll();await load(id,true);toast(after)
 }catch(e){toastError(e)}finally{saving=false;submit.disabled=false}
}
async function act(a,v,el){
 if(a==='stay')return $('#over').close()
 if(a==='discard'){S.changed=false;$('#over').close();return back()}
 if(a==='close')return tryClose()
 if(a==='back')return back()
 if(a==='nav')return go(v)
 if(a==='country')return go('accounts',{market:v,filter:S.chart==='boundary'?'read':'new'})
 if(a==='gaps')return go('accounts',{filter:'gap'})
 if(a==='theme'){
   const root=document.documentElement
   root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
   localStorage.setItem('zz.theme',root.dataset.theme);$('#bar').innerHTML=bar();sync();return
 }
 if(a==='run'){
   if(!tryClose())return
   await load(v,true);window.scrollTo(0,0);return
 }
 if(a==='refresh'){
   if(!S.run)return startup(initialRun)
   try{await send('refresh',{})}catch(e){if(!S.connected||e.status===403)return startup(S.run?.id);throw e}
   closeAll();await load(S.run.id,true);toast('已从本机重新读取');return
 }
 if(a==='reset'){reset();return renderMain()}
 if(a==='filter'||a==='chart'){S[a]=v;return renderMain()}
 if(a==='backup'){
   let box=$('#backupResult')
   el.disabled=true;box.textContent='正在复制并校验来源与记录…'
   try{const r=await send('backup',{});box.className='note';box.textContent='备份已校验 · '+r.files+' 个文件\n'+r.directory}
   finally{el.disabled=false}
   return
 }
 if(a==='updatebranch'){
   if(!tryClose()||!Object.hasOwn(S.run.flows,v))return
   S.branch=v;return go('flow')
 }
 if(a==='seek'){
   const player=$('#clip');if(!player)return
   player.pause();player.currentTime=+v;return
 }
 if(a==='playfirst'||a==='hearfirst'){
   const player=$('#clip')
   if(player){player.pause();player.muted=a!=='hearfirst';player.currentTime=0;await player.play()}
   return
 }
 if(Object.hasOwn(modals,a))return open(a,v)
}
function setClip(id,file){
 const box=$('#blindzone'),f=file||S.run.attachments.find(t=>t.id===id)
 if(!f){revoke();if(box)box.innerHTML='<div class="blindview">请选择这一条的开头片段</div>';return}
 revoke()
 const u=file?(blob=URL.createObjectURL(file)):fileURL(id)
 const video=(f.type||f.mime||'').startsWith('video/')
 box.innerHTML=`<div class="blindview">${video?`<video muted playsinline preload="auto" id="clip" src="${E(u)}"></video>`:`<img src="${E(u)}" alt="本机核对图">`}</div>`+
 (video?`<div class="actions">${btn('静音看首秒','playfirst','play_arrow','btn soft')+btn('原声复听','hearfirst','graphic_eq','btn soft')+btn('首帧','seek','','chip','0')+btn('0.5 秒','seek','','chip','0.5')+btn('0.97 秒','seek','','chip','0.97')}</div>`:'')
 if(video){
   const x=$('#clip')
   x.onplay=()=>{function stop(){if(x.paused)return;if(x.currentTime>=.97){x.pause();x.currentTime=.97}else requestAnimationFrame(stop)}stop()}
 }
}
async function onChange(el){
 if(el.dataset.filter){S[el.dataset.filter]=el.value;return renderMain()}
 if(el.id==='dayFilter'){
   const matches=$$('[data-date]',dlg());matches.forEach(e=>e.hidden=!!el.value&&e.dataset.date!==el.value)
   $('#noDay').hidden=matches.some(x=>!x.hidden);return
 }
 if(el.id==='localclip'&&el.files.length){if($('#blindfile'))$('#blindfile').value='';return setClip(null,el.files[0])}
 if(el.id==='blindfile')return setClip(el.value)
 const addShot=(target,ref)=>{
   const lines=target.value.trimEnd()
   target.value=(lines?lines+'\n?':'0')+' | '+ref
   target.dispatchEvent(new Event('input',{bubbles:true}))
 }
 if(el.hasAttribute('data-shot')&&el.value){
   addShot($('#editor').elements.namedItem('shots'),el.value)
   el.value=''
   $('#editStatus').textContent='已追加，请核对图片顺序并填写 ? 处的秒数'
   return
 }
 if(el.dataset.attach){const target=$('#editor').elements.namedItem(el.dataset.attach);target.value=el.value;target.dispatchEvent(new Event('input',{bubbles:true}))}
 if(el.dataset.inline&&el.files.length){
   const target=$('#editor').elements.namedItem(el.dataset.inline)
   busyUploads++;el.disabled=true
   try{
     if(el.dataset.inline==='shots'){
       const files=Array.from(el.files)
       for(const [i,file] of files.entries()){
         const a=await uploading(file,'frames',S.branch,p=>$('#editStatus').textContent='导入成图 '+(i+1)+' / '+files.length)
         addShot(target,'asset:'+a.id)
       }
       el.value=''
       await load(S.run.id)
       $('#editStatus').textContent='已按选择顺序追加，请核对图片顺序并填写 ? 处的秒数'
       return
     }
     const a=await uploading(el.files[0],el.dataset.step,S.branch,p=>$('#editStatus').textContent='导入中 '+Math.round(p*100)+'%')
     target.value='asset:'+a.id;if(!S.run.attachments.some(t=>t.id===a.id))await load(S.run.id);target.dispatchEvent(new Event('input',{bubbles:true}));$('#editStatus').textContent='素材已入库'
   }finally{busyUploads--;el.disabled=false}
 }
}
document.addEventListener('click',e=>{
 const l=e.target.closest('a[href^="#"]')
 if(l&&l.getAttribute('href')!=='#main'){e.preventDefault();return go(l.hash.slice(1))}
 const b=e.target.closest('[data-act]')
 if(b){e.preventDefault();act(b.dataset.act,b.dataset.v||'',b).catch(toastError)}
 else if(e.target===dlg()){
   const r=dlg().getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)tryClose()
 }
})
document.addEventListener('input',e=>{
 const el=e.target
 if(el.id==='query'){S.q=el.value;if(!e.isComposing)renderMain()}
 if(el.id==='find')$('#findResults').innerHTML=details.findHtml(el.value)
 if(el.closest('#editor')){S.changed=true;forms.liveForm();if($('#formerr'))$('#formerr').textContent=''}
})
document.addEventListener('change',e=>onChange(e.target).catch(toastError))
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='editor')save().catch(toastError)})
dlg().addEventListener('cancel',e=>{e.preventDefault();back()})
window.addEventListener('popstate',()=>{if(!S.changed)go(pageKey())})
window.addEventListener('beforeunload',e=>{if(S.changed||saving||busyUploads){e.preventDefault();e.returnValue=''}})
window.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&S.run){e.preventDefault();open('find').catch(toastError)}
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.run)load(S.run.id).catch(()=>{S.connected=false;sync()})})
async function startup(id){
 try{
    S.setup=await fetchData('/api/setup')
    S.meta=new Map(S.setup.pool.accounts.map(a=>[a.id,a]))
    S.page=pageKey()
    await load(id,true).catch(e=>{if(e.status===404)return load(null,true);throw e})
    live()
 }catch(e){
    S.connected=false
    $('#main').innerHTML=empty('cloud_off','无法读取本机工作台',e.message,btn('重新连接','refresh','refresh','btn primary'))
 }
}
setInterval(sync,3000)
startup(initialRun)

