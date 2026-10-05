'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = require('../core.js');
let passed = 0;
function test(title, run) { run(); passed++; console.log('PASS ' + title); }
function base() { return { meta: {title: 'TEST FIXTURE', progress: null}, accounts: [], events: [], evidence: [], coverage: [], methods: [], sources: [], log: [] }; }
function account(uid, platform, followers) {return {uid, platform, name: 'TEST ' + uid, followers, notes7: null};}
test('missing collections fail rather than silently inventing data', () => assert.throws(() => C.validateData({meta: {}}), /accounts/));
test('empty valid snapshot stays empty', () => assert.equal(C.validateData(base()).data.accounts.length, 0));
test('unknown followers remain unknown and are excluded by numerical ranges', () => {
  const rows = [account('a', '小红书', null), account('b', '小红书', 10000), account('c', '抖音', 100000), account('d', '抖音', 100001)];
  assert.deepEqual(C.filterAccounts(rows, {min:10000,max:100000}, {}).map(x=>x.uid), ['b','c']);
  assert.equal(C.filterAccounts(rows, {}, {}).length, 4);
});
test('platform/category/verification/text/local-state filters intersect', () => {
  const a = {...account('a','小红书',50000), providerCategory:'生活', verificationStatus:'待核验'};
  const rows=[a,{...account('b','抖音',50000),providerCategory:'生活',verificationStatus:'待核验'}];
  const found=C.filterAccounts(rows,{platform:'小红书',category:'生活',verification:'待核验',query:'反例',review:'需补证'}, {a:{note:'需要反例',status:'需补证'}});
  assert.deepEqual(found.map(x=>x.uid),['a']);
});
test('unknown metrics sort last in both directions without mutating input', () => {
  const rows=[account('a','小红书',null),account('b','小红书',20),account('c','小红书',10)];
  assert.deepEqual(C.sortAccounts(rows,'followers','asc').map(x=>x.uid),['c','b','a']);
  assert.deepEqual(C.sortAccounts(rows,'followers','desc').map(x=>x.uid),['b','c','a']);
  assert.equal(rows[0].uid,'a');
});
test('cross-platform summaries remain separate and preserve missingness', () => {
  const d=base(); d.accounts=[account('a','小红书',10000),account('b','抖音',null)]; d.evidence=[{id:'e',platform:'小红书',accountId:'a'}];
  assert.equal(C.platformStats(d).length,2);
  const x=C.platformStats(d).find(x=>x.platform==='小红书'), t=C.platformStats(d).find(x=>x.platform==='抖音');
  assert.equal(x.inBand,1); assert.equal(x.withEvidence,1); assert.equal(t.missingFollowers,1); assert.equal(t.accounts,1);
});
test('duplicate and reserved account IDs are rejected', () => {
  const d=base(); d.accounts=[account('a','小红书',1),account('a','抖音',1)]; assert.throws(()=>C.validateData(d),/重复/);
  d.accounts=[account('__proto__','小红书',1)]; assert.throws(()=>C.validateData(d),/保留/);
});
test('negative/string metrics and malformed filter statuses are rejected', () => {
  const d=base(); d.accounts=[account('a','小红书','1万')]; assert.throws(()=>C.validateData(d),/followers/);
  d.accounts[0].followers=-1; assert.throws(()=>C.validateData(d),/followers/);
  d.accounts[0].followers=null; d.accounts[0].verificationStatus={bad:true}; assert.throws(()=>C.validateData(d),/verificationStatus/);
});
test('unsafe URLs are never actionable while full XHS query params survive', () => {
  for(const u of ['javascript:alert(1)','data:text/html,<script>','file:///secret','//example.org','/relative']) assert.equal(C.safeUrl(u),null);
  const u='https://www.xiaohongshu.com/explore/test?xsec_token=AB%2B&xsec_source=pc_feed'; assert.equal(C.safeUrl(u),u);
});
test('dangling evidence produces explicit warnings, not invented records', () => {
  const d=base(); d.events=[{id:'event',accountIds:['absent'],evidenceIds:['missing']}];
  const checked=C.validateData(d); assert.equal(checked.warnings.length,2); assert.equal(C.eventChain(d.events[0],d).evidence.length,0); assert.deepEqual(C.eventChain(d.events[0],d).missingEvidence,['missing']);
});
test('event chain deduplicates referenced account IDs only inside that chain', () => {
  const d=base(); d.accounts=[account('a','小红书',1)]; d.evidence=[{id:'e',accountId:'a'}];
  const ch=C.eventChain({accountIds:['a'],evidenceIds:['e']},d); assert.equal(ch.accounts.length,1); assert.equal(ch.evidence.length,1);
});
test('JSON import errors and oversized input leave data parsing unsuccessful', () => {
  assert.throws(()=>C.parseImport('{invalid'),/JSON/); assert.throws(()=>C.parseImport(' '.repeat(C.MAX_BYTES+1)),/8 MB/);
  assert.throws(()=>C.parseImport('{"__proto__":{"polluted":true}}'),/不支持/); assert.equal({}.polluted,undefined);
});
test('exports roundtrip notes and statuses separately from research facts', () => {
  const d=base(); d.accounts=[account('a','小红书',10000)];
  const bundle=C.exportBundle(d,{a:{status:'需补证',note:'核查时间窗',updatedAt:'TEST'},absent:{note:'不属于此数据集'}},'TEST TIME');
  const parsed=C.parseImport(JSON.stringify(bundle)); assert.equal(parsed.localReview.a.note,'核查时间窗'); assert.equal(parsed.data.accounts[0].verificationStatus,undefined); assert.equal(bundle.localReview.absent,undefined);
  assert.throws(()=>C.parseImport(JSON.stringify({...bundle,schemaVersion:2})),/版本/);
});
test('local notes enforce a limit and known work states',()=>{
  assert.throws(()=>C.validateReviews({a:{status:'已证明初升'}}),/不支持/);
  assert.throws(()=>C.validateReviews({a:{note:'a'.repeat(10001)}}),/1 万/);
});
test('publishing data.js has a valid schema', () => {
  const context={window:{}}; vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../data.js'),'utf8'),context);
  // Cross-realm objects are normalized as JSON, just like a user's import.
  C.validateData(JSON.parse(JSON.stringify(context.window.RESEARCH_DATA)));
});
test('page has no remote dependencies or unsafe dynamic HTML insertion', () => {
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'), app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
  assert.ok(!/<script[^>]+src=["']https?:/i.test(html)); assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/.test(app));
  assert.ok(!/\bfetch\(|XMLHttpRequest/.test(app));
  for(const file of ['data.js','core.js','app.js','styles.css']) assert.ok(html.includes('./'+file));
});
console.log('\n' + passed + ' checks passed. Test rows are synthetic fixtures only; never loaded by the site.');
