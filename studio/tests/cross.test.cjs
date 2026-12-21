const test=require('node:test'),assert=require('node:assert/strict')
const {merge,validate,queue,conflicts}=require('../cross.cjs')
const list=queue(require('../pool/index.cjs').loadPool())
const run={from:'2026-01-01T09:00:00Z',to:'2026-01-02T09:00:00Z'}
const {key,url}=list.find(a=>a.platform==='ig')
const p={url:'https://www.instagram.com/reel/Abc_3/?s=1',time:run.to,timeBasis:'平台时间'}
const row={key,url,at:run.to,boundary:{time:run.from,url:'https://www.instagram.com/p/ABC/'},status:'checked',reason:'仅测试',posts:[p]}
test('关联入口唯一，未核者不入队，历史冲突分列',()=>{
 assert.equal(list.length,new Set(list.map(x=>x.key)).size)
 assert.ok(list.every(x=>x.status==='verified'&&x.evidence.length))
 assert.ok(list.length>0 && typeof conflicts()==='object')
})
test('左开右闭，拒绝跨平台错误引用、无边界、回报重复和置顶',()=>{
 assert.equal(validate(list,[row],run)[0].posts[0].url,p.url.split('/?')[0])
 for(const patch of [{key:'unknown'}, {boundary:null}, {posts:[{...p,time:run.from}]},{posts:[{...p,pinned:true}]},{posts:[{...p,url:'https://www.tiktok.com/@test/video/123'}]}])
   assert.throws(()=>validate(list,[{...row,...patch}],run))
 assert.throws(()=>validate(list,[row,row],run))
})
test('同作只计一次，异作保留，未比对暂挂，身份冲突单列',()=>{
 const a={url:'https://www.tiktok.com/@a/video/123',inWindow:true}
 const b=validate(list,[row],run)[0].posts[0]
 assert.ok(merge([a],[b])[1].needsComparison)
 assert.ok(merge([a],[{...b,comparison:'帧序、场景相同',sameAs:a.url}])[1].crossDuplicate)
 assert.ok(merge([a],[{...b,comparison:'待核',sameAs:'missing'}])[1].needsComparison)
 assert.ok(!merge([a],[{...b,comparison:'同声另拍'}])[1].crossDuplicate)
 assert.ok(merge([a],[b],true)[0].identityHold)
})