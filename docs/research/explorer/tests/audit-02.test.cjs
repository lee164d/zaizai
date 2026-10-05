'use strict';
// Synthetic regression fixtures only: no real accounts, browser or requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../core.js');
const base = () => ({meta:{title:'AUDIT SYNTHETIC'},accounts:[],events:[],evidence:[],coverage:[],methods:[],sources:[],log:[]});
const account = () => ({uid:'xhs:a',platform:'xiaohongshu',name:'AUDIT SYNTHETIC',followers:59100,followersRaw:'5.91w',notes7:null,verificationStatus:'provider_only'});
const evidence = () => ({id:'e1',accountId:'xhs:a',platform:'xiaohongshu',type:'post',text:'AUDIT SYNTHETIC OBSERVATION',kind:'observation',url:'https://www.xiaohongshu.com/explore/test?xsec_token=SYNTHETIC_PUBLIC_LINK&xsec_source=pc_user',observedAt:'TEST',scope:'TEST 已读取范围'});
let passed=0;
function test(name,run){run();passed++;console.log('PASS '+name);}
test('F1 duplicate evidence IDs warn but are counted once, without rewriting source',()=>{
 const d=base();d.accounts=[account()];d.evidence=[evidence()];d.events=[{id:'h1',evidenceIds:['e1','e1']}];
 const before=JSON.stringify(d);const checked=C.validateData(d);const chain=C.eventChain(d.events[0],d);
 assert.equal(chain.evidence.length,1);assert.equal(chain.traceableEvidence,1);assert.ok(checked.warnings.some(w=>w.includes('重复引用')));assert.equal(JSON.stringify(d),before);
});
test('duplicate missing references produce one missing item',()=>{
 const d=base();const chain=C.eventChain({id:'h',evidenceIds:['absent','absent'],accountIds:['absent','absent']},d);
 assert.deepEqual(chain.missingEvidence,['absent']);assert.deepEqual(chain.missingAccounts,['absent']);
});
test('F2 cross-platform mismatches never count as valid linked accounts',()=>{
 const d=base();d.accounts=[account()];d.evidence=[{...evidence(),platform:'douyin'}];
 assert.ok(C.validateData(d).warnings.some(w=>w.includes('平台不一致')));
 const stats=C.platformStats(d);assert.equal(stats.find(s=>s.platform==='xiaohongshu').withEvidence,0);assert.equal(stats.find(s=>s.platform==='douyin').associationIssues,1);
 assert.equal(C.eventChain({evidenceIds:['e1']},d).accounts.length,0);
});
test('dangling account IDs remain explicit association issues',()=>{
 const d=base();d.evidence=[evidence()];const a=C.evidenceAssessment(d.evidence[0],d);
 assert.equal(a.relationship,'dangling');assert.equal(a.quality,'association_issue');assert.ok(C.validateData(d).warnings.some(w=>w.includes('缺失账号')));
});
test('missing evidence platform is not inferred from its account',()=>{
 const d=base();d.accounts=[account()];const e=evidence();delete e.platform;d.evidence=[e];
 assert.equal(C.evidenceAssessment(e,d).relationship,'unknown_platform');
 const stats=C.platformStats(d);assert.equal(stats.find(s=>s.platform==='平台未记录').associationIssues,1);assert.equal(stats.find(s=>s.platform==='xiaohongshu').withEvidence,0);
});
test('F3 shell evidence warns about each traceability element and is not traceable',()=>{
 const d=base();d.accounts=[account()];d.evidence=[{id:'e1',accountId:'xhs:a',platform:'xiaohongshu'}];
 const a=C.evidenceAssessment(d.evidence[0],d);assert.equal(a.missing.length,4);assert.equal(a.quality,'incomplete');
 assert.ok(C.validateData(d).warnings.some(w=>w.includes('待补')));assert.equal(C.platformStats(d)[0].traceableEvidence,0);
});
test('provider snapshot does not become original-platform evidence when fields are complete',()=>{
 const d=base();d.accounts=[account()];d.evidence=[{...evidence(),type:'provider_snapshot'}];
 const stats=C.platformStats(d)[0];assert.equal(stats.providerOnlyEvidence,1);assert.equal(stats.traceableEvidence,0);assert.equal(stats.incompleteEvidence,0);
});
test('researcher interpretation alone does not satisfy raw observation',()=>{
 const d=base();d.accounts=[account()];d.evidence=[{...evidence(),kind:'interpretation'}];
 assert.equal(C.evidenceAssessment(d.evidence[0],d).quality,'incomplete');assert.ok(C.evidenceAssessment(d.evidence[0],d).missing.includes('原文或实际观察'));
});
test('sourceRef can resolve an explicit source URL without changing the record',()=>{
 const d=base();d.accounts=[account()];const e=evidence();delete e.url;e.sourceRef='s1';d.evidence=[e];d.sources=[{id:'s1',url:'https://example.com/public'}];
 assert.equal(C.evidenceAssessment(e,d).quality,'traceable');assert.equal(e.url,undefined);
});
test('traceability buckets are mutually exclusive and include every platform record',()=>{
 const d=base();d.accounts=[account()];d.evidence=[evidence(),{...evidence(),id:'p',status:'provider_only'},{id:'shell',platform:'xiaohongshu'}, {...evidence(),id:'bad',accountId:'missing'}];
 const s=C.platformStats(d)[0];assert.equal(s.evidence,4);assert.equal(s.traceableEvidence+s.providerOnlyEvidence+s.incompleteEvidence+s.associationIssues,4);
});
test('F4 fixed panel denominator survives filters without inferred zero/missing values',()=>{
 const d=base();d.accounts=[account()];d.meta.panelSummary=[{platform:'xiaohongshu',panelId:'p1',frozenSlots:12,attempted:3,qualified:0,unresolved:null}];
 C.validateData(d);C.filterAccounts(d.accounts,{min:90000},{});
 const p=C.panelRows(d)[0];assert.equal(p.frozenSlots,12);assert.equal(p.qualified,0);assert.equal(p.unresolved,null);assert.equal(p.openPool,undefined);
});
test('panelSummary accepts a platform-keyed compatible structure and rejects invalid counts',()=>{
 const d=base();d.meta.panelSummary={xiaohongshu:{frozenSlots:10},douyin:[{panelId:'d1',frozenSlots:4}]};
 assert.equal(C.panelRows(C.validateData(d).data).length,2);d.meta.panelSummary.xiaohongshu.attempted=-1;assert.throws(()=>C.validateData(d),/非负整数/);
});
test('missing fixed panel is unknown instead of account count',()=>{
 const d=base();d.accounts=[account()];assert.deepEqual(C.panelRows(d),[]);
});
test('F4 provenance and source ordinal survive sort/import/export exactly',()=>{
 const d=base();d.accounts=[{...account(),provenance:[{batchId:'TEST-batch',rowOrdinal:17,sourceCategory:'TEST-category',filters:{min:'1w'},sort:'TEST 原始排序',observedAt:'TEST',evidenceRef:'e1'}],panelMembership:{panelId:'p1',slotId:'slot-04',selectionStratum:'TEST',attemptStatus:'not_attempted'}}];
 const before=JSON.stringify(d.accounts[0]);C.sortAccounts(d.accounts,'followers','desc');
 const back=C.parseImport(JSON.stringify(C.exportBundle(d,{}))).data.accounts[0];assert.equal(JSON.stringify(back),before);assert.equal(C.provenanceRows(back)[0].rowOrdinal,17);
});
test('legacy source position fields can be displayed without mutating schema',()=>{
 const a={...account(),sourceBatchId:'legacy',sourceRowOrdinal:0};const rows=C.provenanceRows(a);assert.equal(rows[0].rowOrdinal,0);assert.equal(a.provenance,undefined);
});
test('F5 source approximate string stays primary, and normalized number is marked approximate',()=>{
 const a=account(), f=C.followerDisplay(a);assert.equal(f.main,'5.91w');assert.equal(f.approximate,true);assert.match(f.normalized,/约.*59,100/);assert.equal(a.followers,59100);
 for(const raw of ['10万','1.0k','约 4000','9999+']) assert.equal(C.followerDisplay({...a,followersRaw:raw}).approximate,true);
 assert.equal(C.followerDisplay({...a,followersRaw:'59,100'}).approximate,false);
});
test('F7 Chinese verification display never changes the raw status or falsely confirms trend',()=>{
 const a=account();assert.equal(C.verificationLabel(a.verificationStatus),'仅数据平台记录，未核原平台');assert.equal(a.verificationStatus,'provider_only');assert.match(C.verificationLabel('qualified'),/层级未说明/);
 assert.match(C.verificationLabel('verified'),/口径未说明/);
 assert.equal(C.filterAccounts([a],{query:'未核原平台'},{}).length,1);
});
test('public content access parameters survive while URL credentials are not clickable',()=>{
 const url=evidence().url;assert.equal(C.safeUrl(url),url);assert.equal(C.safeUrl('https://user:synthetic@example.com/'),null);assert.equal(C.safeUrl('https://user@example.com/'),null);
});
test('F8 and display precision fixes are actually wired into the UI source',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 assert.ok(app.includes('触发背景 / 是否共同触发（待核）'));assert.ok(!app.includes('粉丝数区间（原始人数'));
 assert.ok(app.includes('C.followerDisplay(a)'));assert.ok(app.includes('C.panelRows(data)'));assert.ok(app.includes('C.provenanceRows(a)'));assert.ok(app.includes('qualityLabels[assessment.quality]'));
 assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML/.test(app));
});
console.log('\n'+passed+' audit-02 regression checks passed. Synthetic fixtures only.');
