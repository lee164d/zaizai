'use strict';
// Offline regression: real capture invariants plus explicit synthetic edge cases.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('./build-snapshot.cjs');
const C = require('./paths.cjs').Core;
let count = 0;
function test(name, run) { run(); count++; console.log('PASS ' + name); }
const { data, report } = P.buildSnapshot({ nativeInput: null, deepInput: null, codingPath:null,contentMapPath:null,researchAttachments:null,candidatePath:null });
const stats = platform => report.platforms.find(p => p.platform === platform);

test('known raw capture denominators are retained after platform/publicId deduplication', () => {
  assert.equal(stats('xiaohongshu').uniqueAccounts, 313);
  assert.equal(stats('xiaohongshu').validSourceRows, 340);
  assert.equal(stats('xiaohongshu').sourceCategories, 31);
  assert.equal(stats('douyin').uniqueAccounts, 40);
  assert.equal(stats('douyin').validSourceRows, 40);
  assert.equal(new Set(data.accounts.map(a => a.uid)).size, data.accounts.length);
  for (const a of data.accounts) assert.equal(a.uid, a.platform + ':' + a.publicId);
});
test('audit captures remain archived and never enter the valid pool', () => {
  const excluded = data.coverage.filter(c => c.status === 'audit_excluded');
  assert.deepEqual(excluded.map(c => c.sourceBatchIndex), [1, 4, 5]);
  assert.equal(excluded.reduce((n, c) => n + c.observedRows, 0), 30);
  assert.ok(excluded.every(c => c.rows === null && !c.includedInPool));
  for (const a of data.accounts) for (const p of a.provenance) {
    assert.ok(!(p.batchId === 'xhs-category-sweep-01' && [1, 4, 5].includes(p.sourceBatchIndex)));
  }
  assert.equal(data.sourceBatches.find(s => s.raw.batchId === 'xhs-category-sweep-01').raw.batches.length, 34);
});
test('all valid rows round-trip their original columns and values without lossy translation', () => {
  for (const a of data.accounts) for (const p of a.provenance) {
    const source = data.sourceBatches.find(s => s.raw.batchId === p.batchId).raw;
    const original = p.sourceBatchIndex === null ? source.rows[p.sourceArrayIndex] : source.batches[p.sourceBatchIndex].rows[p.sourceArrayIndex];
    assert.deepEqual(p.rawColumns, source.columns || source.fields);
    assert.deepEqual(p.rawValues, original);
    assert.equal(p.rawValues[p.rawColumns.indexOf('publicId')], a.publicId);
    assert.ok(p.observedAt && p.sort && p.filters && p.sourceUrl && p.rowOrdinal);
  }
});
test('all 28 unobserved Douyin categories remain unknown, not zero rows', () => {
  const unavailable = data.coverage.filter(c => c.platform === 'douyin' && c.status === 'unavailable');
  assert.equal(unavailable.length, 28);
  assert.ok(unavailable.every(c => c.rows === null && c.observedRows === null && c.includedInPool === false));
  assert.ok(unavailable.every(c => c.category !== '居家'));
});
test('provider evidence stays provider-only and fabricates no original posts or comments', () => {
  assert.equal(data.events.length, 0);
  assert.equal(data.evidence.length, 380);
  assert.ok(data.evidence.every(e => e.type === 'provider_row' && e.status === 'provider_only'));
  assert.ok(data.accounts.every(a => a.originalUrl === null && a.verificationStatus === 'provider_only'));
  assert.ok(C.platformStats(data).every(s => s.traceableEvidence === 0 && s.associationIssues === 0));
});
test('Douyin 30-day context never becomes seven-day activity and negative raw delta survives', () => {
  const rows = data.accounts.filter(a => a.platform === 'douyin');
  assert.ok(rows.every(a => a.notes7 === null));
  assert.equal(rows.find(a => a.publicId === '22117249736').metricsRaw.newFollowersRaw, '-84');
  assert.equal(rows.find(a => a.publicId === '65160026580').metricsRaw.averageLikesRaw, '659.9w');
});
test('duplicate-account display follows latest observation but preserves differing approximate values', () => {
  const a = data.accounts.find(a => a.uid === 'xiaohongshu:49958867382');
  assert.equal(a.followersRaw, '5.54w');
  assert.equal(a.followers, 55400);
  assert.equal(a.followersApproximate, true);
  const rawValues = a.provenance.map(p => p.rawValues[p.rawColumns.indexOf(p.rawColumns.includes('followersRaw') ? 'followersRaw' : 'followers')]);
  assert.ok(rawValues.includes('5.50w') && rawValues.includes('5.54w'));
  assert.equal(a.followersGrowth, undefined);
});
test('source sorting is not mistaken for author tag; selected category and tag both survive', () => {
  const a = data.accounts.find(a => a.uid === 'douyin:63221669380');
  assert.equal(a.providerCategory, '居家'); assert.deepEqual(a.providerTags, ['二次元']);
  assert.equal(a.provenance[0].sourceCategory, '居家');
});
test('frozen denominators are explicit and both panels trace to valid source rows', () => {
  assert.equal(data.panels.length, 3);
  assert.equal(data.meta.panelSummary.length, 3);
  for (const panel of data.meta.panelSummary) {
    assert.equal(panel.frozenSlots, 24);
    assert.equal(panel.attempted, null);
    const members = data.accounts.filter(a => a.panelMembership?.some(m => m.panelId === panel.panelId));
    assert.equal(members.length, 24);
  }
});
test('frozen source changes fail loudly and cannot silently redraw the panel', () => {
  const base = P.createBaseData(data.sourceBatches.map(s => ({file:s.file,sha256:s.sha256,raw:s.raw})));
  const panel = JSON.parse(JSON.stringify(data.panels[0]));
  panel.raw.inputs[0].sha256 = 'changed';
  assert.throws(() => P.attachPanel(base, panel), /source hash mismatch/);
});
test('disabled native adapter cannot silently merge data', () => {
  assert.throws(() => P.mergeNativeObservations({}, {file:'native-observations.json',raw:{unknown:[]}}, null), /schema adapter is not agreed/);
});
test('number parsing distinguishes zero, unknown, approximation and signed data', () => {
  assert.deepEqual(P.parseDisplayNumber('5.91w'), {value:59100,approximate:true});
  assert.deepEqual(P.parseDisplayNumber('1.2万'), {value:12000,approximate:true});
  assert.deepEqual(P.parseDisplayNumber('1,542'), {value:1542,approximate:false});
  assert.deepEqual(P.parseDisplayNumber('0'), {value:0,approximate:false});
  assert.deepEqual(P.parseDisplayNumber('--'), {value:null,approximate:false});
  assert.deepEqual(P.parseDisplayNumber('-84'), {value:-84,approximate:false});
  assert.deepEqual(P.parseDisplayNumber('1w+'), {value:10000,approximate:true});
  assert.equal(P.parseDisplayNumber('达人共1w+个').value, null);
});
test('one publicId merges across changing providerRow while same name with another id does not', () => {
  const input = {file:'synthetic.json',sha256:'synthetic',raw:{
    batchId:'dy-category-sweep-01',platform:'douyin',provider:'SYNTHETIC',sourceUrl:'https://example.com/',
    filters:{gender:'女性'},sort:'SYNTHETIC',columns:['sourceRowOrdinal','providerRow','publicId','name','followersRaw'],
    batches:[
      {category:'A',observedAt:'2026-01-01T00:00:00Z',rows:[[1,'0-row','id-a','SYNTHETIC','1.0w']]},
      {category:'B',observedAt:'2026-01-02T00:00:00Z',rows:[[1,'9-row','id-a','SYNTHETIC','1.1w'],[2,'0-other','id-b','SYNTHETIC','1.2w']]}
    ]}};
  const d = P.createBaseData([input]); assert.equal(d.accounts.length, 2);
  assert.equal(d.accounts.find(a=>a.publicId==='id-a').provenance.length, 2);
  assert.equal(d.accounts.find(a=>a.publicId==='id-a').followers, 11000);
});
test('website validation and 8MB import limit accept the complete snapshot with no warnings', () => {
  assert.deepEqual(C.validateData(data).warnings, []);
  const json = JSON.stringify(data);
  assert.ok(Buffer.byteLength(json) < C.MAX_BYTES);
  assert.equal(C.parseImport(json).data.accounts.length, 353);
});
test('rebuilding is deterministic and data.js equals snapshot.json', () => {
  assert.ok(JSON.stringify(P.buildSnapshot({ nativeInput:null,deepInput:null,codingPath:null,contentMapPath:null,researchAttachments:null,candidatePath:null }).data)===JSON.stringify(data),'Provider-only rebuild must be deterministic with the same explicitly disabled optional inputs');
  const site = require('./paths.cjs').site;
  const snapshot = JSON.parse(fs.readFileSync(path.join(site, 'snapshot.json'), 'utf8'));
  const context = {window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(site, 'data.js'), 'utf8'), context);
  assert.equal(JSON.stringify(context.window.RESEARCH_DATA), JSON.stringify(snapshot));
  assert.equal(snapshot.accounts.length, data.accounts.length);
  assert.deepEqual(snapshot.sourceBatches, data.sourceBatches);
});
console.log(count + ' import pipeline tests passed.');
