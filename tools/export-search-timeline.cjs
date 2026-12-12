#!/usr/bin/env node
'use strict';
// Offline handoff. Embed the selected local frames without modifying or publishing the originals.
const fs=require('node:fs'),path=require('node:path');
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function lines(value,units){
  const out=[];let w=0,line='';
  for(const ch of value.replace(/\s+/g,' ').trim()){
    const size=ch.codePointAt(0)<128?1:2;
    if(w+size>units){out.push(line);line='';w=0}
    w+=size;line+=ch;
  }
  if(line)out.push(line);
  return out;
}
function under(dir,name){
  const full=fs.realpathSync(path.resolve(dir,name)),rel=path.relative(dir,full);
  if(path.isAbsolute(rel)||rel==='..'||rel.startsWith('..'+path.sep)||!fs.statSync(full).isFile())
    throw Error('Expected a file in this run: '+name);
  return full;
}
function image(dir,name){
  const data=fs.readFileSync(under(dir,name));
  const kind=data.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':
    data.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg':null;
  if(!kind)throw Error('Expected a JPEG or PNG frame: '+name);
  return 'data:image/'+kind+';base64,'+data.toString('base64');
}
function generate(ledgerPath,outputName){
  const file=fs.realpathSync(ledgerPath),dir=path.dirname(file);
  if(!/^[\w-]+\.svg$/i.test(outputName))throw Error('Choose an unused ASCII filename ending in .svg');
  const ledger=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  const list=Object.entries(ledger.sources||{}).filter(([,s])=>s?.timeline);
  if(!list.length)throw Error('Select evidence or a documented rejection with sources[id].timeline first');
  const rows=list.map(([id,s])=>{
    const {frame,at,comment}=s.timeline;
    for(const [k,v] of Object.entries({frame,at,comment,via:s.via,observed:s.observed,decision:s.decision,url:s.url,observed_at:s.observed_at})){
      if(typeof v!=='string'||!v.trim())throw Error(id+' missing '+k);
    }
    const time=Date.parse(s.observed_at),u=new URL(s.url);
    if(!Number.isFinite(time)||!/(Z|[+-]\d\d:\d\d)$/i.test(s.observed_at))throw Error(id+' needs ISO time with timezone');
    if(u.protocol!=='https:'||u.username||u.password)throw Error(id+' needs a public HTTPS source');
    const label=new Date(time+8*3600e3).toISOString().slice(5,16).replace('T',' ');
    return {time,label,frame,url:u.origin+u.pathname,header:[label,id,s.via,at].join('   /   '),
      parts:[s.observed,comment,s.decision].map(v=>lines(v,57))};
  }).sort((a,b)=>a.time-b.time);
  let y=196;
  const body=[];
  const text=(x,y,t,size=27,color='#173b3b',weight=400)=>
    body.push(`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}">${xml(t)}</text>`);
  text(56,75,'在在　/　原帧、评论与取舍',49,'#123534',700);
  text(58,143,'北京时间　·　'+rows.length+' 个查阅节点　·　点击画面回到原页　·　仅供内部复核',25);
  for(const r of rows){
    const header=lines(r.header,62);
    const height=Math.max(390,104+header.length*38+r.parts.reduce((sum,x)=>sum+x.length*41+18,0));
    body.push(`<rect x="40" y="${y}" width="1320" height="${height}" rx="24" fill="#fff"/>
      <a href="${xml(r.url)}" target="_blank"><image x="65" y="${y+24}" width="308" height="${height-48}" preserveAspectRatio="xMidYMid meet" href="${image(dir,r.frame)}"/></a>`);
    let yy=y+55;
    for(const s of header){text(400,yy,s,25,'#056951',700);yy+=38}
    yy+=12;
    r.parts.forEach((part,i)=>{
      text(400,yy,['实见','反馈','下一步'][i],22,'#557273',700);
      for(const ss of part){text(501,yy,ss,27,i===2?'#006750':'#143636',i===2?700:400);yy+=41}
      yy+=18;
    });
    y+=height+22;
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="${y+28}" viewBox="0 0 1400 ${y+28}" font-family="Microsoft YaHei, PingFang SC, sans-serif"><title>在在 · 搜寻时间线</title><rect width="100%" height="100%" fill="#f3f3ed"/>${body.join('\n')}</svg>\n`;
  const output=path.join(dir,outputName);
  fs.writeFileSync(output,svg,{flag:'wx'});
  return {nodes:rows.length,output};
}
if(require.main===module){
  try{
    if(process.argv.length<3||process.argv.length>4)throw Error('Usage: node tools/export-search-timeline.cjs LEDGER.json [NAME.svg]');
    console.log(JSON.stringify(generate(process.argv[2],process.argv[3]||'timeline.svg')));
  }catch(err){console.error(err.message);process.exitCode=1}
}
module.exports={generate};
