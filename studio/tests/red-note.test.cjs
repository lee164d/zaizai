const test=require('node:test'),a=require('node:assert/strict'),note=require('../red-note.cjs')
const base='https://www.xiaohongshu.com',home=base+'/user/profile/'+'a'.repeat(24),id='b'.repeat(24),url=base+'/explore/'+id,openUrl=home+'/'+id+'?xsec_token=example&xsec_source=pc_user'
test('保留卡片，编号去重',()=>{a.deepEqual(note({url:openUrl},home),{url,openUrl,sourceHome:home});a.equal(note({url,openUrl},home).url,url)})
test('缺失完整链接时只回主页',()=>{a.equal(note({url},home).openUrl,null);a.equal(note({url},home).sourceHome,home)})
test('拒绝串帖、错人和外部跳转',()=>{for(const u of [openUrl.replace(id,'c'.repeat(24)),openUrl.replace(home,home.slice(0,-1)+'c'),openUrl.replace(base,'https://example.org')])a.throws(()=>note({url,openUrl:u},home))})
test('其他平台保持原样',()=>a.deepEqual(note({url:'https://example.org'},'https://example.org'),{}))

test('制作台仅输出匹配的完整卡片，否则退回作者主页',async()=>{
 const {resolve}=await import('../public/red-links.js')
 a.equal(resolve(url,home,openUrl).href,openUrl)
 for(const v of [null,url,openUrl.replace(id,'d'.repeat(24)),openUrl.replace(home,home.slice(0,-1)+'e'),openUrl.replace(base,'https://example.org')]){
  a.deepEqual(resolve(url,home,v),{href:home,account:home,id,direct:false})
 }
 a.equal(resolve(url).href,undefined)
 a.equal(resolve('https://www.instagram.com/p/example'),null)
})

test('仅从同一旧回报推导卡片字段，保留原始评审键，不覆盖已保存来源',()=>{
 const raw={url:home,posts:[{url:openUrl,display:'10'}]}
 const view=note.withCardLinks(raw,true)
 a.equal(view.posts[0].url,openUrl)
 a.equal(view.posts[0].sourceHome,home)
 a.equal(note.withCardLinks(raw).posts[0].url,url)
 a.equal(note.withCardLinks(view),view)
 a.deepEqual(raw,{url:home,posts:[{url:openUrl,display:'10'}]})
 const wrong={...raw,url:home.slice(0,-1)+'e'}
 a.equal(note.withCardLinks(wrong),wrong)
})
