'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {site,research}=require('./paths.cjs');
const P=require(path.join(site,'presence-core.js'));
const defaultDir=path.resolve(path.dirname(research),'account-presence-2026-10-05');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function read(file){const bytes=fs.readFileSync(file);return {sha256:hash(bytes),raw:JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))};}
function coverageEntries(scope){const c=scope?.commentCoverageAudit;if(!c)return [];if(Array.isArray(c.windows)){const {windows,...common}=c;return windows.map(w=>({...common,...w}));}return [c];}
function normalizeSource(source){
  const raw=source.raw;
  if(raw.schemaVersion===1&&Array.isArray(raw.observations))return raw.observations.map(o=>({...o,sourceFile:source.file,sourceHash:source.sha256}));
  if(raw.schemaVersion===1&&raw.slotId&&raw.publicId&&raw.profileScreen){
    const cards=raw.profileScreen.visibleCards||[],posts=raw.postReadings||[];
    const allRead=Array.isArray(raw.profileScreen.visibleCards)&&cards.every(c=>posts.some(p=>p.screenOrdinal===c.screenOrdinal&&p.status==='read'&&Array.isArray(p.comments)&&(p.comments.length===10||typeof p.shortfallReason==='string'&&p.shortfallReason.trim())));
    const normalized={
      id:raw.batchId,manifestOrdinal:raw.ordinal,slotId:raw.slotId,platform:'xiaohongshu',publicId:raw.publicId,name:raw.name,
      observedAt:raw.completedAt||raw.profileScreen.observedAt||raw.startedAt,startedAt:raw.startedAt,completedAt:raw.completedAt||null,
      profileUrl:raw.profileScreen.sourceUrl,
      status:raw.status==='inaccessible'?'inaccessible':raw.completedAt&&Array.isArray(raw.profileScreen.visibleCards)&&cards.length===0?'no_visible_posts':raw.completedAt&&allRead&&typeof raw.accountAudienceSummary==='string'&&raw.accountAudienceSummary.trim()?'complete':'partial',
      profileScreen:{...raw.profileScreen,visibleCards:cards.map(c=>({...c,titleRaw:c.title,titleScope:'dom_text_visibility_unverified',coverObservation:c.coverDescription,coverReadStatus:c.coverDescription?'collector_visual_description':'unrecorded',visualEvidenceRef:c.visualEvidenceRef??raw.profileScreen.visualEvidenceRef??null}))},
      postReadings:posts.map(p=>({screenOrdinal:p.screenOrdinal,noteId:p.noteId,url:p.sourceUrl,observedAt:p.observedAt,titleRaw:p.title,status:p.status,commentTotalRaw:p.commentTotalRaw,
        commentWindow:{order:'platform_default',requestedTopLevelLimit:10,includesAuthorTopLevel:true,observedTopLevelCount:Array.isArray(p.comments)?p.comments.length:null,
          endReason:Array.isArray(p.comments)&&p.comments.length===10?'limit_reached':p.shortfallReason?'recorded_shortfall':'not_completed',shortfallReason:p.shortfallReason||null,
          repliesScope:'只把原记录 comments 数组计为默认顶层窗口；自动加载的回复或 endText 尾部文字不计入，未作解释。',
          comments:Array.isArray(p.comments)?p.comments.map(c=>({...c,sourceOrdinal:c.ordinal,localAuthorAlias:'本帖评论'+String(c.ordinal).padStart(2,'0'),parentScope:true,parentScopeSource:'本批次采集者约定：comments 数组为默认前10顶层评论；不从endText生成评论'})):null}})),
      accountAudienceSummary:raw.accountAudienceSummary||'',summaryEvidence:raw.summaryEvidence||null,
      limitations:['已访问并记录与评论窗口完整性分开；少于10条的初始窗口若未明确无评论，终点保持未知，不表示完整观看作品或受众画像已核验。','图片/emoji只记录存在，不据标记补写其含义。'],
      sourceFile:source.file,sourceHash:source.sha256
    };if(normalized.status==='complete'&&P.completionGaps(normalized).length)normalized.status='partial';return [normalized];
  }
  throw new Error(source.file+': 实际采集格式尚未适配；保留原文件，不静默忽略或填造读取。');
}
function applySummaryOverrides(data,auditSource){
  if(!auditSource)return {status:'absent',applied:0};
  const raw=auditSource.raw,fail=message=>{throw new Error('总结审计修订拒绝应用：'+message);};
  if(raw.schemaVersion!==1||!Array.isArray(raw.sources)||!Array.isArray(raw.overrides)||typeof raw.revisionId!=='string')fail('结构无效');
  const sourceMap=new Map();
  for(const s of raw.sources){if(sourceMap.has(s.file))fail('重复来源 '+s.file);const original=data.sourceFiles.find(x=>x.file===s.file);if(!original||original.sha256!==s.sha256)fail('来源SHA不匹配 '+s.file);sourceMap.set(s.file,s.sha256);}
  const pending=[],seen=new Set();
  for(const revision of raw.overrides){
    const scope=revision.evidenceScope||{},sourceHash=sourceMap.get(scope.sourceFile);
    if(!sourceHash||sourceHash!==scope.sourceHash)fail('修订范围SHA不匹配 '+revision.slotId);
    const account=data.manifest.accounts.find(a=>a.ordinal===revision.ordinal&&a.slotId===revision.slotId&&a.publicId===revision.publicId);
    if(!account)fail('清单身份不匹配 '+revision.slotId);
    const matches=data.observations.filter(o=>o.manifestOrdinal===revision.ordinal&&o.slotId===revision.slotId&&o.publicId===revision.publicId&&o.sourceFile===scope.sourceFile&&o.sourceHash===scope.sourceHash);
    if(matches.length!==1)fail('必须唯一匹配对应来源观测，不能套用后续重访 '+revision.slotId);
    if(typeof revision.accountAudienceSummary!=='string'||!revision.accountAudienceSummary.trim())fail('审计单句为空 '+revision.slotId);
    const target=matches[0];if(seen.has(target.id))fail('同一观测有重复修订 '+target.id);seen.add(target.id);
    const cardCount=(target.profileScreen?.visibleCards||[]).length,postCount=(target.postReadings||[]).length,commentCount=(target.postReadings||[]).reduce((n,p)=>n+(p.commentWindow?.comments||[]).length,0);
    if(scope.screenCardCount!==cardCount||scope.postWindowCount!==postCount||scope.topLevelCommentRecords!==commentCount)fail('审计范围计数与原观测不符 '+revision.slotId);
    for(const c of coverageEntries(scope)){const p=target.postReadings.find(p=>p.noteId===c.noteId&&p.screenOrdinal===c.screenOrdinal);if(!p||p.commentWindow.comments.length!==c.observedCommentRecords||c.targetCommentPositions!==10)fail('评论窗口审计不匹配 '+revision.slotId);}
    pending.push({target,revision});
  }
  // Apply atomically only after every identity, source hash and scope passes.
  for(const {target,revision}of pending){
    target.accountAudienceSummaryOriginal=target.accountAudienceSummary;
    target.accountAudienceSummary=revision.accountAudienceSummary;
    target.accountAudienceSummaryAudit={revisionId:revision.revisionId||raw.revisionId,auditedAt:revision.auditedAt||raw.createdAt,auditSourceFile:auditSource.file,auditSourceHash:auditSource.sha256,
      auditReason:revision.auditReason||null,evidenceScope:JSON.parse(JSON.stringify(revision.evidenceScope)),sourceFile:target.sourceFile,sourceHash:target.sourceHash};
    for(const coverage of coverageEntries(revision.evidenceScope)){const p=target.postReadings.find(p=>p.noteId===coverage.noteId&&p.screenOrdinal===coverage.screenOrdinal);p.commentWindow.coverageReview=JSON.parse(JSON.stringify(coverage));}
    if(target.status==='complete'&&P.completionGaps(target).length)target.status='partial';
  }
  data.summaryAuditSource=JSON.parse(JSON.stringify(auditSource));
  return {status:'applied',applied:pending.length,file:auditSource.file,sha256:auditSource.sha256,revisionId:raw.revisionId,auditedAt:raw.createdAt,updatedAt:raw.updatedAt||null,appliedRevisions:[...new Set(pending.map(({revision})=>revision.revisionId||raw.revisionId))],scope:'逐条优先采用entry revisionId/auditedAt，旧条目回退顶层默认；审计时间独立于原平台读取时间，仅作用于身份与来源SHA完全匹配的观测。'};
}
function buildPresence(dir=defaultDir){
  const manifest=read(path.join(dir,'manifest.json'));
  P.validateManifest(manifest.raw);
  const rawDir=path.join(dir,'raw');
  const sourceFiles=fs.existsSync(rawDir)?fs.readdirSync(rawDir).filter(f=>/^presence-[a-z0-9_-]+\.json$/.test(f)).sort().map(file=>({file:'raw/'+file,...read(path.join(rawDir,file))})):[];
  const observations=sourceFiles.flatMap(normalizeSource);
  const viewportVariants=new Map();for(const o of observations){const v=o.profileScreen?.viewport||{},key=JSON.stringify({width:v.width??null,height:v.height??null,contentTop:v.contentTop??null,contentBottom:v.contentBottom??null});const entry=viewportVariants.get(key)||{...JSON.parse(key),observationRecords:0};entry.observationRecords++;viewportVariants.set(key,entry);}
  const data={schemaVersion:1,kind:'account_presence_batch',batchId:manifest.raw.manifestId,manifest:manifest.raw,manifestHash:manifest.sha256,observations,sourceFiles,
    readingProtocol:{initialViewportContract:{width:807,height:811},actualViewportSource:'逐账号profileScreen.viewport为实际记录；初始约定不覆盖后来实际值。',observedViewportVariants:[...viewportVariants.values()],contentRegionContract:{top:72,bottom:765},profileScroll:false,includesPinned:true,includesPartiallyVisibleCards:true,commentOrder:'platform_default',topLevelLimitPerPost:10,scope:'当次主页一屏实际可见封面与标题，含置顶及部分露出卡；不为补卡而调大视口或滚动。不深化作品，不跳读账号。每帖默认前10条顶层评论，回复不计入。',comparability:'实际视口存在差异，首屏卡数不能直接比较账号内容丰盛度、活跃度或表现。'},
    observedThrough:observations.map(o=>o.observedAt).filter(Boolean).sort().at(-1)||null};
  const auditFile='audited-summary-overrides.json',auditPath=path.join(dir,auditFile);
  const summaryAudit=applySummaryOverrides(data,fs.existsSync(auditPath)?{file:auditFile,...read(auditPath)}:null);
  const checked=P.validateData(data);return {data,report:{...P.stats(data),commentWindowCoverage:P.windowStats(data),completionDefinition:'started表示有本轮访问记录；complete只表示首屏对应窗口均达到10条或页面明确无评论，非全体评论/作品/受众已核。partial仍是已访问，包含不足10条且终点未知的窗口。',summaryAudit,warnings:checked.warnings}};
}
function writePresence(result,out=site){
  const json=JSON.stringify(result.data,null,2)+'\n';if(Buffer.byteLength(json)>P.MAX_BYTES)throw new Error('本轮账号感知数据超过8MB独立导入上限，须先拆分批次。');
  fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'presence-snapshot.json'),json,'utf8');
  require('./presence-chunks.cjs').writeChunks(result.data,out);
  fs.writeFileSync(path.join(out,'presence-build-report.json'),JSON.stringify(result.report,null,2)+'\n','utf8');
}
if(require.main===module){try{const args=process.argv.slice(2);let dir=defaultDir,out=site;while(args.length){const flag=args.shift(),value=args.shift();if(!value)throw new Error('Missing '+flag);if(flag==='--presence-dir')dir=path.resolve(value);else if(flag==='--output-dir')out=path.resolve(value);else throw new Error('Unknown '+flag);}const result=buildPresence(dir);writePresence(result,out);console.log(JSON.stringify(result.report,null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={buildPresence,normalizeSource,applySummaryOverrides,writePresence};
