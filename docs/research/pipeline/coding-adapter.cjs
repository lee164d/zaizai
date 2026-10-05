'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const clone = v => JSON.parse(JSON.stringify(v));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function read(file) { const bytes=fs.readFileSync(file); return {file:path.basename(file),sha256:hash(bytes),raw:JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))}; }
function loadCoding(researchDir, requestedPath) {
  if (requestedPath === null) return null;
  const file = requestedPath ? path.resolve(researchDir,requestedPath) : ['comment-coding-latest-summary.json','comment-coding-a-v2.json','comment-coding-a.json'].map(f=>path.join(researchDir,f)).find(f=>fs.existsSync(f));
  if (!file) return null;
  if (!fs.existsSync(file)) throw new Error('Coding attachment missing: '+file);
  const input=read(file),raw=input.raw;
  if(raw.artifactType==='comment-coding-audit-summary') {
    const sources=(raw.sourceArtifacts||[]).filter(s=>/^comment-coding-[a-z0-9-]+\.json$/.test(s.file));
    const batches=sources.map(s=>{const loaded=loadCoding(researchDir,s.file);if(loaded.sha256!==s.sha256)throw new Error('Coding summary source hash mismatch: '+s.file);return loaded;});
    if(!batches.length)throw new Error('Coding summary has no batch inputs');
    return {summary:input,batches};
  }
  if (raw.schemaVersion!==1 || typeof (raw.codingId||raw.batchId)!=='string' || !Array.isArray(raw.records)) throw new Error('Unsupported comment coding schema; preserve input and update adapter explicitly.');
  const codebookFile=['codebook-v2.json','codebook-v1.json'].map(f=>path.join(researchDir,f)).find(f=>fs.existsSync(f) && read(f).raw.codebookId===raw.codebookId);
  input.codebook=codebookFile?read(codebookFile):null;
  return input;
}
function applyCoding(data,input) {
  if (!input) {data.meta.modelCoding={status:'absent'};return;}
  if(input.batches) {
    const originalMethods=data.methods.length,all=[];
    for(const batch of input.batches){applyCoding(data,batch);all.push(data.modelCoding);data.methods.splice(originalMethods);}
    const scope=all[0].scope;
    data.modelCoding={batches:all,summary:clone(input.summary),scope};
    data.meta.modelCoding={status:'merged',file:input.summary.file,sha256:input.summary.sha256,batches:all.map(b=>({file:b.file,codingId:b.raw.codingId||b.raw.batchId,records:b.raw.records.length})),records:all.reduce((n,b)=>n+b.raw.records.length,0),unmatched:all.reduce((n,b)=>n+b.references.filter(r=>r.status==='unmatched').length,0)};
    data.methods.push({id:'model-comment-coding',title:'独立模型评论编码与语境复核',body:scope+'；分批保留不同代码本。新标签未对旧批施测时显示未施测，不能补零；核心、资格/事件定位诊断、面板外横查分别保留分母，诊断不等于身份不明。',sources:[]});
    return;
  }
  const raw=input.raw,seen=new Set();
  if (raw.schemaVersion!==1 || !Array.isArray(raw.records)) throw new Error('Unsupported coding records');
  const references=raw.records.map(r=>{
    if (!r || typeof r.blindId!=='string' || !r.blindId || seen.has(r.blindId)) throw new Error('Missing/duplicate blindId in coding attachment');
    seen.add(r.blindId);
    // Match exact source text plus source position when available. Aliases never join across posts.
    const candidates=data.evidence.filter(e=>e.type==='comment_sample' && e.noteId===r.noteId && e.localAuthorAlias===r.localAuthorAlias && e.rawComment?.text===r.text && (r.contextReview?.sourceOrdinal==null || e.sourceRowOrdinal===r.contextReview.sourceOrdinal));
    return {blindId:r.blindId,evidenceIds:candidates.map(e=>e.id),status:candidates.length===1?'matched':candidates.length?'multiple_observations':'unmatched'};
  });
  data.modelCoding={file:input.file,sha256:input.sha256,raw:clone(raw),codebook:clone(input.codebook),references,
    scope:'独立模型编码记录，不是人工双盲；默认评论窗口不是受众代表样本。别名只在帖内有效，代码描述可见表达，不能证明真实心理、因果、情绪强度或初主升。'};
  data.meta.modelCoding={status:'merged',file:input.file,sha256:input.sha256,codingId:raw.codingId||raw.batchId,records:raw.records.length,unmatched:references.filter(r=>r.status==='unmatched').length};
  data.methods.push({id:'model-comment-coding',title:'独立模型评论编码与语境复核',body:data.modelCoding.scope+'；初码与语境复核并列保留。标签为多选，次数不能相加为人数。原始 codebook 的历史分母原样保留，以本编码批次 coverage 为范围，不外推全平台。',sources:[]});
  const date=raw.contextReviewCompletedAt || raw.createdAt;
  if (typeof date==='string' && Number.isFinite(Date.parse(date))) data.log.push({date,action:'附入模型编码 '+(raw.codingId||raw.batchId),result:raw.records.length+' 条编码记录；解释层附件，不增加原平台观察条数。'});
}
module.exports={loadCoding,applyCoding};
