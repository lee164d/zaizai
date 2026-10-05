'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateDeep, applyDeepObservations } = require('./deep-adapter.cjs');
const P = require('./build-snapshot.cjs');
const C = require('./paths.cjs').Core;
const clone = v => JSON.parse(JSON.stringify(v));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function fixture() {
  const data = { meta:{limitations:[]}, accounts:[{uid:'xiaohongshu:fixture', name:'SYNTHETIC', platform:'xiaohongshu', publicId:'fixture', verificationStatus:'original_checked', panelMembership:[{slotId:'XHS-99',frozenAt:'2026-01-01T00:00:00Z'}]}], evidence:[], sources:[], log:[], methods:[], events:[] };
  const obs = {id:'synthetic-t',slotId:'XHS-99',platform:'xiaohongshu',pairRole:'T',observedAt:'2026-01-02T00:00:00Z',sourceUrl:'https://example.com/note?xsec_token=PUBLIC&xsec_source=pc_user',noteId:'note',title:'SYNTHETIC',description:'#活动 #品牌',publishedAtRaw:'昨天 18:23 湖南',media:[{type:'video',durationSeconds:25.74,currentTimeAtRead:25.74}],metrics:{likesRaw:'8.9万',collectsRaw:'赞',commentsRaw:'回复'},scope:{content:'SYNTHETIC partial frames',comments:'默认非作者顶层窗口，未展开回复',audienceIdentity:'未核验',latestOrderAvailable:false},contentObservation:'SYNTHETIC sampled frames only',interpretation:'SYNTHETIC alternative explanation',uniqueVisibleCommentAuthors:1,comments:[{sourceOrdinal:2,localAuthorAlias:'R01',text:'SYNTHETIC quote',dateRaw:'3天前',likesRaw:'赞',repliesRaw:'回复',hasImage:false},{sourceOrdinal:4,localAuthorAlias:'R01',text:'',dateRaw:'昨天',likesRaw:'1.2万',repliesRaw:'回复',hasImage:true}]};
  return {data,input:{schemaVersion:1,observations:[obs]}};
}
test('complete raw input remains byte-content equivalent and source parameters are retained',()=>{
  const {data,input}=fixture(),before=clone(input);applyDeepObservations(data,input);
  assert.deepEqual(data.deepSource,before);assert.deepEqual(input,before);
  assert.equal(data.evidence[0].url,input.observations[0].sourceUrl);
  assert.deepEqual(data.evidence[0].rawDeepObservation,input.observations[0]);
});
test('slot plus platform maps to frozen account without guessed public ID',()=>{
  const {data,input}=fixture();applyDeepObservations(data,input);assert.ok(data.evidence.every(e=>e.accountId==='xiaohongshu:fixture'));
  assert.equal(data.accounts[0].verificationStatus,'original_checked');assert.equal(data.events.length,0);
});
test('mismatched platform, missing slot and ambiguous slot fail closed',()=>{
  for(const change of [f=>f.input.observations[0].platform='douyin',f=>f.input.observations[0].slotId='unknown',f=>f.data.accounts.push(clone(f.data.accounts[0]))]) {const f=fixture();change(f);assert.throws(()=>validateDeep(f.input,f.data),/exactly one/);}
});
test('pre-freeze and duplicate observation IDs are rejected',()=>{
  const f=fixture();f.input.observations[0].observedAt='2025-01-01T00:00:00Z';assert.throws(()=>validateDeep(f.input,f.data),/predates/);
  const g=fixture();g.input.observations.push(clone(g.input.observations[0]));assert.throws(()=>validateDeep(g.input,g.data),/duplicate id/);
});
test('all post and comment records remain limited even when video position is at end',()=>{
  const {data,input}=fixture();applyDeepObservations(data,input);
  for(const e of data.evidence) assert.equal(C.evidenceAssessment(e,data).quality,'scope_limited');
  assert.equal(data.evidence[0].rawDeepObservation.media[0].currentTimeAtRead,25.74);
  assert.equal(data.evidence[0].status,'reading_insufficient');
  data.evidence.forEach(e=>delete e.scopeLimited);assert.ok(data.evidence.every(e=>C.evidenceAssessment(e,data).quality==='scope_limited'));
});
test('original ordinal gaps, raw display strings, empty text and local aliases survive',()=>{
  const {data,input}=fixture();applyDeepObservations(data,input);const comments=data.evidence.slice(1);
  assert.deepEqual(comments.map(e=>e.sourceRowOrdinal),[2,4]);assert.equal(comments[0].observation.likesRaw,'赞');
  assert.equal(comments[0].observation.repliesRaw,'回复');assert.equal(comments[1].verbatimQuote,'');assert.equal(comments[1].rawComment.hasImage,true);
  assert.deepEqual(comments.map(e=>e.localAuthorAlias),['R01','R01']);
});
test('repeated alias is only within-post identity and same alias across notes is separate',()=>{
  const {data,input}=fixture(),other=clone(input.observations[0]);other.id='synthetic-c';other.noteId='other-note';other.pairRole='C';input.observations.push(other);applyDeepObservations(data,input);
  const comments=data.evidence.filter(e=>e.type==='comment_sample');assert.equal(comments.length,4);
  assert.equal(new Set(comments.map(e=>JSON.stringify(e.localAliasScope))).size,2);
  assert.equal(Object.hasOwn(data.meta,'uniqueUsers'),false);
});
test('unknown author exclusions stay absent while explicit zero stays zero',()=>{
  const {data,input}=fixture();applyDeepObservations(data,input);assert.equal(Object.hasOwn(data.deepSource.observations[0],'excludedAuthorComments'),false);
  const f=fixture();f.input.observations[0].excludedAuthorComments=0;applyDeepObservations(f.data,f.input);assert.equal(f.data.deepSource.observations[0].excludedAuthorComments,0);
});
test('malformed comment counts, ordinals and negative exclusions are rejected',()=>{
  for(const change of [o=>o.uniqueVisibleCommentAuthors=2,o=>o.comments[1].sourceOrdinal=2,o=>o.excludedAuthorComments=-1,o=>o.comments[0].text=null]){const f=fixture();change(f.input.observations[0]);assert.throws(()=>validateDeep(f.input,f.data));}
});
test('unsafe source protocols and malformed media are rejected',()=>{
  for(const change of [o=>o.sourceUrl='javascript:alert(1)',o=>o.sourceUrl='https://user:secret@example.com',o=>o.media[0].durationSeconds=-1]){const f=fixture();change(f.input.observations[0]);assert.throws(()=>validateDeep(f.input,f.data));}
});
test('raw relative date and duration preserve unresolved discrepancies',()=>{
  const {data,input}=fixture();input.observations[0].contentObservation='SYNTHETIC duration 25.6 in human note';applyDeepObservations(data,input);
  assert.equal(data.evidence[0].publishedAt,null);assert.equal(data.evidence[0].publishedAtRaw,'昨天 18:23 湖南');
  assert.equal(data.evidence[0].rawDeepObservation.media[0].durationSeconds,25.74);assert.match(data.evidence[0].observation,/25.6/);
});
test('comparison projects tags without classifying paid partnership or emotion',()=>{
  const {data,input}=fixture();applyDeepObservations(data,input);const g=C.deepComparisons(data)[0];
  assert.deepEqual(g.T[0].tags,['#活动','#品牌']);assert.equal(g.C.length,0);assert.equal(g.T[0].quality,'scope_limited');
  assert.equal(Object.hasOwn(g,'emotion'),false);assert.equal(Object.hasOwn(g.T[0],'paidPartnership'),false);
});
test('comparison groups by account and retains repeated-role records rather than choosing high likes',()=>{
  const {data,input}=fixture(),o=clone(input.observations[0]);o.id='synthetic-t2';o.metrics.likesRaw='100万';input.observations.push(o);applyDeepObservations(data,input);
  const g=C.deepComparisons(data);assert.equal(g.length,1);assert.equal(g[0].T.length,2);assert.equal(C.deepComparisons(data,'missing').length,0);
});
test('malformed imported deep records do not join cross-platform comparisons',()=>{
  const {data,input}=fixture();applyDeepObservations(data,input);data.evidence[0].rawDeepObservation.platform='douyin';assert.equal(C.deepComparisons(data).length,0);
});
test('real inputs round-trip and records are counted without inventing users or events',()=>{
  const {data,report}=P.buildSnapshot({candidatePath:null});const raw=JSON.parse(fs.readFileSync(path.join(require('./paths.cjs').research,'deep-observations.json'),'utf8').replace(/^\uFEFF/,''));
  assert.deepEqual(data.deepSources.find(s=>s.file==='deep-observations.json').raw,raw);assert.equal(data.events.length,0);
  for(const s of report.platforms){const observations=data.deepSource.observations.filter(o=>o.platform===s.platform);assert.equal(s.deepPostObservationRecords,observations.length);assert.equal(s.deepCommentRecords,observations.reduce((n,o)=>n+o.comments.length,0));assert.equal(s.deepAuthorExclusionsUnknownObservations,observations.filter(o=>o.excludedAuthorComments==null).length);}
  assert.equal(data.evidence.filter(e=>['post_sample','comment_sample'].includes(e.type)).every(e=>C.evidenceAssessment(e,data).quality==='scope_limited'),true);
  assert.deepEqual(report.validationWarnings,[]);
});
test('optional deep input can be disabled without removing native light readings',()=>{
  const {data,report}=P.buildSnapshot({deepInput:null});assert.equal(data.meta.deepObservations.status,'absent');assert.equal(Object.hasOwn(data,'deepSource'),false);assert.ok(report.platforms.some(s=>s.nativeObservationAttempts>0));
});
test('UI has safe text-based T/C, comments and original-source routes',()=>{
  const js=fs.readFileSync(path.join(require('./paths.cjs').site,'app.js'),'utf8');assert.match(js,/C\.deepComparisons\(data, accountUid\)/);assert.match(js,/commentDetails\.append/);assert.match(js,/读取时播放位置（非观看时长）/);assert.match(js,/raw\.excludedAuthorComments \?\? '未记录/);assert.doesNotMatch(js,/\.innerHTML\s*=/);
  new (require('node:vm').Script)(js);
});
console.log(passed+' deep adapter checks passed');
