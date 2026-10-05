'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('./build-snapshot.cjs'),D=require('./deep-adapter.cjs'),{Core:C,research,site}=require('./paths.cjs');
let n=0;function test(name,fn){fn();console.log('PASS '+name);n++;}
const {data,report}=P.buildSnapshot();
test('all native deep inputs round-trip with original per-file hashes and one consolidated adapter',()=>{
 assert.equal(data.deepSources.length,3);for(const s of data.deepSources)assert.deepEqual(s.raw,JSON.parse(fs.readFileSync(path.join(research,s.file),'utf8').replace(/^\uFEFF/,'')));
 assert.equal(data.deepSource.observations.length,21);assert.equal(data.methods.filter(m=>m.id==='deep-read-scope').length,1);
});
test('external accounts and their comments never enlarge provider pool or frozen panels',()=>{
 assert.equal(data.accounts.length,353);assert.deepEqual(data.meta.panelSummary.map(p=>p.frozenSlots),[24,24,24]);
 for(const id of ['154736054','508440564'])assert.ok(!data.accounts.some(a=>a.platform==='xiaohongshu'&&a.publicId===id));
 const ext=data.evidence.filter(e=>e.type==='post_sample'&&e.outsideCore);assert.equal(ext.length,2);assert.ok(ext.every(e=>e.accountId===null&&e.externalIdentity.qualificationStatus==='outside_core'));
 const counts=report.platforms.find(p=>p.platform==='xiaohongshu');assert.equal(counts.deepPanelCommentRecords,156);assert.equal(counts.deepExternalCommentRecords,20);
});
test('D and X readings remain distinct from observational T/C pairs',()=>{
 assert.equal(C.deepComparisons(data).length,9);assert.equal(C.additionalDeepReadings(data,undefined,false).length,2);assert.equal(C.additionalDeepReadings(data,undefined,true).length,2);
 assert.ok(C.additionalDeepReadings(data,undefined,true).every(r=>r.raw.pairRole==='X'));
});
test('external declarations cannot impersonate a frozen slot or skip explicit outside-core identity',()=>{
 const raw=JSON.parse(JSON.stringify(data.deepSource.observations.find(o=>o.pairRole==='X')));raw.slotId='XHS-E17';assert.throws(()=>D.validateDeep({schemaVersion:1,observations:[raw]},data),/frozen slot/);
 raw.slotId='XHS-CROSS99';delete raw.externalIdentity;assert.throws(()=>D.validateDeep({schemaVersion:1,observations:[raw]},data),/external identity/);
});
test('empty source titles and known source-template correction stay transparent',()=>{
 const missing=data.evidence.filter(e=>e.type==='post_sample'&&e.slotId==='XHS-E19');assert.equal(missing.length,2);assert.ok(missing.every(e=>e.rawDeepObservation.title===''&&e.titleScope==='description_excerpt_original_title_empty'&&e.title));
 const corrected=data.evidence.find(e=>e.id==='deep:deep-xhs-e24-d');assert.match(corrected.correction,/图文首图/);assert.match(corrected.rawDeepObservation.scope.content,/视频/);
});
test('search retains 12 original result positions but counts only 11 as post cards',()=>{
 const rows=data.evidence.filter(e=>['search_card','search_suggestion'].includes(e.type));assert.equal(rows.length,12);assert.equal(rows.filter(e=>e.type==='search_card').length,11);assert.equal(rows.find(e=>e.type==='search_suggestion').sourceRowOrdinal,7);
 assert.ok(rows.every(e=>e.accountId===null&&e.scopeLimited&&e.outsideCore));assert.equal(rows.find(e=>e.sourceRowOrdinal===1).rawSearchRow.ordinal,1);
});
test('official anchor audit stays sourced date interpretation, not fresh market event count',()=>{
 assert.ok(data.researchAttachments.anchor.raw.sources.length);const anchors=data.evidence.filter(e=>e.type==='event_anchor');assert.ok(anchors.length);assert.ok(anchors.every(e=>e.scopeLimited&&e.officialSourceRefs.every(ref=>data.sources.some(s=>s.id===ref))));
 assert.ok(data.events.every(e=>!String(e.stage).includes('初升已验证')));
});
test('five candidate hypotheses retain original scope and exact post chains without external account injection',()=>{
 assert.equal(data.events.length,5);assert.ok(data.events.every(e=>e.rawCandidate&&e.sourceHash&&e.unresolvedNoteIds.length===0));
 const flash=data.events.find(e=>e.id==='x-flashstep-adaptation');assert.equal(flash.accountIds.length,2);assert.ok(flash.evidenceIds.includes('deep:deep-xhs-cross01-x'));assert.equal(flash.stage,flash.rawCandidate.stage);assert.match(flash.candidateScope,/不是市场热度/);
 assert.deepEqual(report.validationWarnings,[]);
});
test('four coding batches match 176 comments while core diagnostic and external denominators remain separate',()=>{
 assert.deepEqual(data.modelCoding.batches.map(x=>x.raw.records.length),[54,51,51,20]);assert.equal(data.meta.modelCoding.unmatched,0);
 const d=data.modelCoding.summary.raw.denominators;assert.equal(d.operationalCore.commentRecords,135);assert.equal(d.diagnostic.commentRecords,21);assert.equal(d.external.commentRecords,20);assert.equal(d.diagnosticSubgroups.eventLocationQualified.commentRecords,1);
 assert.equal(data.modelCoding.summary.raw.codeCounts.all.find(r=>r.code==='M').notAssessedCommentRecords,54);
});
test('actual source reading count remains 48 separately from structure completeness buckets',()=>{assert.equal(C.platformStats(data).find(s=>s.platform==='xiaohongshu').nativeReadAccounts,48);assert.equal(C.platformStats(data).find(s=>s.platform==='douyin').nativeReadAccounts,0);});
test('UI has compact scope disclosure and separate outside-core section without unsafe HTML',()=>{
 const app=fs.readFileSync(path.join(site,'app.js'),'utf8');assert.match(app,/additionalDeepSection/);assert.match(app,/资格 \/ 事件定位诊断/);assert.match(app,/逐账号看已读可见卡片/);assert.match(app,/heading-scope/);assert.doesNotMatch(app,/\.innerHTML\s*=|\bfetch\s*\(/);
});
console.log(n+' attachment and final-data checks passed');
