'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../core.js');
let passed=0;
const test=(name,run)=>{run();passed++;console.log('PASS '+name);};
function fixture() {
 const parent={id:'parent',accountId:'a',platform:'xiaohongshu',type:'profile_cards',scopeLimited:true,
  observedAt:'2026-01-02T00:00:00Z',scope:'SYNTHETIC cards only',url:'https://example.com/profile',
  text:'SYNTHETIC',rawObservation:{id:'obs',slotId:'slot',identity:{publicIdMatched:true,qualificationStatus:'uncertain'},
   coverage:{nonPinnedPosts:2,commentsRead:0,publishedDatesRead:1},posts:[
    {sourceRowOrdinal:2,title:'SYNTHETIC TWO',likesRaw:'1.2万',pinned:false,url:'https://example.com/n2?xsec_token=PUBLIC&xsec_source=pc_user'},
    {sourceRowOrdinal:1,title:'SYNTHETIC ONE',likesRaw:'0',pinned:true,publishedAtRaw:'昨天',dateSourceUrl:'https://example.com/search/n1?xsec_token=PUBLIC',dateScope:'search_card',url:'https://example.com/n1'}]}};
 return {accounts:[{uid:'a',platform:'xiaohongshu'},{uid:'b',platform:'douyin'}],sources:[],evidence:[parent,
  ...parent.rawObservation.posts.map(p=>({id:'card-'+p.sourceRowOrdinal,parentEvidenceId:'parent',accountId:'a',platform:'xiaohongshu',
   type:'post_card',scopeLimited:true,sourceRowOrdinal:p.sourceRowOrdinal,rawPost:p,title:p.title,url:p.url,observedAt:parent.observedAt,
   text:p.title,scope:'SYNTHETIC visible card',publishedAt:null}))]};
}
test('cards retain original ordinal, raw likes, source parameters and publication-date missingness',()=>{
 const d=fixture(),before=JSON.stringify(d),r=C.nativeReadingsForAccount(d,'a')[0];
 assert.deepEqual(r.cards.map(c=>c.sourceRowOrdinal),[1,2]);assert.equal(r.cards[0].likesRaw,'0');
 assert.equal(r.cards[1].likesRaw,'1.2万');assert.equal(r.cards[0].publishedAtRaw,'昨天');
 assert.equal(r.cards[1].publishedAtRaw,null);assert.equal(r.cards[1].publishedAt,null);
 assert.equal(r.cards[0].dateSourceUrl,'https://example.com/search/n1?xsec_token=PUBLIC');assert.equal(r.cards[0].dateScope,'search_card');
 assert.match(r.cards[1].url,/xsec_token=PUBLIC&xsec_source=pc_user/);assert.equal(JSON.stringify(d),before);
});
test('unknown account and other platform cannot inherit source cards',()=>{
 const d=fixture();assert.deepEqual(C.nativeReadingsForAccount(d,'missing'),[]);assert.deepEqual(C.nativeReadingsForAccount(d,'b'),[]);
 d.evidence[0].platform='douyin';assert.deepEqual(C.nativeReadingsForAccount(d,'a'),[]);
});
test('visible card count is data-driven and never padded or capped to six',()=>{
 const d=fixture();d.evidence[0].rawObservation.posts=Array.from({length:9},(_,i)=>({sourceRowOrdinal:i+1,title:'SYNTHETIC '+i}));
 assert.equal(C.nativeReadingsForAccount(d,'a')[0].cards.length,9);
});
test('local scope remains limited even when all navigation fields are present',()=>{
 const r=C.nativeReadingsForAccount(fixture(),'a')[0];assert.equal(r.quality,'scope_limited');
 assert.ok(r.cards.every(c=>c.quality==='scope_limited'));assert.equal(r.coverage.commentsRead,0);
});
test('retry history sorts newest first and keeps the earlier read',()=>{
 const d=fixture(),p=JSON.parse(JSON.stringify(d.evidence[0]));p.id='new';p.observedAt='2026-01-03T00:00:00Z';d.evidence.push(p);
 const r=C.nativeReadingsForAccount(d,'a');assert.equal(r.length,2);assert.equal(r[0].id,'new');assert.equal(r[1].id,'parent');
});
test('failure creates a readable attempt with no invented cards',()=>{
 const d=fixture();d.evidence=[{...d.evidence[0],type:'access_attempt',rawObservation:{failure:{reason:'SYNTHETIC blocked'},posts:[]}}];
 const r=C.nativeReadingsForAccount(d,'a')[0];assert.equal(r.cards.length,0);assert.equal(r.failure.reason,'SYNTHETIC blocked');
});
test('malformed optional imported card objects are flagged without crashing drawer projection',()=>{
 const d=fixture();d.evidence[0].rawObservation.posts.push(null,'bad');const r=C.nativeReadingsForAccount(d,'a')[0];
 assert.equal(r.invalidCardCount,2);assert.equal(r.cards.length,2);
});
test('drawer is wired to native read projection and labels actual scope',()=>{
 const app=fs.readFileSync(path.resolve(__dirname,'../app.js'),'utf8');
 assert.match(app,/content\.append\(accountNativeReadings\(a\),[^;]*qualification, accountProvenance\(a\)\)/);
 assert.ok(app.includes('C.nativeReadingsForAccount(data, a.uid)'));
 for(const phrase of ['原始点赞','发布日期','未读取 / 缺失','打开原帖','操作性入组','非实名或受众确认']) assert.ok(app.includes(phrase));
});
console.log(passed+' native drawer projection checks passed; no browser or data writes.');
