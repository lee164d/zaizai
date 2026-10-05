'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const C=require('./paths.cjs').Core,P=require('./build-snapshot.cjs'),Coding=require('./coding-adapter.cjs');
let n=0;function test(name,fn){fn();console.log('PASS '+name);n++;}
const {data,report}=P.buildSnapshot({candidatePath:null});
test('initial and extension fixed denominators stay separate with correct design timing',()=>{
 const panels=data.meta.panelSummary.filter(p=>p.platform==='xiaohongshu');assert.equal(panels.length,2);assert.ok(panels.every(p=>p.frozenSlots===24));
 const ext=panels.find(p=>p.cohortKind==='coverage_extension_after_original_matrix');assert.equal(ext.oldMatrixAlreadyObserved,true);
 assert.ok(data.panels.find(p=>p.raw.proposalId===ext.panelId).raw.priorDesignInputs.length);
});
test('native files retain individual hashes and contents while merged evidence has unique IDs',()=>{
 assert.ok(data.nativeSources.some(s=>s.file==='native-observations.json'));assert.ok(data.nativeSources.some(s=>s.file==='native-dy-observations.json'));
 assert.equal(data.nativeSource.observations.length,data.nativeSources.reduce((n,s)=>n+s.raw.observations.length,0));assert.equal(new Set(data.evidence.map(e=>e.id)).size,data.evidence.length);
 assert.equal(data.methods.filter(m=>m.id==='native-reading-scope').length,1);
});
test('Douyin genuine login failure remains one attempt with zero read cards',()=>{
 const panel=data.meta.panelSummary.find(p=>p.platform==='douyin');assert.equal(panel.attempted,1);assert.equal(panel.inaccessible,1);assert.equal(panel.unattempted,23);
 assert.equal(report.platforms.find(p=>p.platform==='douyin').nativePostCardRecords,0);
});
test('quota-triggered search differs from planned categories not attempted',()=>{
 const blocked=data.coverage.filter(c=>c.attemptStatus==='blocked_on_query');assert.deepEqual(blocked.map(c=>c.category),['影视']);
 assert.equal(data.coverage.filter(c=>c.attemptStatus==='not_attempted_after_quota').length,27);
});
test('human-facing category counts exclude all-category entry and keep it separately',()=>{
 const x=C.platformStats(data).find(s=>s.platform==='xiaohongshu'),d=C.platformStats(data).find(s=>s.platform==='douyin');
 assert.equal(x.categories,31);assert.equal(d.categories,1);assert.equal(x.allCategoryEntries,1);assert.equal(d.allCategoryEntries,1);
});
test('display time is Beijing time without modifying raw relative date',()=>{
 assert.equal(C.platformLabel('douyin'),'抖音');assert.match(C.timeLabel('2026-10-04T20:10:10.218Z'),/2026\/10\/05 04:10:10 北京时间/);assert.equal(C.timeLabel('昨天 18:23 湖南'),'昨天 18:23 湖南');
});
test('coding batches and distinct codebooks remain separate and all records find original comments',()=>{
 assert.deepEqual(data.modelCoding.batches.map(b=>b.raw.records.length),[54,51,51,20]);assert.equal(data.meta.modelCoding.records,176);assert.equal(data.meta.modelCoding.unmatched,0);
 assert.deepEqual(data.modelCoding.batches.map(b=>b.codebook.raw.version),['1.0.0','2.0.0','2.0.0','2.0.0']);
 assert.equal(data.modelCoding.summary.raw.denominators.operationalCore.commentRecords,135);assert.equal(data.modelCoding.summary.raw.denominators.diagnostic.commentRecords,21);assert.equal(data.modelCoding.summary.raw.denominators.external.commentRecords,20);
 assert.equal(data.modelCoding.summary.raw.denominators.all.globalUniqueUsers,null);assert.equal(data.events.length,0);
});
test('new-code non-assessment in old records remains missing, never zero or retroactively coded',()=>{
 const old=data.modelCoding.batches[0].raw;assert.equal(Object.hasOwn(old.contextReviewedCodeFrequencies,'M'),false);
 const row=data.modelCoding.summary.raw.codeCounts.core.find(r=>r.code==='M');assert.ok(row.notAssessedCommentRecords>0);assert.ok(row.assessedCommentRecords<95);
});
test('source aliases or matching text from another note cannot silently receive codes',()=>{
 const minimal={meta:{},evidence:[{id:'wrong',type:'comment_sample',noteId:'wrong',localAuthorAlias:'R01',rawComment:{text:'SYNTHETIC'},sourceRowOrdinal:1}],methods:[],log:[]};
 Coding.applyCoding(minimal,{file:'test.json',sha256:'TEST',codebook:null,raw:{schemaVersion:1,codingId:'TEST',records:[{blindId:'b',noteId:'correct',localAuthorAlias:'R01',text:'SYNTHETIC',contextReview:{sourceOrdinal:1}}]}});
 assert.equal(minimal.meta.modelCoding.unmatched,1);assert.equal(minimal.evidence.length,1);
});
test('archive is content-addressed, preserves old snapshots and does not overwrite same path',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zaizai-archive-test-'));const a=JSON.stringify({meta:{observedAt:'2026-01-01T00:00:00Z'},v:1}),b=JSON.stringify({meta:{observedAt:'2026-01-01T00:00:00Z'},v:2});
 const x=P.archiveSnapshot(dir,a),y=P.archiveSnapshot(dir,b);assert.notEqual(x,y);assert.equal(P.archiveSnapshot(dir,a),x);assert.equal(fs.readFileSync(x,'utf8'),a);assert.equal(fs.readFileSync(y,'utf8'),b);
 fs.unlinkSync(x);fs.unlinkSync(y);fs.rmdirSync(path.join(dir,'snapshots'));fs.rmdirSync(dir);
});
test('local candidate edits keep revision history and never alter published events',()=>{
 const first={id:'SYNTHETIC',title:'待核命题',category:'A',stage:'待核',evidenceIds:[]};let rows=C.upsertCandidate([],first,'t1');rows=C.upsertCandidate(rows,{...first,category:'B'},'t2');
 assert.equal(rows[0].category,'B');assert.equal(rows[0].revisions[0].category,'A');assert.equal(rows[0].revisions[0].updatedAt,'t1');assert.equal(data.events.length,0);
 assert.throws(()=>C.validateCandidates([{...first,stage:'已证明'}]));
});
test('import conflict preserves both candidate versions and bundle roundtrips history',()=>{
 const first={id:'SYNTHETIC',title:'原记录',category:'A',stage:'待核'};const rows=C.mergeCandidates([first],[{...first,title:'导入记录'}]);assert.equal(rows.length,2);assert.equal(rows[0].title,'原记录');assert.equal(rows[1].importedFromId,'SYNTHETIC');
 const bundle=C.exportBundle(data,{},'TEST',rows),parsed=C.parseImport(JSON.stringify(bundle));assert.deepEqual(parsed.localCandidates,rows);
});
test('HTML and scripts remain safe static markup and no browser requests were added',()=>{
 const app=fs.readFileSync(path.join(require('./paths.cjs').site,'app.js'),'utf8');new(require('node:vm').Script)(app);assert.doesNotMatch(app,/\.innerHTML\s*=|\bfetch\s*\(/);assert.match(app,/modelCodingSection/);assert.match(app,/localCandidateSection/);
});
console.log(n+' iteration checks passed');
