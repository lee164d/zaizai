'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const P=require('./build-snapshot.cjs'),M=require('./content-map-adapter.cjs'),C=require('./paths.cjs').Core;
let count=0;function test(name,fn){fn();console.log('PASS '+name);count++;}
const {data}=P.buildSnapshot(),map=data.contentMap,raw=map.raw;
test('latest content map source hashes and every title match original observed cards exactly',()=>{
 assert.equal(raw.version,'v2');assert.equal(map.sourceChecks.length,3);assert.equal(map.links.length,raw.records.length);
 for(const r of raw.records){const l=map.links.find(l=>l.recordId===r.recordId);assert.ok(l&&l.evidenceIds.length);for(const id of l.evidenceIds){const e=data.evidence.find(e=>e.id===id);assert.equal(e.rawPost.title,r.title);assert.equal(e.sourceRowOrdinal,r.sourceOrdinal);assert.equal(e.noteId,r.noteId);assert.equal(e.observedAt,r.accountObservedAt);}}
});
test('matrix links explanations without adding or upgrading platform evidence',()=>{
 const without=P.buildSnapshot({contentMapPath:null}).data;assert.deepEqual(data.evidence,without.evidence);assert.deepEqual(data.accounts,without.accounts);assert.deepEqual(data.events,without.events);
 assert.ok(map.links.every(l=>l.evidenceIds.every(id=>data.evidence.find(e=>e.id===id).scopeLimited)));
});
test('original and extension cohorts retain fixed 24 slots and 138/144 distinct cards',()=>{
 assert.equal(raw.accountSummaries.length,48);assert.equal(C.contentMapRows(data,{cohort:'original'}).length,138);assert.equal(C.contentMapRows(data,{cohort:'extension'}).length,144);
 const empty=raw.accountSummaries.find(s=>s.slotId==='XHS-22');assert.equal(empty.cardCount,0);assert.equal(empty.emptySlotPreserved,true);
 assert.equal(raw.accountSummaries.filter(s=>s.operationalQualificationStatus==='uncertain').length,14);
});
test('missing dates and uncertain trigger classifications remain unknown',()=>{
 const missing=raw.records.filter(r=>!r.publishedAtRaw).length;assert.equal(missing,183);assert.equal(missing,raw.scope.missingDateCards);
 const unknown=C.contentMapRows(data,{trigger:'undetermined'});assert.ok(unknown.length>0);assert.ok(unknown.every(x=>x.record.triggerState==='undetermined'));
});
test('search and combinable filters use title records without altering original arrays',()=>{
 const before=JSON.stringify(raw);const hits=C.contentMapRows(data,{query:'闪身步',cohort:'extension'});assert.equal(hits.length,6);assert.equal(new Set(hits.map(x=>x.record.slotId)).size,2);
 assert.ok(C.contentMapRows(data,{slot:'XHS-E17',query:'闪身步'}).every(x=>x.record.slotId==='XHS-E17'));
 assert.ok(C.contentMapRows(data,{qualification:'uncertain'}).every(x=>x.account.operationalQualificationStatus==='uncertain'));assert.equal(JSON.stringify(raw),before);
});
test('exact terms, normalized objects and taxonomy stay separate with original caveats',()=>{
 assert.equal(raw.exactLexicalObjectGroups.length,31);assert.equal(raw.crossAccountObjects.length,12);assert.equal(raw.taxonomy.length,29);
 const x=raw.exactLexicalObjectGroups.find(g=>g.objectTerm==='闪身步');assert.ok(x.caution);assert.equal(x.slotIds.length,2);assert.equal(x.noteIds.length,6);assert.ok(x.comparisonRole);
 assert.ok(raw.exactLexicalObjectGroups.find(g=>g.objectTerm==='兔子').caution);
});
test('mismatched title or stable slot association is rejected, not silently inferred',()=>{
 const input={...map,raw:JSON.parse(JSON.stringify(raw))};input.raw.records[0].title+='SYNTHETIC_DIFFERENCE';
 const fresh=P.buildSnapshot({contentMapPath:null}).data;assert.throws(()=>M.applyContentMap(fresh,input),/cannot be matched exactly/);
 input.raw.records[0].slotId='NOT_A_SLOT';assert.throws(()=>M.applyContentMap(fresh,input),/account mismatch/);
});
test('optional missing matrix does not fabricate classifications',()=>{const absent=P.buildSnapshot({contentMapPath:null}).data;assert.equal(absent.meta.contentMap.status,'absent');assert.deepEqual(C.contentMapRows(absent,{}),[]);});
test('source hash mismatch fails closed',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'title-map-test-'));try{fs.writeFileSync(path.join(dir,'source.json'),'{}');fs.writeFileSync(path.join(dir,'card-map-v1.json'),JSON.stringify({schemaVersion:1,artifactType:'title-only-content-observation-matrix',records:[],accountSummaries:[],source:{path:'source.json',sha256:'wrong'}}));assert.throws(()=>M.loadContentMap(dir),/hash mismatch/);}finally{for(const f of ['source.json','card-map-v1.json'])fs.unlinkSync(path.join(dir,f));fs.rmdirSync(dir);}
});
test('import rejects malformed optional matrix arrays and retains valid full raw matrix',()=>{
 const valid=C.parseImport(JSON.stringify(data));assert.deepEqual(valid.data.contentMap.raw,raw);
 const invalid={...data,contentMap:{...map,raw:{...raw,records:[null]}}};assert.throws(()=>C.validateData(invalid),/records/);
 const malformed={...data,contentMap:{...map,raw:{...raw,records:[{...raw.records[0],taxonomyIds:{bad:true}}]}}};assert.throws(()=>C.validateData(malformed),/taxonomyIds/);
});
test('map UI is wired, safe-text only and preserves exact-term caution',()=>{
 const app=fs.readFileSync(path.join(require('./paths.cjs').site,'app.js'),'utf8'),html=fs.readFileSync(path.join(require('./paths.cjs').site,'index.html'),'utf8');
 new(require('node:vm').Script)(app);assert.match(html,/data-view="map"/);assert.match(app,/function contentMapView\(/);assert.match(app,/g\.caution/);assert.doesNotMatch(app,/\.innerHTML\s*=|\bfetch\s*\(/);
});
console.log(count+' content map checks passed');
