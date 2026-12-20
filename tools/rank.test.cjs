const test=require('node:test'),assert=require('node:assert/strict'),rank=require('./rank.cjs')
const sample=(id,grade,more={})=>({url:'https://example.org/'+id,review:{
  grade,reason:'动作',gap:'待拍',baseline:'对照',structure:'挥手',gain:'接拍',frame:'1s',
  marks:[5,4,3,4,5],marketEvidence:'对照',feedback:'评论',action:'抬爪',femaleOriginal:true,
  verifiedLikes:1001,remake:'https://example.org/other',specialty:'镜头',strength:4,
  signal:'新作',independent:2,...more}})
test('无证、非独立、缺分不晋级，赞数不设门槛',()=>{
  let r=rank([{sound:'同名'},sample(1,'S',{remake:'https://example.org/1'}),sample(2,'A',{verifiedLikes:1000}),sample(3,'A',{marks:[5,5,null,5,5]})])
  assert.equal(r.待核,3);assert.equal(r.综合.length,1);for(const verifiedLikes of [0,8,null,undefined])assert.equal(rank([sample(1,"S",{verifiedLikes})]).综合.length,1);assert.equal(r.建议测试,null)
})
test('专项、趋势独立交付，限额且同作不重复',()=>{
  let r=rank([...Array.from({length:8},(_,i)=>sample(i,'B',{marks:undefined})),...Array.from({length:6},(_,i)=>sample(i+4,'C')),sample(0,'A')])
  assert.equal(r.综合[0].score,83);assert.equal(r.专项.length,5);assert.equal(r.趋势.length,3)
  assert.equal(new Set([...r.综合,...r.专项,...r.趋势].map(x=>x.url)).size,9);assert.equal(r.建议测试,null)
})
const url=i=>'https://example.org/'+i
const kernel=priority=>({line:'轻轻一翻，冬天就变得浪漫了',reason:'四问与取舍',checks:[true,true,true,true],priority})
const posts=[sample(1,'S',{marks:[5,5,5,5,5],action:undefined}),sample(2,'S'),sample(3,'S',{marks:[3,3,3,3,3]})]
test('市场第一不自动试做，未评完不发布设计次序',()=>{
  const r=rank(posts,{[url(1)]:kernel(1)})
  assert.deepEqual(r.内核待评,[url(2),url(3)])
  assert.equal(r.优先设计,null);assert.equal(r.建议测试,null)
})
test('市场第三可优先设计，可多条晋级或全缓',()=>{
  const r=rank(posts,{[url(1)]:kernel(2),[url(2)]:kernel(0),[url(3)]:kernel(1)})
  assert.deepEqual(r.综合.map(x=>x.url),[1,2,3].map(url))
  assert.deepEqual(r.表现候选.map(x=>x.url),[url(3),url(1)])
  assert.equal(r.优先设计,url(3));assert.equal(r.建议测试,null)
  const hold=rank(posts.slice(0,1),{[url(1)]:kernel(0)})
  assert.deepEqual(hold.内核待评,[]);assert.equal(hold.优先设计,null)
})
test('A、缺证、反证和重复顺序不得直接晋级',()=>{
  for(const value of [null,false,'true']){
    const k={...kernel(1),checks:[true,true,value,true]}
    assert.deepEqual(rank([posts[0]],{[url(1)]:k}).内核待评,[url(1)])
  }
  assert.equal(rank([sample(1,'A')],{[url(1)]:kernel(1)}).优先设计,null)
  assert.equal(rank(posts.slice(0,2),{[url(1)]:kernel(1),[url(2)]:kernel(1)}).优先设计,null)
})
