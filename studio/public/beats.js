import {E,btn,icon,state as S,fileURL} from './base.js'
const field=(node,key)=>node.closest('form').elements.namedItem(key)
const fmt=x=>Number(x.toFixed(3))+'s'
const bounded=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const pad=n=>String(n).padStart(2,'0')
const L=28,R=632
export function parseMarks(txt){
 const points=[]
 for(const row of txt.split(/\n/)){
    const m=row.trim().match(/^(\d+(?:\.\d+)?)\s*(?:[sS]|秒)\s*(?:[|｜·,，:：\t ]+|$)(.*)$/)
    if(!m||!Number.isFinite(+m[1]))continue
    const fields=m[2].split(/[|｜]/).map(s=>s.trim())
    const level=fields.find(x=>/^[1-5]\s*\/\s*5$/.test(x))
    points.push({time:+m[1],level:level?+level[0]:null,label:fields.filter(x=>x!==level).join(' · ')})
 }
 return points.sort((a,b)=>a.time-b.time)
}
function draw(m,full=false){
 const {duration:d,cut,pts,levels}=m
 if(!(d>0&&Number.isFinite(d)&&d<=300))return ''
 const valid=pts.filter(x=>x.time<=d),curve=valid.filter(x=>x.level),cutOK=cut>0&&cut<d
 const x=t=>Math.round((L+t/d*(R-L))*10)/10
 const y=k=>126-16*k
 const h=full?294+valid.length*35:260
 const segments=curve.map((p,i)=>(i?'L':'M')+x(p.time)+' '+y(p.level)).join(' ')
 const shape=levels.map((p,i)=>`M${x(i*d/levels.length)} ${182-26*p}v${Math.max(2,52*p)}`).join('')
 const bars=Array.from({length:6},(_,i)=>i*d/5)
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 ${h}" role="img" aria-label="按时间排列的拍位与设计强度" font-family="Microsoft YaHei, sans-serif" font-size="16" fill="#46405c">
  <rect width="660" height="${h}" rx="21" fill="#f5f3fc"/>
  <text x="28" y="29" font-weight="bold">情绪设计 · 主观强度</text>
  <text x="632" y="29" fill="#85401c" text-anchor="end">${cutOK?'唯一切换 '+fmt(cut):'待定切换点'}</text>
  <rect x="28" y="40" width="604" height="92" rx="12" fill="white"/>
  ${[1,3,5].map(k=>`<path d="M28 ${y(k)}H632" stroke="#e6e0f2" stroke-dasharray="3 4"/>`).join('')}
  ${curve.length?`<path d="${segments}" stroke="#6955cb" fill="none" stroke-width="3.5" stroke-linejoin="round"/>
    ${curve.map(p=>`<circle cx="${x(p.time)}" cy="${y(p.level)}" r="5" stroke="white" stroke-width="2" fill="#5f4dc1"/>`).join('')}`:'<text x="330" y="91" text-anchor="middle">标记两处强度后连成曲线</text>'}
  ${shape?`<path d="${shape}" stroke="#18876e" stroke-width="1.45"/>`:'<text x="330" y="186" text-anchor="middle">未加载波形</text>'}
  ${valid.map(p=>`<path d="M${x(p.time)} 138v81" stroke="#7562db" stroke-dasharray="4 3"/>`).join('')}
  ${cutOK?`<path d="M${x(cut)} 39v179" stroke="#e56b33" stroke-width="3"/>`:''}
  <path d="M28 220H632" stroke="#cdc5e4"/>
  ${bars.map(t=>`<text x="${x(t)}" y="243" text-anchor="middle">${fmt(t)}</text>`).join('')}
  ${full?`<text x="28" y="276" font-size="15">${shape?'绿色为解码波形':'无音频读数'}　·　拍位与强度由创作者标注</text>${valid.map((p,i)=>`<text y="${304+35*i}" x="28">${fmt(p.time)}　${p.level?p.level+'/5':'—'}　${E(p.label.slice(0,30))}</text>`).join('')}`:''}
 </svg>`
}
export function beatView(){
 return `<section class="beatbox" id="beatbox"><div class="line"><h3>${icon('graphic_eq')} 逐拍对照</h3>
 ${btn('导出图','score-export','download','inline')}</div>
 <small>使用已截好的七秒文件。片内 0 秒对应上方原音源起点。紫线是创作预设，绿色波形只表示相对振幅。</small>
 <div id="beatPlayer"></div><div id="score"></div>
 <div class="line"><input type="range" id="position" min="0" max="1" step="0.001" value="0" aria-label="片段游标"><output id="cursor">0.000s</output></div>
 <div class="actions">${btn('读取波形','score-audio','graphic_eq','chip')}${btn('设为切换点','score-cut','check','chip')}${btn('标记这一拍','score-add','add','chip')}</div>
 <div class="scoreFields"><label>标记类型<select id="markType"><option>拟定</option><option>实听</option></select></label><label>强度<select id="tension"><option value="">不填</option>${[1,2,3,4,5].map(n=>`<option>${n}/5</option>`).join('')}</select></label>
 <label>声音和画面<input id="actionText" type="text" maxlength="100" placeholder="如，鼓点响，前爪落地"></label></div>
 <p id="beatInfo" aria-live="polite"></p><div id="beatKeys" class="actions"></div>
 <small>逐拍表可直接改。每行用 1.25s 开头，竖线分隔拍位、强度和动作。拍位从首行起顺数，弱起和念白可手写。实听标记需自行听辨。</small></section>`
}
function envelope(buf,d){
 const samples=buf.getChannelData(0),size=Math.min(buf.length,Math.floor(d*buf.sampleRate))
 const stride=Math.max(1,Math.floor(size/2000000))
 const bars=Array(360).fill(0),width=d*buf.sampleRate
 for(let k=0;k<size;k+=stride){
   const q=Math.floor(k*bars.length/width)
   bars[q]=Math.max(bars[q],Math.abs(samples[k]))
 }
 const max=Math.max(.001,...bars)
 return bars.map(x=>Math.round(100*x/max)/100)
}
export function mountBeats(){
 const node=document.getElementById('beatbox')
 if(!node||node.dataset.started)return
 node.dataset.started='yes'
 const get=k=>field(node,k),value=k=>get(k)?.value||''
 const el=id=>node.querySelector('#'+id)
 const info=t=>{el('beatInfo').textContent=t}
 const player=()=>el('beatPlayer').querySelector('video,audio')
 let pending=0,asset=null,buffer=null,m={duration:0,cut:0,pts:[],levels:[]}
 const set=(key,v)=>{get(key).value=v;get(key).dispatchEvent(new Event('input',{bubbles:true}))}
 const position=()=>Number(el('position').value)
 function cursor(t,seek=true){
   const media=player()
   el('position').value=t;el('cursor').value=position().toFixed(3)+'s'
   if(seek&&media&&Number.isFinite(media.duration)){media.pause();media.currentTime=bounded(position(),0,media.duration)}
   const needle=node.querySelector('#score i')
   if(needle)needle.style.left=(100*(L+(R-L)*position()/m.duration)/660)+'%'
 }
 function redraw(){
   const next=S.run.attachments.find(a=>'asset:'+a.id===value('file')&&/^(audio|video)\//.test(a.mime))||null
   if(next!==asset){
     buffer=null;asset=next;pending++
     const old=player()
     if(old){old.pause();old.removeAttribute('src');old.load()}
     const tag=asset?.mime.startsWith('video/')?'video':'audio'
     el('beatPlayer').innerHTML=asset?`<${tag} controls playsinline preload="metadata" src="${E(fileURL(asset.id))}"></${tag}>`:''
     const p=player()
     if(p){
      p.onloadedmetadata=()=>{if(p===player()){redraw();info('所选素材长 '+fmt(p.duration)+(Math.abs(p.duration-7)>.05?'。请先对齐七秒片段，工具不会自动跳过原曲前奏。':'。请实听后再标记。'))}}
      p.ontimeupdate=()=>cursor(p.currentTime,false)
      p.onerror=()=>info('当前浏览器无法播放此附件。可以手写拍位。')
     }
   }
   const d=Number(value('duration'))||player()?.duration||0
   m={duration:d,cut:Number(value('cut')),pts:parseMarks(value('beats')).slice(0,120),levels:buffer&&d>0&&d<=300?envelope(buffer,d):[]}
   const svg=draw(m)
   el('score').innerHTML=svg?svg+'<i></i>':'<p>填写总时长或选择已入库音视频后显示时间轴。</p>'
   el('position').max=svg?d:1;el('position').disabled=!svg
   el('beatKeys').innerHTML=m.pts.map((p,i)=>btn(fmt(p.time),'score-goto','','chip',p.time,'title="'+E(p.label)+'"'+(p.time>d?' disabled':''))).join('')
   cursor(position(),false)
   if(m.pts.some(p=>p.time>d))info('超出总时长的拍位暂不绘制，请检查截取范围。')
 }
 async function readAudio(){
   if(!asset)return info('先在上方选择或导入原影音文件。')
   if(asset.size>67108864||!Number.isFinite(player()?.duration)||player().duration>90)return info('预览波形请使用已加载、90 秒与 64 MB 以内的短片。')
   const n=++pending
   try{
     info('正在本机读取波形…')
     const r=await fetch(fileURL(asset.id))
     if(!r.ok)throw Error()
     const ctx=new OfflineAudioContext(1,1,22050)
     const decoded=await ctx.decodeAudioData(await r.arrayBuffer())
     if(n!==pending||!node.isConnected)return
     buffer=decoded;redraw();info('已解码第一声道。波形显示相对音量，重音请实听判断。')
   }catch{if(n===pending)info('没有可读音轨。请确认文件，或直接填写逐拍表。')}
 }
 el('position').addEventListener('input',()=>cursor(position()))
 el('score').onclick=e=>{
    const rect=el('score').getBoundingClientRect()
    if(m.duration)cursor(m.duration*bounded(((e.clientX-rect.left)*660/rect.width-L)/(R-L),0,1))
 }
 node.addEventListener('click',e=>{
  const b=e.target.closest('[data-act^="score-"]')
  if(!b)return
  e.preventDefault();e.stopPropagation()
  const a=b.dataset.act
  if(a==='score-audio')return void readAudio()
  if(!draw(m))return info('请先提供有效的片段时长。')
  if(a==='score-goto')return cursor(+b.dataset.v)
  if(a==='score-cut'){
    if(!(position()>0&&position()<m.duration))return info('切换点应在片段内部。')
    set('cut',String(position()));info('已将游标写入切换点。保存步骤后入库。')
  }
  if(a==='score-add'){
    const t=position(),n=m.pts.length
    if(n>=120)return info('预览上限为 120 个拍位，其余文字仍可记录。')
    if(m.pts.find(x=>x.time===t))return info('此刻已有标记，请在逐拍表中修改。')
    if(el('markType').value==='实听'&&!player())return info('请先选择真实音源，或用拟定标记。')
    const slot=value('mode')==='乐句八拍'?'第'+(1+Math.floor(n/8))+'组第'+(1+n%8)+'拍':pad(n+1)
    const line=[fmt(t),el('markType').value+' '+slot,el('tension').value,el('actionText').value.trim()].filter(Boolean).join(' | ')
    set('beats',[value('beats').trim(),line].filter(Boolean).join('\n'))
    el('actionText').value='';info('已加入逐拍表，保存步骤后入库。')
  }
  if(a==='score-export'){
    const file=new Blob([draw(m,true)],{type:'image/svg+xml;charset=utf-8'})
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=S.run.date+'-在在-逐拍图.svg';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  }
 })
 node.closest('form').addEventListener('input',e=>{if(['duration','cut','beats','file'].includes(e.target.name))redraw()})
 redraw()
}

