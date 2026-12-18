const test=require('node:test'),assert=require('node:assert/strict'),rank=require('./rank.cjs')
const sample=(id,grade,more={})=>({url:'https://example.org/'+id,review:{
  grade,reason:'动作',gap:'待拍',baseline:'对照',structure:'挥手',gain:'接拍',frame:'1s',
  marks:[5,4,3,4,5],marketEvidence:'对照',feedback:'评论',action:'抬爪',femaleOriginal:true,
  verifiedLikes:1001,remake:'https://example.org/other',specialty:'镜头',strength:4,
  signal:'新作',independent:2,...more}})
test('无证、非独立、临界赞、缺分不晋级',()=>{
  let r=rank([{sound:'同名'},sample(1,'S',{remake:'https://example.org/1'}),sample(2,'A',{verifiedLikes:1000}),sample(3,'A',{marks:[5,5,null,5,5]})])
  assert.equal(r.待核,4);assert.equal(r.建议测试,null)
})
test('专项、趋势独立交付，限额且同作不重复',()=>{
  let r=rank([...Array.from({length:8},(_,i)=>sample(i,'B',{marks:undefined})),...Array.from({length:6},(_,i)=>sample(i+4,'C')),sample(0,'A')])
  assert.equal(r.综合[0].score,83);assert.equal(r.专项.length,5);assert.equal(r.趋势.length,3)
  assert.equal(new Set([...r.综合,...r.专项,...r.趋势].map(x=>x.url)).size,9);assert.equal(r.建议测试,null)
})
test('只推荐最强 S',()=>{
  const r=rank([sample(1,'S'),sample(2,'S',{marks:[5,5,5,5,5]})])
  assert.equal(r.建议测试,'https://example.org/2')
})
