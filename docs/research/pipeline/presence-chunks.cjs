'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const CHUNK_BYTES=200000;
const escapeInline=x=>x.replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
function chunksFor(data){
  const json=JSON.stringify(data),chunks=[];let current='',bytes=0;
  for(const char of json){const size=Buffer.byteLength(char);if(bytes+size>CHUNK_BYTES){chunks.push(current);current='';bytes=0;}current+=char;bytes+=size;}
  if(current)chunks.push(current);
  const files=[{name:'presence-data.js',code:'/* Independent presence data; generated chunks must load in order. */\nwindow.RESEARCH_PRESENCE_JSON_CHUNKS = [];\n'}];
  chunks.forEach((chunk,i)=>files.push({name:'presence-data-'+String(i+1).padStart(3,'0')+'.js',code:'window.RESEARCH_PRESENCE_JSON_CHUNKS.push('+escapeInline(JSON.stringify(chunk))+');\n'}));
  files.push({name:'presence-data-final.js',code:'window.RESEARCH_PRESENCE_DATA = JSON.parse(window.RESEARCH_PRESENCE_JSON_CHUNKS.join(""));\ndelete window.RESEARCH_PRESENCE_JSON_CHUNKS;\n'});
  for(const f of files){if(Buffer.byteLength(JSON.stringify({repository_full_name:'lee164d/zaizai',content:f.code,encoding:'utf-8'}))>=900000)throw Error('Presence chunk exceeds conservative upload bound: '+f.name);new vm.Script(f.code);}
  const ctx={window:{}};files.forEach(f=>vm.runInNewContext(f.code,ctx));assert.equal(JSON.stringify(ctx.window.RESEARCH_PRESENCE_DATA),json);
  return files;
}
function writeChunks(data,out){
  const files=chunksFor(data);files.forEach(f=>fs.writeFileSync(path.join(out,f.name),f.code,'utf8'));
  fs.writeFileSync(path.join(out,'presence-chunks.json'),JSON.stringify({schemaVersion:1,encoding:'ordered_classic_scripts',files:files.map(f=>f.name),scope:'Lossless transport chunks; order does not change research data.'},null,2)+'\n');
  const indexPath=path.join(out,'index.html');
  if(fs.existsSync(indexPath)){
    const original=fs.readFileSync(indexPath,'utf8');
    if(!original.includes('<script defer src="./presence-data.js"></script>'))throw Error('Presence bootstrap script missing in index.html');
    const clean=original.replace(/^[ \t]*<script defer src="\.\/presence-data-(?:\d+|final)\.js"><\/script>\r?\n/gm,'');
    const tags=files.map(f=>'<script defer src="./'+f.name+'"></script>').join('\n  ');
    fs.writeFileSync(indexPath,clean.replace('<script defer src="./presence-data.js"></script>',()=>tags),'utf8');
  }
  return files.map(f=>f.name);
}
module.exports={CHUNK_BYTES,chunksFor,writeChunks};
