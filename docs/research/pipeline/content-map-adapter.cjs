'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const clone=v=>JSON.parse(JSON.stringify(v));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function loadContentMap(researchDir,requestedPath){
 if(requestedPath===null)return null;
 const file=requestedPath?path.resolve(researchDir,requestedPath):['card-map-v2.json','card-map-v1.json'].map(f=>path.join(researchDir,f)).find(f=>fs.existsSync(f));
 if(!file)return null;
 const bytes=fs.readFileSync(file),raw=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 if(raw.schemaVersion!==1||raw.artifactType!=='title-only-content-observation-matrix'||!Array.isArray(raw.records)||!Array.isArray(raw.accountSummaries))throw new Error('Unsupported content map schema');
 const sources=raw.sources||(raw.source?[raw.source]:[]),sourceChecks=sources.map(s=>{
   const name=path.basename(s.path||s.file||'');if(!/^[a-z0-9_-]+\.json$/i.test(name))throw new Error('Unsupported content map source path');
   const actual=hash(fs.readFileSync(path.join(researchDir,name)));if(actual!==s.sha256)throw new Error('Content map source hash mismatch: '+name);
   return {file:name,sha256:actual,status:'matched'};
 });
 return {file:path.basename(file),sha256:hash(bytes),raw,sourceChecks};
}
function applyContentMap(data,input){
 if(!input){data.meta.contentMap={status:'absent'};return;}
 const raw=input.raw,seen=new Set();
 const links=raw.records.map(r=>{
   if(!r||typeof r.recordId!=='string'||seen.has(r.recordId))throw new Error('Missing/duplicate content-map recordId');seen.add(r.recordId);
   const summary=raw.accountSummaries.find(s=>s.slotId===r.slotId);
   const accounts=data.accounts.filter(a=>a.publicId===summary?.publicId&&a.panelMembership?.some(m=>m.slotId===r.slotId));
   if(accounts.length!==1)throw new Error('Content map account mismatch: '+r.slotId);
   const a=accounts[0],ev=data.evidence.filter(e=>e.type==='post_card'&&e.accountId===a.uid&&e.noteId===r.noteId&&e.sourceRowOrdinal===r.sourceOrdinal&&e.rawPost?.title===r.title&&e.observedAt===r.accountObservedAt&&data.evidence.find(p=>p.id===e.parentEvidenceId)?.rawObservation?.slotId===r.slotId);
   if(!ev.length)throw new Error('Content map source card cannot be matched exactly: '+r.recordId);
   return {recordId:r.recordId,accountId:a.uid,evidenceIds:ev.map(e=>e.id),status:ev.length===1?'matched':'multiple_observations'};
 });
 data.contentMap={file:input.file,sha256:input.sha256,raw:clone(raw),sourceChecks:clone(input.sourceChecks),links};
 data.meta.contentMap={status:'merged',file:input.file,sha256:input.sha256,version:raw.version,records:raw.records.length,slots:raw.accountSummaries.length};
 data.methods.push({id:'title-content-map',title:'标题级内容对象矩阵',body:'标题原文 → 临时多标签对象族 → 本矩阵账号共同与不同对象。明确同词、近义归一与宽对象族分层，不推断同一次事件、视频动作、受众情绪或初主升。保留未知、日期缺失与空槽；不新增原平台证据数量。',sources:[]});
 if(raw.createdAt)data.log.push({date:raw.createdAt,action:'附入标题级内容矩阵 '+raw.version,result:raw.records.length+' 张已读卡片的解释层；不是热度或情绪排行。'});
}
module.exports={loadContentMap,applyContentMap};
