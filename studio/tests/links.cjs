'use strict'
// Checks that every local source rendered in the V1 interface resolves in the same application.
// It checks external URL attribution without requesting any social-media URL.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {session}=require('./screen.cjs')
const dest=path.resolve(__dirname,'../../outputs/studio-v1-qa/links.json')
const proof={accounts:0,posts:0,images:0,notes:0,local:0,localFailed:[],external:0,at:new Date().toISOString()}
session(async({page,url})=>{
 const setup=await (await fetch(url+'/api/setup')).json()
 const run=(await (await fetch(url+'/api/data')).json()).run
 const dom=await page.evaluate(async()=>{
   const {state}=await import('./base.js')
   const details=await import('./details.js')
   const anchors=new Set(),creators=[],posts=[]
   const host=document.createElement('section')
   const collect=html=>{
     host.innerHTML=html
     const links=[...host.querySelectorAll('a')].map(a=>a.href)
     for(const u of links)anchors.add(u)
     return links
   }
   for(const creator of state.setup.pool.accounts){
      const links=collect(details.acct(creator.id).body)
      if(!links.includes(new URL(creator.url).href))throw Error('profile mismatch '+creator.id)
      creators.push(creator.id)
   }
   for(const post of state.posts){
      if(!post.eligible)continue
      const links=collect(details.work(post.url).body)
      if(!links.includes(new URL(post.url).href))throw Error('post mismatch '+post.url)
      posts.push(post.url)
   }
   collect(details.help().body)
   collect(details.pool().body)
   for(const x of state.images)collect(details.frame(x.id).body)
   return {creators,posts,links:[...anchors]}
 })
 proof.accounts=new Set(dom.creators).size;proof.posts=new Set(dom.posts).size
 assert.equal(proof.accounts,180);assert.equal(proof.posts,126)
 for(const item of setup.images){
   const img=await fetch(url+'/api/frame?file='+item.id)
   assert.equal(img.status,200)
   assert.equal(require('node:crypto').createHash('sha256').update(new Uint8Array(await img.arrayBuffer())).digest('hex'),item.id)
   assert.ok(dom.posts.includes(item.url));proof.images++
 }
 for(const entry of run.timeline){
   const res=await fetch(url+'/api/event?id='+run.id+'&seq='+entry.seq)
   assert.equal(res.status,200);const obj=await res.json()
   assert.equal(obj.digest,entry.digest);proof.notes++
 }
 for(const link of dom.links){
   if(!link.startsWith(url+'/')){assert.match(link,/^https?:\/\//);proof.external++;continue}
   const res=await fetch(link,{method:'HEAD'})
   if(res.status!==200)proof.localFailed.push([link,res.status]);proof.local++
 }
 proof.ended=new Date().toISOString()
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(proof,null,2))
 console.log(proof);assert.deepEqual(proof.localFailed,[])
}).catch(e=>{console.error(e);process.exitCode=1})

