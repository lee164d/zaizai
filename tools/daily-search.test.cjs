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
  const {snapshot,ack,verify,stopRun,END,requiredUnderstanding}=
    require('../.agents/skills/zaizai-comment-core-search/scripts/preflight.cjs');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'zaizai-session-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const put=(p,data)=>fs.writeFileSync(p,JSON.stringify(data));
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  const inputs=['config/comment-search-defaults.json','studio/pool/v1.json','AGENTS.md',
    'CHARACTER_BIBLE.md','README.md','.agents/skills/zaizai-comment-core-search/SKILL.md'];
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
  assert.equal(read(c.paths.coverage).length,180);
  assert.equal(c.gates.hours,24);
  assert.equal(Object.hasOwn(c.gates,'likes_exclusive_min'),false);
  assert.equal(c.root.name,'studio/pool/v1.json');
  c.phase='searching'; c.latest_user_rules=['Synthetic test fixture'];
  c.window=active.window={start_utc:'2026-12-12T00:00:00Z',end_utc:stop.toISOString()};
  put(cfg,c);put(session,active);
  put(box,{...Object.fromEntries(requiredUnderstanding.map(k=>[k,'test fixture'])),
    fingerprint:snapshot(cfg,now).fingerprint,full_skill_read:true,qa_read:true,end_marker:END});
  const other=read(initialize(root,'sibling').config_path).paths.active_session;
  const original=fs.readFileSync(other,'utf8');
  put(cfg,{...c,paths:{...c.paths,active_session:other}});
  const wrong=path.join(dir,'receipt-wrong.json');
  assert.throws(()=>ack(cfg,box,wrong,'wrong',now),/same run/);
  assert.throws(()=>stopRun(cfg,'close',now),/same run/);
  assert.equal(fs.existsSync(wrong),false);
  assert.equal(fs.readFileSync(other,'utf8'),original);
  put(cfg,c);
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
  assert.equal(stopRun(cfg,'pause',now).state,'paused');
  const frozen=read(session);
  assert.equal(frozen.last_skill_read_receipt,null);
  assert.deepEqual(frozen.skill_read_receipts,[b]);
  assert.equal(snapshot(cfg,now).can_search,false);
  put(session,{...frozen,state:'searching'});
  assert.throws(()=>verify(cfg,b,'first',now),/registered/);
  const latest=path.join(dir,'receipt-second.json');
  ack(cfg,box,latest,'second',now);
  assert.equal(verify(cfg,latest,'second',now).can_search,true);
  assert.equal(stopRun(cfg,'close',stop).actual_completed,true);
  assert.equal(read(session).window.end_utc,'2026-12-12T02:00:00Z');
  put(session,{...read(session),state:'searching'});
  assert.equal(snapshot(cfg,now).can_search,false);
  assert.throws(()=>stopRun(cfg,'pause',now),/active or paused/);
  assert.throws(()=>verify(cfg,b,'first',now),/completed/);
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

test('multi-ledger search preserves earlier hits, deduplicates runs and fails on missing inputs',t=>{
  const {execFileSync,spawnSync}=require('node:child_process');
  const script=require.resolve('../.agents/skills/zaizai-comment-core-search/scripts/check-source.cjs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zaizai-runs-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const a=path.join(dir,'a.json'),b=path.join(dir,'b.jsonl');
  fs.writeFileSync(a,JSON.stringify({sources:{['xhs-'+note]:{}},cycles:[]}));
  fs.writeFileSync(b,JSON.stringify({text:'preview '+note}));
  const cfg=(name,ledger)=>{
    const d=path.join(dir,name);
    fs.mkdirSync(d);
    fs.writeFileSync(path.join(d,'search-current.json'),JSON.stringify({paths:{ledger}}));
  };
  cfg('r1',a);cfg('r2',b);cfg('r3',b);
  for (const flags of [['--ledger',a,'--ledger',b],['--runs',dir,'--ledger',b]]) {
    const ans=JSON.parse(execFileSync(process.execPath,[script,...flags,'--id',note],{encoding:'utf8'}));
    assert.equal(ans.checked,2);
    assert.equal(ans.ledgers_with_post_hits,1);
    assert.equal(ans.hits.find(h=>h.ledger===fs.realpathSync(a)).keys.length,1);
    assert.equal(ans.hits.find(h=>h.ledger===fs.realpathSync(b)).alias,1);
  }
  const bad=(...flags)=>spawnSync(process.execPath,[script,...flags,'--id',note],{encoding:'utf8'});
  assert.notEqual(bad('--ledger',a,'--id',note).status,0);
  cfg('r4',path.resolve(dir,'..','other.json'));
  assert.match(bad('--runs',dir).stderr,/outside selected/);
  assert.notEqual(bad('--ledger',a,'--ledger',path.join(dir,'missing')).status,0);
  fs.writeFileSync(a,'{}');
  assert.throws(()=>readLedger(a),/Unsupported ledger/);
});

test('offline timeline keeps chronological evidence, admits an explicit rejection, never rewrites an existing handoff',t=>{
  const {generate}=require('./export-search-timeline.cjs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zaizai-frames-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'ledger.json');
  fs.writeFileSync(path.join(dir,'shot.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
  const item={observed_at:'2026-12-12T02:39:30Z',url:'https://www.instagram.com/p/ABC/?tracking=exclude',
    via:'JP01',observed:'a & b <t>',decision:'cut',timeline:{frame:'shot.png',at:'card',comment:'not read'}};
  const put=sources=>fs.writeFileSync(file,JSON.stringify({sources}));
  put({later:item,earlier:{...item,observed_at:'2026-12-12T09:05:01+08:00'},skipped:{}});
  const r=generate(file,'summary.svg'),doc=fs.readFileSync(r.output,'utf8');
  assert.equal(r.nodes,2);
  assert.ok(doc.includes('09:05')&&doc.indexOf('earlier')<doc.indexOf('later'));
  assert.match(doc,/a &amp; b &lt;t&gt;/);
  assert.doesNotMatch(doc,/tracking|<script/);
  assert.throws(()=>generate(file,'summary.svg'),{code:'EEXIST'});
  assert.throws(()=>generate(file,'../test.svg'),/filename/);
  put({x:{...item,timeline:{...item.timeline,frame:__filename}}});
  assert.throws(()=>generate(file,'another.svg'),/in this run/);
  put({x:{...item,timeline:{...item.timeline,comment:''}}});
  assert.throws(()=>generate(file,'another.svg'),/missing comment/);
  assert.ok(!fs.existsSync(path.join(dir,'another.svg')));
  put({});assert.throws(()=>generate(file,'empty.svg'),/Select evidence/);
});

test('full pool across worker counts, no duplicates or silent omissions',()=>{
  const {plan}=require('./init-comment-search.cjs');
  const pool=fs.readFileSync(path.resolve(__dirname,'../studio/pool/v1.json'),'utf8');
  for(const n of [1,2,3,4,8,100,180]){
    const rows=plan(pool,n);
    assert.equal(new Set(rows.map(r=>r.id)).size,180);
    assert.equal(new Set(rows.map(r=>r.worker)).size,n);
    assert.deepEqual(['中国','日本','韩国'].map(m=>rows.filter(r=>r.market===m).length),[60,60,60]);
  }
  assert.throws(()=>plan(pool,0));
  assert.throws(()=>plan(pool,181));
  assert.throws(()=>plan(JSON.stringify({accounts:JSON.parse(pool).accounts.slice(1)}),4));
});

test('monitor separates allocation, confirmed launch, missing boundary and invalid results',t=>{
 const {collect,render}=require('./monitor.cjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zz-monitor-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const put=(k,x)=>fs.writeFileSync(path.join(dir,k),JSON.stringify(x));
 put('coverage.json',[{worker:2,id:'a',market:'中国'}]);
 assert.match(render(collect(dir)),/子 Agent <b>0/);
 const state=s=>put('agents.ndjson',{worker:2,name:'/root/demo',at:Date.now(),state:s});
 state('start_failed');assert.match(render(collect(dir)),/启动失败<\/em>/);
 const r={id:'a',url:'https://example.org',reason:'test',status:'已核'};
 put('w2.json',[r]);assert.equal(collect(dir)[0].items[0].status,'待核');
 state('failed');assert.match(render(collect(dir)),/执行失败<\/em>/);
 put('w2.json',[r,r]);assert.ok(collect(dir)[0].error);
 put('w2.json',[{...r,boundary:'fixture'}]);assert.equal(collect(dir)[0].items[0].status,'已核');
});
