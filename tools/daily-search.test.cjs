'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {postId,lookup,readLedger}=require('../.agents/skills/zaizai-comment-core-search/scripts/check-source.cjs');
const {initialize}=require('./init-comment-search.cjs');
const note='6b1bc6ac000000000c00e88f';
test('post links, case, long IDs, non-post URLs',()=>{
  assert.equal(postId('https://www.xiaohongshu.com/search_result/'+note+'?q=1'),note);
  assert.equal(postId('https://www.xiaohongshu.com/user/profile/'+note),null);
  assert.equal(postId('https://www.tiktok.com/@name/video/7695155140168338719'),'7695155140168338719');
  assert.equal(postId('https://instagram.com/user/reel/Ab_-1/?q=1'),'Ab_-1');
  assert.equal(postId('https://unrelated.example/p/abc'),null);
});
test('old cycles, new line records, previews, corrupt lines',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'zaizai-ledger-'));
  const p=path.join(root,'ledger.ndjson'),old=path.join(root,'ledger.json');
  t.after(()=>{for(const file of [p,old]) if(fs.existsSync(file)) fs.unlinkSync(file);fs.rmdirSync(root)});
  fs.writeFileSync(old,JSON.stringify({cycles:[{source_ids:[note]}]}));
  assert.equal(lookup(readLedger(old),{id:note}).exact_recorded_source_id_hits.length,1);
  const url='https://www.xiaohongshu.com/explore/'+note;
  fs.writeFileSync(p,'\uFEFF'+[{id:'N1',note_id:note,url},{id:'N2',cards:[{url}]}].map(x=>JSON.stringify(x)).join('\r\n')+'\n');
  const l=readLedger(p),r=lookup(l,{id:note});
  assert.equal(r.exact_recorded_source_id_hits.length,1);
  assert.equal(r.mention_or_alias_only_count,1);
  assert.equal(lookup(l,{id:'N1'}).exact_recorded_source_id_hits.length,0);
  const aliases = path.join(root,'aliases.jsonl');
  const rows = [{link:url}, {href:url}, {u:url}, {source:url,id:note}, {source:url,id:'different'}];
  fs.writeFileSync(aliases,rows.map(x=>JSON.stringify(x)).join('\n'));
  const aliasResult=lookup(readLedger(aliases),{id:note});
  assert.equal(aliasResult.exact_recorded_source_id_hits.length,4);
  assert.equal(aliasResult.mention_or_alias_only_count,1);
  fs.unlinkSync(aliases);
  fs.appendFileSync(p,'{');
  assert.throws(()=>readLedger(p),/line 3/);
});
test('named runs reject nested paths',()=>assert.throws(()=>initialize(process.cwd(),'../x'),/run ID/));

// No live session or social media access. All inputs stay inside this test directory.
test('run isolation, paused receipt, replay and hard deadline',t=>{
  const {snapshot,ack,verify,END,requiredUnderstanding}=
    require('../.agents/skills/zaizai-comment-core-search/scripts/preflight.cjs');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'zaizai-session-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const put=(p,data)=>fs.writeFileSync(p,JSON.stringify(data));
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  const inputs=['config/comment-search-defaults.json','MARKET_RESEARCH.md','docs/QA.md',
    'docs/production/TEST_CARD.md','docs/research/SEARCH_MODULE.md','.agents/skills/zaizai-comment-core-search/SKILL.md'];
  for(const rel of inputs){
    const dst=path.join(root,rel);
    fs.mkdirSync(path.dirname(dst),{recursive:true});
    fs.copyFileSync(path.join(__dirname,'..',rel),dst);
  }
  const cfg=initialize(root,'trial').config_path;
  const dir=path.dirname(cfg),box=path.join(dir,'understanding.json');
  assert.throws(()=>initialize(root,'trial'),/Existing run/);
  const c=read(cfg),session=c.paths.active_session,active=read(session);
  const now=new Date('2026-12-12T00:00:01Z'),stop=new Date('2026-12-12T02:00:00Z');
  assert.equal(snapshot(cfg,now).can_search,false);
  c.phase='searching'; c.latest_user_rules=['Synthetic test fixture'];
  c.window=active.window={start_utc:'2026-12-12T00:00:00Z',end_utc:stop.toISOString()};
  put(cfg,c);put(session,active);
  put(box,{...Object.fromEntries(requiredUnderstanding.map(k=>[k,'test fixture'])),
    fingerprint:snapshot(cfg,now).fingerprint,full_skill_read:true,qa_read:true,end_marker:END});
  const a=path.join(dir,'receipt-paused.json'),b=path.join(dir,'receipt-first.json');
  assert.equal(ack(cfg,box,a,'paused',now).can_search,false);
  active.state='searching';put(session,active);
  const initial = active.window;
  active.window={start_utc:'2026-12-12T08:00:00+08:00',end_utc:'2026-12-12T02:00:00Z'};
  put(session,active);
  assert.equal(snapshot(cfg,now).can_search,true);
  for(const window of [{...initial,unbounded:true},{...initial,end_utc:null},{...initial,start_utc:'bad'},
    {...initial,end_utc:'2026-12-12T02:00:00.001Z'}]){
    put(session,{...active,window});
    assert.ok(snapshot(cfg,now).reasons.includes('Config/session window mismatch'));
  }
  put(session,active);
  assert.throws(()=>verify(cfg,a,'paused',now),/registered/);
  assert.equal(ack(cfg,box,b,'first',now).can_search,true);
  assert.throws(()=>ack(cfg,box,b,'second',now),{code:'EEXIST'});
  assert.equal(verify(cfg,b,'first',now).can_search,true);
  assert.throws(()=>verify(cfg,b,'first',stop),/deadline/);
  ack(cfg,box,path.join(dir,'receipt-second.json'),'second',now);
  assert.throws(()=>verify(cfg,b,'first',now),/registered/);
});

test('exact shortcodes in old source maps and their cycles',()=>{
  const ledger={sources:{
    'ig-AB_cD-ef':{url:'https://www.instagram.com/p/AB_cD-ef/'},
    'ig_Ab_-1':{},'tt-route-123':{},'ins:xyZ':{},'raw_xYz':{},
    'credit':{url:'https://www.instagram.com/reel/Ab_-1/'}
  },cycles:[{source_ids:['ig-AB_cD-ef']},{source_ids:['credit']}]};
  for(const [id,keys,cycles] of [['AB_cD-ef',1,1],['cD-ef',0,0],['Ab_-1',2,1],
    ['xyZ',1,0],['xYz',0,0],['123',1,0],['ab_cd-ef',0,0]]){
    const result=lookup(ledger,{id});
    assert.equal(result.exact_source_key_hits.length,keys,id);
    assert.equal(result.exact_recorded_source_id_hits.length,cycles,id);
  }
  assert.equal(postId('https://www.xiaohongshu.com/red_video/'+note),note);
});
