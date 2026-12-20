const test=require('node:test'),assert=require('node:assert/strict')
const {market,priorWindows}=require('../market.cjs')
const row=(author,url,sound='A')=>({author,url,sound,eligible:true,review:{topics:'串烧;串烧'}})
test('Retain low or unknown counts and different sounds, merge URL variants',()=>{
 const rows=[row('a','1'),row('a','1?x'),row('b','2','B'),{...row('c','3'),eligible:false}]
 const result=market(rows)
 assert.equal(result.length,1)
 assert.equal(result[0].authors,2)
 assert.equal(result[0].works.length,2)
 assert.equal(result[0].added,null)
 assert.deepEqual(market(rows.map(p=>({...p,likes:0,ratio:0}))),result)
})
test('Repeated posts by one artist do not create cross-author adoption',()=>{
 const rows=[row('a','1'),row('a','2'),row('a','3')]
 assert.equal(market(rows).length,1)
 const g=market([...rows,row('b','4')],[{age:5,rows:[row('a','0')]}])
 assert.equal(g[1].sound,true)
 assert.equal(g[0].added,1)
 assert.deepEqual(g[0].periods.map(p=>p.authors),[null,1,1])
})
test('Retries, overlapping and incomplete days do not inflate coverage',()=>{
 const day=n=>({kind:'live',id:n,date:String(n),start:'2026-12-1'+n+'T00:00Z',stop:'2026-12-1'+(n+1)+'T00:00Z'})
 const db={runs:()=>[day(1),day(1),day(2),day(3)],snapshot:n=>[{kind:'account',data:{id:'x',status:'checked',boundary:n===1,posts:[]}}]}
 assert.deepEqual(priorWindows(db,day(3),new Set(['x'])).map(x=>x.age),[2])
})
