(function(){
  'use strict';
  const P=window.ResearchPresenceCore,C=window.ResearchCore;
  const n=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=String(text);return x;};
  const list=x=>Array.isArray(x)?x:[];
  const txt=x=>C.text(x)||'未记录';
  const labels={unread:'未读',complete:'已记录 · 约定窗口有交代',partial:'已记录 · 窗口范围待核',inaccessible:'受阻',no_visible_posts:'已访问 · 当前屏无帖'};
  const button=(text,fn,cls='button secondary')=>{const x=n('button',cls,text);x.type='button';x.addEventListener('click',fn);return x;};
  function link(label,url){const safe=C.safeUrl(url);if(!safe)return n('span','quiet',label+'（缺少可用链接）');const a=n('a','',label);a.href=safe;a.target='_blank';a.rel='noopener noreferrer';return a;}
  function field(label,value){const x=n('div','label-value');x.append(n('span','label',label),n('div','',txt(value)));return x;}
  function details(label,value){const d=n('details');d.append(n('summary','',label),n('div','method-body',txt(value)));return d;}
  let data=null,published=null,origin='本轮发布快照',error='',selected='',warnings=[];
  function selectAccount(slotId,rerender){selected=slotId;rerender();requestAnimationFrame(()=>{const detail=document.querySelector('.presence-detail');if(detail){detail.scrollIntoView({block:'start',behavior:'auto'});detail.focus({preventScroll:true});}});}
  try{const checked=P.validateData(window.RESEARCH_PRESENCE_DATA);data=checked.data;warnings=checked.warnings;published=data;}catch(e){error=e.message;}
  function metadata(){return {status:data?'账号感知 · 固定48槽':'账号感知数据待导入',summary:'逐账号读取当次主页一屏真实封面与标题、该屏帖文默认前10条顶层评论；每账号独立保留1句话总结。旧研究资料与本轮分开统计。',observedAt:data?.observedThrough||null,origin};}
  function cardView(card,observation){
    const box=n('article','presence-post');
    box.append(n('div','native-card-order','屏内 '+card.screenOrdinal+' · '+(card.pinned===true?'置顶':card.pinned===false?'非置顶':'置顶未知')+' · '+(card.partial===true?'部分露出':card.partial===false?'完整卡框':'卡框显露状态未知')));
    const h=n('h4');h.append(link(card.titleRaw||card.title||'标题未记录',card.url));box.append(h);
    box.append(n('p','quiet','DOM标题原文；是否在当次首屏全文可见未单独核验'+(card.partial===true?'，本卡仅部分露出。':'。')));
    box.append(field('采集者封面视觉描述',card.coverObservation||'未记录；不由标题推断画面'),n('p','quiet',card.visualEvidenceRef?'图像引用：'+txt(card.visualEvidenceRef):'图像引用未归档；保留采集者描述，资料包不能独立复核看图路径。'));
    box.append(details('原卡文字与当屏位置',{cardText:card.cardText,rect:card.rect,coverReadStatus:card.coverReadStatus}));
    const post=list(observation.postReadings).find(p=>p.screenOrdinal===card.screenOrdinal);
    if(!post){box.append(n('p','quiet','本帖评论尚未读取。'));return box;}
    box.append(link('本次原帖来源 ↗',post.url),field('读取时间',C.timeLabel(post.observedAt)),field('页面显示评论总数（原值）',post.commentTotalRaw));
    const w=post.commentWindow||{},comments=list(w.comments),d=n('details','presence-comments');
    d.append(n('summary','','默认顶层评论 · '+(Array.isArray(w.comments)?'已保存 '+comments.length+' / 最多10条':'未取得评论数组，读取状态未知')));
    d.append(n('p','quiet',P.commentCoverage(post).label));
    if(comments.length<10)d.append(field('不足10条的原因',w.shortfallReason||'尚未记录原因，不能当作评论总数不足10。'));
    comments.forEach(c=>{
      const item=n('div','deep-comment');item.append(n('h5','','原序 '+c.sourceOrdinal+' · '+(c.isCreator===true?'采集记录有作者标记':c.isCreator===false?'未见作者标记 / 采集者归为非作者':'是否作者未知')));
      item.append(n('blockquote','',typeof c.text==='string'&&c.text!==''?c.text:c.hasImage||c.hasEmoji?'（无可读文本；图片/emoji仅标存在）':'（无可读文本；媒体未识别）'));
      const flags=[];if(c.hasImage)flags.push('含图片，未解释其内容');if(c.hasEmoji)flags.push('含emoji，未据标记推断含义');if(flags.length)item.append(n('p','quiet',flags.join(' · ')));
      if(c.publishedAtRaw||c.likesRaw)item.append(field('评论原值',{publishedAtRaw:c.publishedAtRaw,likesRaw:c.likesRaw}));
      d.append(item);
    });d.append(n('p','quiet',w.repliesScope||'仅本次默认顶层窗口，不代表全体评论；评论记录数不等于独立用户数。'));box.append(d);return box;
  }
  function accountDetail(row,onSelect){
    const a=row.account,o=row.latest,box=n('section','panel presence-detail');
    box.tabIndex=-1;
    const controls=n('div','presence-navigation');controls.append(button('← 上一账号',()=>onSelect(a.ordinal-1)),n('strong','',String(a.ordinal).padStart(2,'0')+' / 48 · '+a.name),button('下一账号 →',()=>onSelect(a.ordinal+1)));controls.firstChild.disabled=a.ordinal===1;controls.lastChild.disabled=a.ordinal===48;box.append(controls);
    box.append(link('当前账号主页 ↗',o?.profileUrl||a.nativeProfileUrl),field('稳定ID',a.publicId),field('原资格（不作为本轮再筛选）',a.originalQualification));
    if(!o){box.append(n('p','quiet','本轮未读；旧研究的卡片与评论没有移作本轮记录。'));return box;}
    if(row.completionGaps.length)box.append(field('本轮仍有的记录缺口',row.completionGaps));
    box.append(field('账号与目标用户特征 · 本轮1句话',P.summarySentence(o)||'尚未撰写'),n('p','quiet','账号呈现与可见评论是局部观察；目标用户兴趣及“吸引”关系为暂定解释，不是已证实受众画像或因果。'),details('这句话的依据与边界',o.accountAudienceSummaryAudit?.evidenceScope||o.summaryEvidence||o.accountAudienceSummary?.basis||'未记录'),field('本轮读取时间',C.timeLabel(o.observedAt)));
    if(o.accountAudienceSummaryAudit){const a=o.accountAudienceSummaryAudit,d=n('details','presence-summary-audit');d.append(n('summary','','审计后单句 · 展开原句、修订理由与范围'),field('采集时原句',o.accountAudienceSummaryOriginal),field('采集时原总结依据',o.summaryEvidence),field('审计理由',a.auditReason),field('审计时间（不是原平台读取时间）',C.timeLabel(a.auditedAt)),field('审计范围',a.evidenceScope),field('修订来源',{file:a.auditSourceFile,sha256:a.auditSourceHash,revisionId:a.revisionId,matchedSourceFile:a.sourceFile,matchedSourceHash:a.sourceHash}));box.append(d);}
    box.append(details('当前屏采样范围',{viewport:o.profileScreen?.viewport,cardCount:row.cards.length,limitations:o.limitations}),field('本次主页可见信息',o.profileScreen?.profileText));
    const grid=n('div','presence-post-grid');row.cards.forEach(c=>grid.append(cardView(c,o)));box.append(grid);
    if(!row.cards.length)box.append(n('p','quiet','本次未记录可见卡片，请按状态与范围理解；不补造内容。'));
    if(row.history.length>1)box.append(details('同账号本轮历史读取（不覆盖）',row.history.slice(1).map(x=>({id:x.id,observedAt:x.observedAt,status:x.status,accountAudienceSummary:P.summarySentence(x)}))));
    box.append(details('来源追溯',{file:o.sourceFile,sha256:o.sourceHash,readingId:o.id}));return box;
  }
  function render({query='',rerender=()=>{},isolated=false}={}){
    const out=n('section','presence-view');
    if(!data){out.append(n('div','notice error','本轮数据不可用：'+error));return out;}
    if(warnings.length)out.append(details('数据完整性提示 · '+warnings.length+' 项',warnings));
    const s=P.stats(data),coverage=P.windowStats(data),intro=n('div','presence-intro');intro.append(n('p','','固定48账号原序 · 当前屏含置顶和部分露出卡 · 记录默认初始顶层窗口，最多10条'));
    intro.append(details('采样边界与时间',data.readingProtocol));out.append(intro);
    const counts=n('div','quality-breakdown');[['本轮有访问记录',s.started],['有可见卡账号',coverage.accountsWithVisibleCards],['窗口范围待核账号',s.partial],['受阻',s.inaccessible],['当前屏无帖',s.no_visible_posts],['未读',s.unread],['本轮卡片',s.cards],['本轮评论记录',s.comments]].forEach(([label,count])=>counts.append(n('span','pill',label+' '+count)));out.append(counts);
    out.append(n('p','quiet','评论窗口 '+coverage.postWindows+' 个：'+coverage.targetReached+' 个记录到10条，'+coverage.explicitEmpty+' 个页面明确无评论，'+coverage.shortfallUnknown+' 个不足10条且终点未知，'+coverage.unrecorded+' 个评论数组未记录。少于10条的说明不证明已读完顶层评论；已访问不等于全量完成。'));
    const tools=n('div','button-row'),input=n('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
    input.addEventListener('change',async()=>{const file=input.files[0];if(!file)return;try{if(file.size>P.MAX_BYTES)throw new Error('超过8MB');const next=P.parseImport(await file.text(),published.manifest);data=next.data;warnings=next.warnings;origin='本轮导入：'+file.name;selected='';rerender();}catch(e){const note=n('p','notice error','本轮导入失败：'+e.message+'；旧研究与当前批次未更改。');tools.after(note);}input.value='';});
    tools.append(button('导入本轮 JSON',()=>input.click()),button('导出本轮 JSON',()=>{const text=JSON.stringify(P.exportData(data),null,2);if(new TextEncoder().encode(text).length>P.MAX_BYTES){tools.after(n('p','notice error','本轮超过8MB，请拆分批次。'));return;}const url=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'})),a=n('a');a.href=url;a.download='zaizai-account-presence-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}),button('恢复本轮发布记录',()=>{data=published;warnings=P.validateData(data).warnings;origin='本轮发布快照';selected='';rerender();}),input);out.append(tools,n('p','quiet presence-local-note','本轮导入仅在当前页面内存中，刷新会恢复发布记录；请导出保存。'+(isolated?'此离线包只含本轮账号感知，不含旧研究模块。':'顶部导入/导出仍用于旧研究，不会混合两个批次。')));
    const filtered=P.rows(data,query);out.append(n('p','quiet','当前显示 '+filtered.length+' / 固定48槽；账号顺序固定，搜索不改变原序。'));
    if(selected){const row=P.rows(data).find(r=>r.account.slotId===selected);if(row)out.append(accountDetail(row,ordinal=>{const a=data.manifest.accounts.find(a=>a.ordinal===ordinal);if(a)selectAccount(a.slotId,rerender);}));}
    const wrap=n('div','table-wrap presence-table-wrap'),table=n('table','presence-table'),head=n('thead'),hr=n('tr');['固定序','账号 / 主页入口','本轮状态','当前屏卡片 / 评论','账号与目标用户特征 · 独立1句话'].forEach(t=>hr.append(n('th','',t)));head.append(hr);const body=n('tbody');
    filtered.forEach(r=>{const a=r.account,tr=n('tr'),id=n('td','',String(a.ordinal).padStart(2,'0')),name=n('td');name.append(button(a.name,()=>selectAccount(a.slotId,rerender),'text-button'),n('span','record-sub',a.slotId+' · '+a.publicId));const home=link('打开 '+String(a.ordinal).padStart(2,'0')+' '+a.name+' 主页 ↗',r.latest?.profileUrl||a.nativeProfileUrl);home.dataset.presenceOrdinal=String(a.ordinal);home.dataset.presenceSlot=a.slotId;name.append(home);
      const summary=n('td','presence-summary');summary.append(n('div','',P.summarySentence(r.latest)||'本轮尚未撰写'));if(r.latest?.accountAudienceSummaryAudit)summary.append(n('span','record-sub','审计后单句 · 原句与理由在账号详情保留'));
      tr.append(id,name,n('td','',labels[r.status]),n('td','',r.latest?r.cards.length+' / '+r.comments:'未读'),summary);body.append(tr);});table.append(head,body);wrap.append(table);out.append(wrap);return out;
  }
  window.ResearchPresenceView={render,metadata};
})();
