'use strict';
// Deliberately synthetic records only. No actual observations or generated data files are written.
const assert = require('node:assert/strict');
const { applyNativeObservations } = require('./native-adapter.cjs');
const C = require('./paths.cjs').Core;
const clone = v => JSON.parse(JSON.stringify(v));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function base() {
  return {
    meta:{title:'SYNTHETIC ONLY',panelSummary:[{platform:'xiaohongshu',panelId:'synthetic-panel',frozenSlots:24}]},
    accounts:[1,2].map(i=>({uid:'xiaohongshu:synthetic-'+i,platform:'xiaohongshu',publicId:'synthetic-'+i,name:'SYNTHETIC '+i,
      followers:66000,followersRaw:'6.60w',observedAt:'2026-01-01T00:00:00Z',notes7:2,metricsRaw:{notesLast7Days:'2'},
      verificationStatus:'provider_only',originalUrl:null,checks:{providerGender:'平台标注女',audienceRelevance:'未知'},
      panelMembership:[{panelId:'synthetic-panel',slotId:'SYNTHETIC-0'+i,frozenAt:'2026-01-01T00:00:00Z'}]})),
    evidence:[],events:[],coverage:[],methods:[],sources:[],log:[]
  };
}
function obs(n=1) {
  return {
    id:'synthetic-native-'+n,slotId:'SYNTHETIC-0'+n,platform:'xiaohongshu',publicId:'synthetic-'+n,
    observedAt:'2026-01-02T00:00:00Z',sourceUrl:'https://www.xiaohongshu.com/user/profile/SYNTHETIC-'+n+'?xsec_token=PUBLIC_SYNTHETIC&xsec_source=pc_user',
    identity:{name:'SYNTHETIC '+n,publicIdMatched:true,followersRaw:'6.6万',qualificationStatus:'uncertain',reason:'SYNTHETIC 女性提供者身份不明'},
    coverage:{kind:'profile_cards',nonPinnedPosts:6,publishedDatesRead:0,commentsRead:0},
    posts:Array.from({length:6},(_,i)=>({sourceRowOrdinal:i+1,noteId:'synthetic-note-'+i,title:'SYNTHETIC CARD '+i,
      url:'https://www.xiaohongshu.com/explore/SYNTHETIC-'+i+'?xsec_token=PUBLIC_SYNTHETIC&xsec_source=pc_user',likesRaw:'1.2万',pinned:false})),
    interpretation:'SYNTHETIC 研究者解释，不是平台原话',source:{extra:'unmodified extra source field'}
  };
}
const input = (...observations) => ({schemaVersion:1,observations});

test('agreed schema preserves original observation and extra fields exactly',()=>{
  const d=base(), original=input(obs()), before=JSON.stringify(original);
  applyNativeObservations(d,original);
  assert.deepEqual(d.nativeSource,original); assert.equal(JSON.stringify(original),before);
  assert.deepEqual(d.evidence[0].rawObservation,original.observations[0]);
  assert.equal(d.evidence[0].interpretation,original.observations[0].interpretation);
});
test('matched identity is separate from uncertain female-provider qualification',()=>{
  const d=base();applyNativeObservations(d,input(obs()));const a=d.accounts[0];
  assert.equal(a.checks.identity.publicIdMatched,true);
  assert.equal(a.checks.creatorQualification.status,'uncertain');
  assert.equal(a.verificationStatus,'original_checked');
  assert.equal(a.checks.audienceRelevance,'未知');
  assert.equal(d.meta.panelSummary[0].qualified,0);
  assert.equal(d.meta.panelSummary[0].unresolved,1);
});
test('native follower display does not overwrite supplier metric source or timestamp',()=>{
  const d=base();applyNativeObservations(d,input(obs()));const a=d.accounts[0];
  assert.equal(a.nativeFollowersRaw,'6.6万');assert.equal(a.followersRaw,'6.60w');
  assert.equal(a.observedAt,'2026-01-01T00:00:00Z');assert.equal(a.notes7,2);
});
test('six visible cards yield no complete-viewing, comment, date or trend claim',()=>{
  const d=base();applyNativeObservations(d,input(obs()));
  assert.equal(d.evidence.length,7);assert.equal(d.evidence.filter(e=>e.type==='post_card').length,6);
  assert.ok(d.evidence.every(e=>e.scopeLimited && e.publishedAt===null));
  assert.ok(d.evidence.filter(e=>e.type==='post_card').every(e=>e.publishedAtRaw===null));
  assert.equal(d.events.length,0);assert.equal(d.accounts[0].checks.nativeReading.coverage.commentsRead,0);
  const s=C.platformStats(d)[0];assert.equal(s.traceableEvidence,0);assert.equal(s.scopeLimitedEvidence,7);
  assert.deepEqual(C.validateData(d).warnings,[]);
});
test('raw public content parameters remain complete in profile and post sources',()=>{
  const d=base();applyNativeObservations(d,input(obs()));
  assert.match(d.accounts[0].originalUrl,/xsec_token=PUBLIC_SYNTHETIC&xsec_source=pc_user/);
  assert.match(d.evidence[1].url,/xsec_token=PUBLIC_SYNTHETIC&xsec_source=pc_user/);
});
test('raw date/detail presence is preserved but never auto-upgrades a card to full viewing',()=>{
  const d=base(),o=obs();o.posts[0].publishedAtRaw='昨天';o.posts[0].detail={text:'SYNTHETIC 部分展开'};o.coverage.publishedDatesRead=1;
  applyNativeObservations(d,input(o));const card=d.evidence.find(e=>e.type==='post_card');
  assert.equal(card.publishedAt,null);assert.equal(card.publishedAtRaw,'昨天');
  assert.deepEqual(card.rawPost.detail,o.posts[0].detail);assert.equal(C.evidenceAssessment(card,d).quality,'scope_limited');
});
test('failed access keeps fixed slot and is not a qualified or read-card account',()=>{
  const d=base(),o=obs();o.identity=null;o.posts=[];delete o.coverage;o.failure={reason:'SYNTHETIC access unavailable'};
  applyNativeObservations(d,input(o));const p=d.meta.panelSummary[0];
  assert.equal(p.frozenSlots,24);assert.equal(p.attempted,1);assert.equal(p.inaccessible,1);
  assert.equal(p.qualified,0);assert.equal(p.readingInsufficient,0);assert.equal(p.unattempted,23);
  assert.equal(d.accounts[0].originalUrl,null);assert.equal(d.accounts[0].verificationStatus,'inaccessible');
  assert.equal(d.evidence.length,1);assert.equal(d.evidence[0].type,'access_attempt');
});
test('explicit qualification passes only creator scope, while limited reading remains separate',()=>{
  const d=base(),o=obs();o.identity.qualificationStatus='qualified';
  applyNativeObservations(d,input(o));const p=d.meta.panelSummary[0];
  assert.equal(p.qualified,1);assert.equal(p.readingInsufficient,1);assert.equal(p.unresolved,0);
  assert.equal(d.accounts[0].verificationStatus,'creator_qualified');assert.equal(d.accounts[0].checks.audienceRelevance,'未知');
});
test('explicit excluded qualification retains fixed denominator and records exclusion',()=>{
  const d=base(),o=obs();o.identity.qualificationStatus='excluded';applyNativeObservations(d,input(o));
  const p=d.meta.panelSummary[0];assert.equal(p.excluded,1);assert.equal(p.frozenSlots,24);assert.equal(p.attempted,1);
  assert.equal(d.accounts[0].verificationStatus,'creator_excluded');
});
test('identity mismatch cannot attach profile URL or pass qualification',()=>{
  const d=base(),o=obs();o.identity.publicIdMatched=false;o.identity.qualificationStatus='qualified';applyNativeObservations(d,input(o));
  assert.equal(d.accounts[0].originalUrl,null);assert.equal(d.accounts[0].checks.creatorQualification.status,'uncertain');
  assert.equal(d.meta.panelSummary[0].qualified,0);assert.equal(d.meta.panelSummary[0].unresolved,1);
});
test('repeat observations preserve history but count one slot, chronologically latest wins',()=>{
  const d=base(),early=obs(),late=obs();late.id+='-retry';late.observedAt='2026-01-03T00:00:00Z';late.identity.qualificationStatus='qualified';
  applyNativeObservations(d,input(late,early));
  assert.equal(d.meta.panelSummary[0].attempted,1);assert.equal(d.meta.panelSummary[0].qualified,1);
  assert.equal(d.accounts[0].nativeObservationRefs.length,2);assert.equal(d.evidence.length,14);
  assert.equal(d.accounts[0].panelMembership[0].lastObservationId,late.id);
});
test('later access failure does not erase earlier source record but updates access outcome',()=>{
  const d=base(),early=obs(),late=obs();late.id+='-fail';late.observedAt='2026-01-03T00:00:00Z';late.identity=null;late.posts=[];delete late.coverage;late.failure={reason:'SYNTHETIC blocked'};
  applyNativeObservations(d,input(early,late));
  assert.equal(d.accounts[0].originalUrl,early.sourceUrl);assert.equal(d.accounts[0].nativeObservationRefs.length,2);
  assert.equal(d.meta.panelSummary[0].inaccessible,1);assert.equal(d.meta.panelSummary[0].attempted,1);
});
test('duplicate observation IDs, mismatched slots and pre-freeze reads fail before mutation',()=>{
  for(const edit of [o=>({...o,slotId:'SYNTHETIC-02'}),o=>({...o,observedAt:'2025-01-01T00:00:00Z'})]) {
    const d=base(),before=JSON.stringify(d);assert.throws(()=>applyNativeObservations(d,input(edit(obs()))));assert.equal(JSON.stringify(d),before);
  }
  assert.throws(()=>applyNativeObservations(base(),input(obs(),obs())),/duplicate id/);
});
test('non-pinned count requires explicit false and cannot count unknown or pinned as recent posts',()=>{
  const o=obs();delete o.posts[0].pinned;
  assert.throws(()=>applyNativeObservations(base(),input(o)),/nonPinnedPosts differs/);
  o.coverage.nonPinnedPosts=5;const d=base();applyNativeObservations(d,input(o));
  assert.match(d.evidence[1].text,/置顶状态：未知/);
});
test('unsafe URLs and failure-with-read-cards are rejected',()=>{
  const o=obs();o.posts[0].url='javascript:alert(1)';assert.throws(()=>applyNativeObservations(base(),input(o)),/post url/);
  const f=obs();f.failure={reason:'SYNTHETIC'};assert.throws(()=>applyNativeObservations(base(),input(f)),/cannot also claim/);
});
test('missing access URL remains a visible traceability gap, not a guessed source',()=>{
  const d=base(),o=obs();o.identity=null;o.posts=[];o.sourceUrl=null;delete o.coverage;o.failure={reason:'SYNTHETIC no URL'};
  applyNativeObservations(d,input(o));assert.equal(d.evidence[0].url,null);
  assert.ok(C.validateData(d).warnings.some(w=>w.includes('来源')));
});
test('empty explicit native file leaves all frozen slots without recorded attempts',()=>{
  const d=base();applyNativeObservations(d,input());
  assert.equal(d.meta.panelSummary[0].attempted,0);assert.equal(d.meta.panelSummary[0].unattempted,24);
});
test('unknown envelope version is never guessed',()=>{
  assert.throws(()=>applyNativeObservations(base(),{schemaVersion:2,observations:[]}),/schemaVersion:1/);
});
console.log(passed+' native adapter checks passed; synthetic inputs only, no data files written.');
