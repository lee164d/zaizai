#!/usr/bin/env node
'use strict';
// Local setup only: no browser, network, scheduling, reference copying or resume.
const fs=require('node:fs'),path=require('node:path');
function plan(markdown,workers){
  if(!Number.isSafeInteger(workers)||workers<1)throw Error('Invalid worker count');
  const rows=[],seen=new Set();
  for(const [,market,count,body] of markdown.matchAll(/^## (中国|日本|韩国) · (\d+)\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)){
    const ids=[...body.matchAll(/^\| \[.*?\]\(https:\/\/www\.tiktok\.com\/@([\w.]+)\)/gm)].map(m=>m[1]);
    if(!ids.length||ids.length!==Number(count))throw Error('Check roster '+market);
    for(const id of ids){
      if(seen.has(id.toLowerCase()))throw Error('Duplicate '+id);
      seen.add(id.toLowerCase());
      rows.push({market,id,worker:1+rows.length%workers,status:'pending'});
    }
  }
  if(new Set(rows.map(r=>r.market)).size!==3||rows.length!==markdown.split(/^\| \[/m).length-1)throw Error('Incomplete roster');
  return rows;
}
function initialize(projectRoot,runName,workers=1){
  if(runName!==undefined && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(runName))throw Error('Use a short run ID, e.g. 20261212-xhs-01');
  const root=path.resolve(projectRoot),scan=path.join(root,'outputs',runName?'search-'+runName:'search-default');
  if(runName&&fs.existsSync(scan))throw Error('Existing run preserved. Resume explicitly or choose a fresh run ID.');
  const configPath=path.join(scan,'search-current.json');
  if(fs.existsSync(configPath))throw Error('Existing search-current.json preserved; read and migrate it explicitly.');
  const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,''));
  const defaults=read('config/comment-search-defaults.json');
  const required=['AGENTS.md','docs/research/pro-pool.md','README.md','CHARACTER_BIBLE.md','.agents/skills/zaizai-comment-core-search/SKILL.md'];
  for(const p of required)if(!fs.statSync(path.join(root,p),{throwIfNoEntry:false})?.isFile())throw Error('Missing repository input: '+p);
  const run=runName?scan:path.join(scan,'session-not-started'),at=new Date().toISOString();
  const paths={qa:path.join(root,'AGENTS.md'),ledger:path.join(scan,runName?'ledger.json':'ledger.json'),continuation:path.join(scan,runName?'continuation.md':'continuation.md'),active_session:path.join(run,'session.json'),library:path.join(scan,'comment-core-library.json'),market:path.join(root,'docs/research/pro-pool.md'),search_module:path.join(root,'README.md'),test_card:path.join(root,'CHARACTER_BIBLE.md')};
  paths.coverage=path.join(scan,'coverage.json');
  const files={
    [paths.coverage]:plan(fs.readFileSync(paths.market,'utf8'),workers),
    [paths.ledger]:{cycles:[],sources:{},boundary:'Fresh local ledger; no previous observations imported.'},
    [paths.library]:{schema_version:'zaizai-comment-core-library-v1',posts:[],cores:[],boundary:'No observed posts, likes or promoted cores yet.'},
    [paths.active_session]:{state:'paused_not_started',window:{start_utc:null,end_utc:null},instruction_revision:defaults.instruction_revision,search_module_version:defaults.search_module_version,actual_completed:false,active_test:null,latest_completed_test:null,latest_notified_test:null,created_at_utc:at},
    [paths.continuation]:'# 尚未开工\n\n先读README、完整 Skill 及本轮授权，再建立有效窗口。\n',
    [configPath]:{...defaults,phase:'paused_not_started',project_root:root,paths,skill_path:path.join(root,'.agents/skills/zaizai-comment-core-search/SKILL.md'),window:{start_utc:null,end_utc:null},external_action_authorization:{follow_suitable_accounts:false,like_suitable_stored_posts:false,like_selected_relevant_evidence_comments:false,preserve_already_liked:true,verify_and_log_state:true,comment_follow_message_repost_upload_spend:false},owned_browser:null,pending:['等待用户明确本轮授权和窗口；绑定实际可见IAB及只读角色参考后再执行。'],created_at_utc:at}
  };
  for(const p of Object.keys(files))if(fs.existsSync(p))throw Error('Existing state preserved: '+p);
  for(const [p,value]of Object.entries(files)){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n',{flag:'wx'});}
  return{config_path:configPath,phase:'paused_not_started',files_created:Object.keys(files).length,automatic_resume:false};
}
module.exports={initialize,plan};
if(require.main===module){
  try{
    const argv=process.argv.slice(2);
    const named=argv[0]==='--run';
    if(named ? !(argv.length===2||(argv.length===4&&argv[2]==='--workers')) : argv.length>1||argv[0]?.startsWith('--')) throw Error('Usage: node tools/init-comment-search.cjs [PROJECT_ROOT | --run RUN_ID [--workers N]]');
    const root=path.resolve(__dirname,'..');
    console.log(JSON.stringify(initialize(named?root:argv[0]||root,named?argv[1]:undefined,argv.length===4?Number(argv[3]):1),null,2));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
