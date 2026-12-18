'use strict';
const fs=require('node:fs'),path=require('node:path');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const stamp=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
function collect(dir){
 const file=n=>path.join(dir,n), plan=read(file('coverage.json'));
 if(!plan.length||new Set(plan.map(r=>r.id)).size!==plan.length)throw Error('名单为空或重复');
 const audit=file('agents.ndjson'),latest=new Map();
 if(fs.existsSync(audit))for(const line of fs.readFileSync(audit,'utf8').trim().split(/\r?\n/).filter(Boolean)){
  const a=JSON.parse(line); latest.set(a.worker,a);
 }
 const groups=[...new Set(plan.map(x=>x.worker))].map(worker=>{
  const assigned=plan.filter(x=>x.worker===worker),source=file('w'+worker+'.json'),a=latest.get(worker);
  let rows=[],error='',updated='';
  if(fs.existsSync(source))try{
   const data=read(source);
   if(!Array.isArray(data)||new Set(data.map(x=>x.id)).size!==data.length||data.some(x=>!assigned.some(y=>y.id===x.id)))throw Error('重复或越组记录');
   rows=data;updated=stamp(fs.statSync(source).mtime);
  }catch(e){error='回报异常 · '+e.message}
  const items=assigned.map(x=>{
   let r=rows.find(y=>y.id===x.id);
   if(!r)return {...x,status:error?'待核':'未回报'};
   let ok=r.reason&&/^https:\/\//.test(r.url)&&(['截断','受阻'].includes(r.status)||(r.status==='已核'&&r.boundary));
   return {...x,...r,status:ok?r.status:'待核'};
  });
  return {worker,a,items,error,updated};
 });
 return groups;
}
function render(groups){
 const sum=items=>['已核','截断','受阻','待核','未回报'].map(k=>items.filter(i=>i.status===k).length);
 const all=groups.flatMap(g=>g.items),[done,partial,block]=sum(all);
 const launched=new Set(groups.filter(g=>g.a?.name&&g.a.name!='/root'&&['running','completed','paused','failed','interrupted','closed'].includes(g.a.state)).map(g=>g.a.name)).size;
 const labels={running:'运行中',paused:'已暂停',completed:'任务已结束',failed:'执行失败',interrupted:'已中断',closed:'已关闭',start_failed:'启动失败',unknown:'状态未知'};
 return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>在在 · 搜寻实况</title>
<style>body{max-width:930px;margin:4vw auto;padding:0 18px;background:#f4f5f1;color:#163536;font:15px/1.65 system-ui}h1{font-size:24px}small,p{color:#506768}article,header{border-radius:16px;background:white;padding:16px;margin:12px 0}header{background:#123d40;color:white}b{font-size:18px}em{float:right;color:#a24e19;font-style:normal}summary{cursor:pointer}progress{width:100%;accent-color:#168775}a{color:#05645f}li{overflow-wrap:anywhere;padding:5px}span{display:inline-block;margin-right:15px}strong{color:#9c371d}</style>
<h1>在在 · 每日搜寻</h1><header>已确认启动的子 Agent <b>${launched}</b>　主任务单列<br>七日核完 <b>${done} / ${all.length}</b>　截断 ${partial}　受阻 ${block}　待核或未回报 ${all.length-done-partial-block}<br>
${['中国','日本','韩国'].map(m=>{const a=all.filter(x=>x.market===m);return '<span>'+m+' '+sum(a)[0]+'/'+a.length+'</span>'}).join('')}</header>
<small>北京时间 · 平台状态由主任务查询登记，90 秒未更新转待核。进度按逐号回报统计。任务结束不代表七日核完。</small>
${groups.map(({worker,a,items,error,updated})=>{
 const [n,c,b,u,z]=sum(items);
 return `<article><em data-t="${a?.state==='running'?a.at:0}">${a?.state==='running'?'状态待核':labels[a?.state]||'未确认启动'}</em><b>${worker===1?'主任务':'分组 '+worker}　${esc(a?.name)}</b><br><small>${a?stamp(a.at)+' · '+esc(a.note):'尚无平台回报'}</small>
<progress value="${n}" max="${items.length}"></progress>核完 ${n}/${items.length}　截断 ${c}　受阻 ${b}　待核 ${u}　未回报 ${z}<br><strong>${esc(error)}</strong>
<details><summary>逐号依据　<small>${updated?'文件更新 '+updated:'暂无结果文件'}</small></summary><ol>${items.map(x=>'<li>'+x.market+' · <a target="_blank" rel="noreferrer" href="https://www.tiktok.com/@'+encodeURIComponent(x.id)+'">'+esc(x.id)+'</a> '+esc(x.status)+' '+esc(x.reason)+' '+esc(x.boundary)+'</li>').join('')}</ol></details></article>`;
 }).join('')}
<small>快照生成于 ${stamp(Date.now())}。展开时暂停刷新，收起后每 8 秒重读本地快照。</small>
<script>function tick(){for(const e of document.querySelectorAll('em[data-t]')){const t=+e.dataset.t;if(t)e.textContent=Date.now()>=t&&Date.now()-t<90000?'运行中 · 最近核验':'状态待核'}}tick();setInterval(tick,1000);setInterval(()=>{if(!document.querySelector('details[open]'))location.reload()},8000)</script></html>`;
}
function board(dir){
 const file=n=>path.join(dir,n),session=read(file('session.json'));
 const log=fs.existsSync(file('agents.ndjson'))?fs.readFileSync(file('agents.ndjson'),'utf8').trim().split(/\r?\n/).filter(Boolean).map(l=>JSON.parse(l)):[];
 const profiles=fs.existsSync(file('profiles.json'))?read(file('profiles.json')):{};
 const model={groups:collect(dir),log,profiles,report:fs.existsSync(file("本轮复核.html")),phase:session.state,at:Date.parse(session.window?.start_utc||session.created_at_utc)};
 return fs.readFileSync(path.join(__dirname,'board.html'),'utf8').replace('__BOARD_DATA__',()=>JSON.stringify(model).replaceAll('<','\\u003c'));
}
if(require.main===module){
 const [dir,cmd,...args]=process.argv.slice(2);
 if(cmd==='record'){
  const [w,name,state,...note]=args;
  if(!note.length||!['running','completed','failed','interrupted','closed','start_failed','unknown','paused'].includes(state)||!collect(dir).some(g=>g.worker===+w))throw Error('Check status and evidence');
  fs.appendFileSync(path.join(dir,'agents.ndjson'),JSON.stringify({at:Date.now(),worker:+w,name,state,note:note.join(' ')})+'\n');
 }
 function refresh(){
  const dest=path.join(dir,'实况.html');
  let html;
  try{html=render(collect(dir))}catch(e){html='<meta charset=utf-8><h1>数据异常，状态未知</h1>'+esc(e.message)}
  const tmp=dest+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,html);fs.renameSync(tmp,dest);
  const out=path.join(dir,'账号观察台.html');
  let page;
  try{page=board(dir)}catch(e){page='<meta charset=utf-8><h1>状态未知</h1>'+esc(e.message)}
  fs.writeFileSync(tmp,page);fs.renameSync(tmp,out);
 }
 refresh();
 if(cmd==='watch'){const id=setInterval(refresh,5000);setTimeout(()=>clearInterval(id),3600000)}
}
module.exports={collect,render,board};
