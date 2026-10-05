'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Core=require('./paths.cjs').Core;
const clone=v=>JSON.parse(JSON.stringify(v));
function readOptional(dir,file){const target=path.join(dir,file);if(!fs.existsSync(target))return null;const bytes=fs.readFileSync(target),raw=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));if(raw.schemaVersion!==1)throw new Error(file+': unsupported schema');return {file,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),raw};}
function applyResearchAttachments(data,dir,options={}){
 if(options.researchAttachments===null)return;
 const search=readOptional(dir,'crosscheck-flashstep-search.json'),anchor=readOptional(dir,'event-anchor-audit.json');
 data.researchAttachments={};
 if(search){
  const r=search.raw;if(!Array.isArray(r.results)||!Core.safeUrl(r.sourceUrl))throw new Error('Crosscheck search needs results and safe source URL');
  data.researchAttachments.search=search;
  for(const row of r.results){
   const links=Array.isArray(row.links)?row.links:[],note=links.find(l=>/\/search_result\/[a-z0-9]+\?/i.test(l.href))||links.find(l=>/\/explore\/[a-z0-9]+/i.test(l.href)),noteId=note?.href.match(/\/(?:search_result|explore)\/([a-z0-9]+)/i)?.[1]||null;
   data.evidence.push({id:'crosscheck-search:'+r.id+':'+row.ordinal,type:noteId?'search_card':'search_suggestion',kind:'observation',platform:'xiaohongshu',accountId:null,title:'横查搜索第 '+row.ordinal+' 位'+(noteId?' · 卡片':' · 建议模块'),noteId,sourceRowOrdinal:row.ordinal,url:note?.href||r.sourceUrl,observedAt:r.observedAt,publishedAt:null,text:row.text||'',scope:r.scope,status:'reading_insufficient',scopeLimited:true,outsideCore:true,rawSearchRow:clone(row)});
  }
  data.log.push({date:r.observedAt,action:'附入默认搜索横查窗口',result:r.results.length+' 个结果位按原顺序保留；建议模块不计为笔记，结果不是随机市场样本。'});
 }
 if(anchor){
  const r=anchor.raw;if(!Array.isArray(r.events)||!Array.isArray(r.sources))throw new Error('Anchor audit requires events and sources');data.researchAttachments.anchor=anchor;
  for(const s of r.sources)data.sources.push({id:'anchor-source:'+s.id,title:s.title,url:s.url,date:s.publishedAtRaw,note:Core.text({读取时间:s.retrievedAt,实际可支持:s.supportedFacts,限制:s.scopeLimit}),rawSource:clone(s)});
  for(const e of r.events){
   const matching=data.accounts.filter(a=>a.panelMembership?.some(m=>m.slotId===e.slotId));if(matching.length>1)throw new Error('Ambiguous anchor slot');
   data.evidence.push({id:'event-anchor:'+e.id,type:'event_anchor',kind:'interpretation',platform:'xiaohongshu',accountId:matching[0]?.uid||null,title:'事件日期核查 · '+e.slotId,noteId:e.noteId,url:e.sourceUrl,observedAt:r.observedAt,text:e.strongestSupported,observation:'依据已读取的官方来源核对日期；支持范围及限制逐项保留。',interpretation:e.decision,scope:r.roleScope+'；仅外部事件日期/指代核查，不证明传播或情绪因果。',status:'reading_insufficient',scopeLimited:true,rawAnchor:clone(e),officialSourceRefs:(e.officialSourceRefs||[]).map(x=>'anchor-source:'+x)});
  }
  data.log.push({date:r.observedAt,action:'附入官方事件锚点核查',result:r.events.length+' 项日期/指代审计，不能把帖子编辑日期当作事件发生或初升时间。'});
 }
}
function applyCandidates(data,dir,requestedPath){
 if(requestedPath===null){data.meta.eventCandidates={status:'absent'};return;}
 const input=readOptional(dir,requestedPath||'event-candidates.json');if(!input){data.meta.eventCandidates={status:'absent'};return;}
 const raw=input.raw;if(!Array.isArray(raw.candidates))throw new Error('Event candidates must contain candidates array');
 const seen=new Set();
 for(const c of raw.candidates){
  if(!c||typeof c.id!=='string'||!c.id||seen.has(c.id)||typeof c.title!=='string')throw new Error('Invalid candidate ID/title');seen.add(c.id);
  const evidenceIds=new Set(c.evidenceIds||[]),accountIds=new Set(c.accountIds||[]),unresolvedNotes=[];
  for(const slot of c.slotIds||[]){const accounts=data.accounts.filter(a=>a.panelMembership?.some(m=>m.slotId===slot));if(accounts.length!==1)throw new Error('Candidate slot mismatch: '+slot);accountIds.add(accounts[0].uid);}
  for(const noteId of c.noteIds||[]){
   const deep=data.evidence.filter(e=>e.noteId===noteId&&e.type==='post_sample'),cards=data.evidence.filter(e=>e.noteId===noteId&&e.type==='post_card'),found=deep.length?deep:cards;
   if(!found.length)unresolvedNotes.push(noteId);found.forEach(e=>{evidenceIds.add(e.id);if(e.accountId)accountIds.add(e.accountId);});
   data.evidence.filter(e=>e.noteId===noteId&&e.type==='event_anchor').forEach(e=>evidenceIds.add(e.id));
  }
  data.events.push({...clone(c),accountIds:[...accountIds],evidenceIds:[...evidenceIds],candidateScope:raw.scope,sourceFile:input.file,sourceHash:input.sha256,rawCandidate:clone(c),unresolvedNoteIds:unresolvedNotes});
 }
 data.eventCandidateSource=input;data.meta.eventCandidates={status:'merged',file:input.file,sha256:input.sha256,records:raw.candidates.length,scope:raw.scope};
 data.methods.push({id:'candidate-verification-queue',title:'候选是核查队列，非初升排行榜',body:raw.scope,sources:[]});
 data.log.push({date:raw.observedAt,action:'保存候选核查队列',result:raw.candidates.length+' 条研究命题；不由界面自动判定初升或情绪强度。'});
}
module.exports={readOptional,applyResearchAttachments,applyCandidates};
