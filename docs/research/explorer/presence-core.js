/* Independent account-presence batch. No provider/old-study statistics are merged. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ResearchPresenceCore=api;})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const MAX_BYTES=8*1024*1024;
  const STATUSES=['complete','partial','inaccessible','no_visible_posts'];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const list=x=>Array.isArray(x)?x:[];
  const assert=(ok,message)=>{if(!ok)throw new Error(message);};
  function inspect(x,depth=0){
    assert(depth<=18,'账号感知数据嵌套过深。');
    if(typeof x==='string')assert(x.length<=100000,'单段文字超过10万字符。');
    if(typeof x==='number')assert(Number.isFinite(x),'数字必须有限。');
    if(x&&typeof x==='object')for(const[k,v]of Object.entries(x)){assert(!['__proto__','constructor','prototype'].includes(k),'不支持危险字段：'+k);inspect(v,depth+1);}
  }
  function validateManifest(m){
    assert(plain(m)&&m.schemaVersion===1&&typeof m.manifestId==='string','缺少有效固定清单。');
    assert(Array.isArray(m.accounts)&&m.accounts.length===48,'本轮固定清单必须保留48槽。');
    const ids=new Set(),slots=new Set();
    m.accounts.forEach((a,i)=>{
      assert(a.ordinal===i+1,'清单顺序不能更改。');
      assert(a.slotId===(i<24?'XHS-':'XHS-E')+String(i%24+1).padStart(2,'0'),'清单槽位顺序不符。');
      assert(a.platform==='xiaohongshu'&&typeof a.publicId==='string'&&a.publicId,'清单平台或稳定ID无效。');
      assert(!ids.has(a.publicId)&&!slots.has(a.slotId),'固定清单含重复身份。');ids.add(a.publicId);slots.add(a.slotId);
    });return m;
  }
  function validateData(d){
    assert(plain(d)&&d.schemaVersion===1,'账号感知数据 schemaVersion 必须为1。');inspect(d);
    validateManifest(d.manifest);assert(Array.isArray(d.observations),'observations 必须是数组，可为空。');
    const ids=new Set(),warnings=[];
    d.observations.forEach(o=>{
      assert(plain(o)&&typeof o.id==='string'&&o.id,'读取记录必须有独立id。');assert(!ids.has(o.id),'读取id重复：'+o.id);ids.add(o.id);
      const a=d.manifest.accounts.find(a=>a.slotId===o.slotId);
      assert(a&&o.publicId===a.publicId&&o.platform===a.platform,'读取与清单身份不匹配：'+o.id);
      if(o.manifestOrdinal!=null)assert(o.manifestOrdinal===a.ordinal,'读取固定序号不匹配：'+o.id);
      assert(STATUSES.includes(o.status),'读取状态必须明确：'+o.id);
      if(o.accountAudienceSummaryAudit){const audit=o.accountAudienceSummaryAudit;assert(typeof o.accountAudienceSummaryOriginal==='string','审计修订必须保留原句。');assert(audit.sourceFile===o.sourceFile&&audit.sourceHash===o.sourceHash,'审计修订与观测来源不匹配。');assert(audit.evidenceScope?.sourceHash===o.sourceHash,'审计范围SHA与观测不匹配。');}
      const cards=list(o.profileScreen?.visibleCards),seenCards=new Set();
      cards.forEach(c=>{assert(Number.isInteger(c.screenOrdinal)&&c.screenOrdinal>0,'卡片须有当屏序号。');assert(!seenCards.has(c.screenOrdinal),'当屏卡片序号重复。');seenCards.add(c.screenOrdinal);});
      const seenPosts=new Set();
      list(o.postReadings).forEach(p=>{
        assert(seenCards.has(p.screenOrdinal),'帖文读取未关联当前屏卡片。');assert(!seenPosts.has(p.screenOrdinal),'同次读取内帖文重复。');seenPosts.add(p.screenOrdinal);
        const card=cards.find(c=>c.screenOrdinal===p.screenOrdinal);if(card.noteId&&p.noteId)assert(card.noteId===p.noteId,'卡片与帖文noteId不符。');
        const w=p.commentWindow||{},comments=list(w.comments),orders=new Set();assert(comments.length<=10,'本轮每帖最多记录默认前10条顶层评论。');
        comments.forEach(c=>{assert(c.parentScope===true,'本轮不得把回复计入顶层评论。');assert(Number.isInteger(c.sourceOrdinal)&&c.sourceOrdinal>=1&&c.sourceOrdinal<=10&&!orders.has(c.sourceOrdinal),'评论原始序号无效或重复。');orders.add(c.sourceOrdinal);});
        if(w.observedTopLevelCount!=null)assert(w.observedTopLevelCount===comments.length,'评论声明数与实际条数不一致。');
        if(w.order&&w.order!=='platform_default')warnings.push(o.id+' 的评论排序不是平台默认。');
      });
      if(o.status==='complete'&&completionGaps(o).length)warnings.push(o.id+' 标完成但仍有缺口；界面按部分读取展示：'+completionGaps(o).join('、'));
    });return {data:d,warnings};
  }
  function summarySentence(o){const s=o?.accountAudienceSummary;return typeof s==='string'?s:typeof s?.sentence==='string'?s.sentence:'';}
  function commentCoverage(post){
    const w=post?.commentWindow||{},comments=w.comments;
    if(!Array.isArray(comments))return {status:'unrecorded',observed:null,target:10,label:'评论数组未记录，范围未知'};
    if(w.coverageReview?.completeness==='unknown')return {status:'shortfall_unknown',observed:comments.length,target:10,label:'已访问并记录；不足10条，窗口终点未知',reason:w.coverageReview.reason};
    if(comments.length===10)return {status:'target_reached',observed:10,target:10,label:'已记录默认前10条位置；不代表全体评论'};
    if(comments.length===0&&w.shortfallReason==='页面明确显示无评论')return {status:'explicit_empty',observed:0,target:10,label:'当次页面明确显示无评论'};
    return {status:'shortfall_unknown',observed:comments.length,target:10,label:'已访问并记录；不足10条，窗口终点未知',reason:w.shortfallReason||null};
  }
  function completionGaps(o){
    const gaps=[];if(!Array.isArray(o?.profileScreen?.visibleCards))gaps.push('首屏卡片数组未记录');
    for(const c of list(o?.profileScreen?.visibleCards)){
      const p=list(o.postReadings).find(p=>p.screenOrdinal===c.screenOrdinal),w=p?.commentWindow;
      if(!p)gaps.push('屏内'+c.screenOrdinal+'未读评论');
      else if(!Array.isArray(w?.comments))gaps.push('屏内'+c.screenOrdinal+'评论状态未知');
      else if(commentCoverage(p).status==='shortfall_unknown')gaps.push('屏内'+c.screenOrdinal+'已记录'+w.comments.length+'条；不足10条，窗口终点未知');
    }
    if(!summarySentence(o).trim())gaps.push('独立一句话未记录');return gaps;
  }
  function readingsFor(d,slotId){return d.observations.filter(o=>o.slotId===slotId).sort((a,b)=>(Date.parse(b.observedAt)||0)-(Date.parse(a.observedAt)||0)||a.id.localeCompare(b.id));}
  function rows(d,query=''){
    const q=query.trim().toLocaleLowerCase();
    return d.manifest.accounts.map(a=>{const history=readingsFor(d,a.slotId),latest=history[0]||null,gaps=latest?completionGaps(latest):[];return {account:a,history,latest,status:latest?.status==='complete'&&gaps.length?'partial':latest?.status||'unread',completionGaps:gaps,cards:list(latest?.profileScreen?.visibleCards),comments:list(latest?.postReadings).reduce((n,p)=>n+list(p.commentWindow?.comments).length,0)};}).filter(r=>!q||JSON.stringify([r.account,r.latest]).toLocaleLowerCase().includes(q));
  }
  function stats(d){const all=rows(d),result={fixed:48,started:0,complete:0,partial:0,inaccessible:0,no_visible_posts:0,unread:0,cards:0,comments:0,summaryCount:0,observationRecords:d.observations.length};for(const r of all){result[r.status]++;if(r.latest)result.started++;result.cards+=r.cards.length;result.comments+=r.comments;if(summarySentence(r.latest))result.summaryCount++;}return result;}
  function windowStats(d){const result={visitedAccountRecords:0,accountsWithVisibleCards:0,postWindows:0,targetReached:0,explicitEmpty:0,shortfallUnknown:0,unrecorded:0};for(const r of rows(d)){if(r.latest)result.visitedAccountRecords++;if(r.cards.length)result.accountsWithVisibleCards++;for(const p of list(r.latest?.postReadings)){result.postWindows++;const status=commentCoverage(p).status;result[{target_reached:'targetReached',explicit_empty:'explicitEmpty',shortfall_unknown:'shortfallUnknown',unrecorded:'unrecorded'}[status]]++;}}return result;}
  function parseImport(text,expectedManifest){assert(typeof text==='string','导入内容必须为文字。');assert(new TextEncoder().encode(text).length<=MAX_BYTES,'账号感知文件超过8MB。');const checked=validateData(JSON.parse(text));if(expectedManifest){assert(checked.data.manifest.manifestId===expectedManifest.manifestId,'不能替换固定清单ID。');assert(checked.data.manifest.accounts.every((a,i)=>a.publicId===expectedManifest.accounts[i].publicId&&a.slotId===expectedManifest.accounts[i].slotId),'不能用导入更换固定48账号。');}return checked;}
  function exportData(d){validateData(d);return clone(d);}
  return {MAX_BYTES,STATUSES,validateManifest,validateData,summarySentence,commentCoverage,completionGaps,readingsFor,rows,stats,windowStats,parseImport,exportData};
});
