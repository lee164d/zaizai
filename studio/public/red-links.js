const key='zaizai.red.links.v1'
export const rows=await fetch('/red-links.txt',{cache:'no-store'}).then(r=>r.json()).catch(()=>[])
let saved={}
try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
const profile=/^https:\/\/www\.xiaohongshu\.com\/user\/profile\/[a-f0-9]{24}$/i
export function resolve(u,home,original){
 const m=String(u).match(/^https:\/\/(?:www\.)?xiaohongshu\.com\/(?:explore|discovery\/item|search_result|user\/profile\/[a-f0-9]{24})\/([a-f0-9]{24})(?:[?#]|$)/i)
 if(!m)return null
 const id=m[1],row=rows.find(x=>x.id===id)
 const account=[home,row?.account,String(u).split('?')[0].split('/').slice(0,-1).join('/')].find(x=>profile.test(x))
 for(const v of [original,saved[id],row?.openUrl,u]){
  if(!v)continue
  try{const a=new URL(v)
   if(!account && a.pathname.startsWith('/user/'))continue
   if(a.origin==='https://www.xiaohongshu.com'&&!a.username&&!a.password&&[account+'/'+id,'/explore/'+id].includes(a.pathname.startsWith('/user/')?a.origin+a.pathname:a.pathname)&&a.searchParams.get('xsec_token'))return {href:v,account,id,direct:true}
  }catch{}
 }
 return {href:account,account,id,direct:false}
}
const list=globalThis.document?.getElementById('redList')
if(list){
 function render(){
 list.replaceChildren()
 let n=0
 for(const x of rows){
 const a=resolve(x.account+'/'+x.id),p=document.createElement('article')
 const link=(v,t)=>{const el=document.createElement('a');el.href=v;el.textContent=t;el.target='_blank';el.rel='noopener noreferrer';p.append(el)}
 p.append(x.title+' ')
 if(a.direct){link(a.href,x.openUrl===a.href?'已复开原帖':'主页笔记链接');n++}
 link(x.account,'作者主页')
 p.dataset.note=x.id;list.append(p)
 }
 document.querySelector('h2').textContent=n+' 条有完整链接 · '+(rows.length-n)+' 条仅主页'
 }
 render()
 document.querySelector('button').onclick=()=>{
 let count=0
 for(const v of document.querySelector('textarea').value.trim().split(/\s+/)){
 const x=rows.find(x=>v.startsWith(x.account+'/'+x.id+'?'))
 if(x&&resolve(x.account+'/'+x.id,x.account,v)?.href===v){saved[x.id]=v;count++}
 }
 localStorage.setItem(key,JSON.stringify(saved));render()
 document.querySelector('output').textContent='已在本机更新 '+count+' 条'
 }
}