'use strict'
const fs=require('node:fs'),path=require('node:path')
const {instant}=require('./bridge/manifest.cjs')
const clean=s=>String(s||'').split(/[?#]/)[0].replace(/\/+$/,'')
function check(ok,msg){if(!ok)throw Error('跨平台 · '+msg)}
function postUrl(x,link){
 const u=clean(require('./red-note.cjs')({url:link},x.url).url||link)
 const ok={ig:/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reel|tv)\/[\w-]+$/,tt:/^https:\/\/(?:www\.)?tiktok\.com\/@[\w.-]+\/(?:video|photo)\/\d+$/,xh:/^https:\/\/(?:www\.)?xiaohongshu\.com\/(?:explore|discovery\/item)\/\w+$/}
 check(ok[x.platform]?.test(u),'原帖链接或平台不符 '+u)
 if(x.platform==='tt')check(u.toLowerCase().startsWith(clean(x.url).toLowerCase()+'/'),'作者不符')
 return u
}
function read(dir,name){
 const file=path.join(dir,name)
 const s=fs.lstatSync(file)
 check(s.isFile()&&s.size<16000000,'文件无效')
 return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
}
function conflicts(){
 return Object.fromEntries(read(path.join(__dirname,'public'),'cross-pool.txt').filter(x=>x.primaryFlag).map(x=>[x.seat,x.primaryFlag]))
}
function queue(pool){
 const people=pool.accounts
 const extra=read(path.join(__dirname,'public'),'cross-pool.txt')
 check(extra.length===people.length*2,'关联表缺行')
 const seen=new Set(),urls=new Set(),list=[]
 for(const x of extra){
   const a=people[x.seat-1],k=x.seat+'/'+x.platform
   check(a&&a.seat===x.seat&&a.platform!==x.platform&&['ig','xh','tt'].includes(x.platform)&&!seen.has(k),k)
   seen.add(k)
   if(x.status!=='verified')continue
   const u=clean(x.url).toLowerCase()
   check(u&&x.evidence?.length&&x.reason&&!urls.has(u),'证据不足或关联重复 '+k)
   urls.add(u);list.push({...x,key:k,id:a.id,primary:a.url,name:a.name,country:a.country})
 }
 return list
}
function validate(list,records,run){
 const items=new Map(list.map(x=>[x.key,x])),used=new Set(),works=new Set()
 const from=Date.parse(run.from),to=Date.parse(run.to)
 const time=t=>Date.parse(instant(t)||'')
 check(Array.isArray(records),'回报需为数组')
 return records.map(r=>{
   const x=items.get(r.key)
   check(x&&!used.has(x.key)&&r.url===x.url,'不在本轮清单、重复或链接错误 '+r.key)
   used.add(x.key)
   check(['checked','partial','blocked'].includes(r.status)&&r.reason?.trim()&&time(r.at)>=to&&time(r.at)<=Date.now()+1000,'状态、时间或依据不完整')
   let boundary=null
   if(r.status==='checked'){
     check(time(r.boundary?.time)<=from&&!r.boundary.pinned,'缺少窗口外的非置顶边界')
     boundary={time:r.boundary.time,url:postUrl(x,r.boundary.url)}
   }
   check(Array.isArray(r.posts)&&!(r.status==='blocked'&&r.posts.length),'请核对帖子列表')
   const posts=r.posts.map(p=>{
     const url=postUrl(x,p.url),t=time(p.time)
     check(!works.has(url)&&t>from&&t<=to&&!p.pin&&!p.pinned&&p.timeBasis?.trim(),'时间缺失、越界、置顶或重复 '+url)
     works.add(url)
     return {...require('./red-note.cjs')(p,x.url),url,time:p.time,timeBasis:p.timeBasis,platform:x.platform,inWindow:true,
       title:String(p.title||''),display:String(p.display??''),sound:String(p.sound||''),at:r.at,
       sameAs:clean(p.sameAs),comparison:String(p.comparison||'').trim()}
   })
   return {key:x.key,url:r.url,status:r.status,reason:r.reason,at:r.at,boundary,posts}
 })
}
function merge(main,extra,flag){
 if(flag)main=main.map(p=>({...p,identityHold:true}))
 const originals=new Set(main.filter(p=>!p.identityHold&&p.inWindow&&!p.pin&&!p.pinned).map(p=>clean(p.url)))
 const result=[...main]
 for(const p of extra.filter(p=>!p.sameAs))originals.add(clean(p.url))
 for(const p of extra){
   const dup=!!p.sameAs&&p.sameAs!==p.url&&originals.has(p.sameAs)&&!!p.comparison
   const wait=(!dup&&!!p.sameAs)||(!p.comparison&&originals.size>1&&(main.some(q=>!q.identityHold&&q.inWindow)||extra.some(q=>q.platform!==p.platform)))
   result.push({...p,crossDuplicate:dup,needsComparison:wait})
 }
 return result
}
module.exports={conflicts,queue,validate,merge,read}
