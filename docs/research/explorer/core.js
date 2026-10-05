/* Pure data functions, shared by the static page and Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ResearchCore = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const MAX_BYTES = 8 * 1024 * 1024;
  const LISTS = ['accounts', 'events', 'evidence', 'coverage', 'methods', 'sources', 'log'];
  const LOCAL_STATES = ['待复核', '已复核', '需补证', '暂缓', '排除'];
  const VERIFICATION_LABELS = {
    provider_only: '仅数据平台记录，未核原平台', original_checked: '已查看原平台，资格另核',
    identity_verified: '原平台身份已核，受众另核', creator_qualified: '操作性入组，非实名 / 受众核验',
    creator_excluded: '创作者资格记录为排除，槽位保留',
    audience_link_checked: '受众关联已核，适用范围见记录', qualified: '资格已标记（层级未说明）',
    unresolved: '尚未解决', inaccessible: '原平台暂不可访问', reading_insufficient: '读取不足',
    unknown: '未知', pending: '待核验'
  };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
  function text(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return v.map(text).filter(Boolean).join(' · ');
    return Object.entries(v).map(([k, x]) => k + '：' + text(x)).join('；');
  }
  function safeUrl(raw) {
    if (typeof raw !== 'string' || raw.length > 20000) return null;
    try { const u = new URL(raw); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; }
    catch (_) { return null; }
  }
  function inspect(value, path, depth) {
    if (depth > 16) throw new Error(path + ' 的嵌套层级过深。');
    if (typeof value === 'string' && value.length > 100000) throw new Error(path + ' 的文字超过 10 万字符。');
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(path + ' 必须为有限数值。');
    if (value && typeof value === 'object') {
      if (!Array.isArray(value) && !plain(value)) throw new Error(path + ' 不是普通 JSON 对象。');
      if (Array.isArray(value) && value.length > 50000) throw new Error(path + ' 超过 5 万条。');
      for (const [k, v] of Object.entries(value)) {
        if (['__proto__', 'constructor', 'prototype'].includes(k)) throw new Error(path + ' 含不支持的字段：' + k);
        inspect(v, path + '.' + k, depth + 1);
      }
    } else if (!['string', 'number', 'boolean', 'undefined'].includes(typeof value) && value !== null) throw new Error(path + ' 不是 JSON 值。');
  }
  function requireString(row, key, path) {
    if (typeof row[key] !== 'string' || !row[key].trim()) throw new Error(path + '.' + key + ' 必须为非空文字。');
    if (['__proto__', 'constructor', 'prototype'].includes(row[key])) throw new Error(path + '.' + key + ' 使用了保留名称。');
  }
  function verificationLabel(raw) {
    if (!raw) return '未知';
    return has(VERIFICATION_LABELS, raw) ? VERIFICATION_LABELS[raw] : /^[a-z][a-z0-9_]*$/i.test(raw) ? text(raw) + '（状态口径未说明）' : text(raw);
  }
  function platformLabel(raw) { return ({xiaohongshu:'小红书',douyin:'抖音'})[raw] || text(raw) || '平台未记录'; }
  function timeLabel(raw) {
    if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\dT/.test(raw)||!Number.isFinite(Date.parse(raw)))return text(raw)||'未记录';
    return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(raw))+' 北京时间';
  }
  function coverageLabel(row) {return row.attemptStatus==='blocked_on_query'?'查询触发额度限制':row.attemptStatus==='not_attempted_after_quota'?'额度停止后未尝试':({provider_only:'已读数据商窗口',audit_excluded:'审计过渡记录，未入池',unavailable:'未取得有效数据'})[row.status]||verificationLabel(row.status);}
  function followerDisplay(account) {
    const raw = text(account.followersRaw), known = typeof account.followers === 'number';
    const approximate = account.followersApproximate === true || /[~≈约万亿千+]|billion|million|\d\s*[wkm]\b/i.test(raw);
    const n = known ? new Intl.NumberFormat('zh-CN').format(account.followers) : '未知';
    return { raw, approximate, known, main: raw || (approximate && known ? '约 ' : '') + n, normalized: known ? (approximate ? '约 ' : '') + n : '未知' };
  }
  function provenanceRows(account) {
    if (Array.isArray(account.provenance)) return account.provenance;
    if (account.sourceBatchId != null || account.sourceRowOrdinal != null) return [{batchId: account.sourceBatchId, rowOrdinal: account.sourceRowOrdinal, sourceCategory: account.sourceCategory, filters: account.sourceFilters, sort: account.sourceSort, observedAt: account.observedAt, evidenceRef: account.evidenceRef}];
    return [];
  }
  function panelRows(data) {
    const raw = data.meta.panelSummary;
    if (Array.isArray(raw)) return raw;
    if (plain(raw)) return Object.entries(raw).flatMap(([platform, panel]) => (Array.isArray(panel) ? panel : [panel]).map(p => ({platform, ...p})));
    return [];
  }
  function evidenceAssessment(e, data) {
    const account = data.accounts.find(a => a.uid === e.accountId);
    let relationship = 'unlinked';
    if (!e.platform) relationship = 'unknown_platform';
    else if (e.accountId && !account) relationship = 'dangling';
    else if (account && e.platform !== account.platform) relationship = 'platform_mismatch';
    else if (account) relationship = 'matched';
    const providerKinds = ['provider', 'provider_only', 'provider_snapshot', 'provider_row', 'provider_list', 'directory', '供应商快照', '数据商快照', '榜单快照'];
    const providerOnly = e.status === 'provider_only' || providerKinds.includes(e.type) || providerKinds.includes(e.kind);
    const source = typeof e.sourceRef === 'string' ? data.sources.find(s => s.id === e.sourceRef) : plain(e.sourceRef) ? e.sourceRef : null;
    const sourceUrl = safeUrl(e.url) || safeUrl(source && source.url) || safeUrl(e.sourceRef);
    const hasObservation = Boolean(text(e.verbatimQuote || e.observation || (e.kind !== 'interpretation' ? e.text : '')).trim());
    const missing = [];
    if (!hasObservation) missing.push('原文或实际观察');
    if (!sourceUrl) missing.push('可回访来源 URL / sourceRef');
    if (!text(e.observedAt).trim()) missing.push('读取时间');
    if (!text(e.scope).trim()) missing.push('读取范围');
    const associationIssue = ['unknown_platform', 'dangling', 'platform_mismatch'].includes(relationship);
    const scopeLimited = e.scopeLimited === true || ['profile_cards', 'post_card', 'access_attempt', 'post_sample', 'comment_sample'].includes(e.type);
    const quality = associationIssue ? 'association_issue' : providerOnly ? 'provider_only' : missing.length ? 'incomplete' : scopeLimited ? 'scope_limited' : 'traceable';
    return {relationship, providerOnly, sourceUrl, missing, complete: !missing.length, associationIssue, scopeLimited, quality};
  }
  function validateData(input) {
    if (!plain(input)) throw new Error('研究数据必须是 JSON 对象。');
    inspect(input, 'data', 0);
    if (!plain(input.meta)) throw new Error('缺少 meta 对象。');
    const data = { ...input, meta: { ...input.meta } };
    let total = 0;
    const warnings = [];
    for (const key of LISTS) {
      if (!Array.isArray(input[key])) throw new Error(key + ' 必须是数组，可为空数组。');
      total += input[key].length;
      if (total > 60000) throw new Error('数据总条数超过 6 万，请拆分研究快照。');
      for (let i = 0; i < input[key].length; i++) {
        const row = input[key][i], path = key + '[' + i + ']';
        if (!plain(row)) throw new Error(path + ' 必须是对象。');
        const idKey = key === 'accounts' ? 'uid' : ['events', 'evidence', 'methods', 'sources'].includes(key) ? 'id' : null;
        if (idKey) requireString(row, idKey, path);
        const stringFields = {
          accounts: ['publicId', 'verificationStatus', 'originalUrl', 'sourceUrl', 'observedAt'],
          events: ['title', 'stage'], evidence: ['platform', 'accountId', 'type', 'title', 'url', 'observedAt', 'publishedAt', 'status'],
          coverage: ['platform', 'category', 'status', 'sourceUrl'], methods: ['title'],
          sources: ['title', 'url', 'date'], log: ['date']
        };
        for (const field of stringFields[key] || []) {
          if (row[field] != null && typeof row[field] !== 'string') throw new Error(path + '.' + field + ' 必须为文字或 null。');
        }
        if (key === 'accounts') {
          requireString(row, 'platform', path);
          requireString(row, 'name', path);
          for (const metric of ['followers', 'notes7']) {
            if (row[metric] != null && (typeof row[metric] !== 'number' || !Number.isFinite(row[metric]) || row[metric] < 0)) throw new Error(path + '.' + metric + ' 须为非负数值或 null；原始单位请留在 Raw 字段。');
          }
          if (row.providerTags != null && !Array.isArray(row.providerTags) && typeof row.providerTags !== 'string') throw new Error(path + '.providerTags 须为数组或文字。');
          if (row.provenance != null && (!Array.isArray(row.provenance) || row.provenance.some(p => !plain(p)))) throw new Error(path + '.provenance 须为来源对象数组。');
          if (row.panelMembership != null && !plain(row.panelMembership) && (!Array.isArray(row.panelMembership) || row.panelMembership.some(p => !plain(p)))) throw new Error(path + '.panelMembership 须为对象或对象数组。');
          if (row.followersApproximate != null && typeof row.followersApproximate !== 'boolean') throw new Error(path + '.followersApproximate 须为布尔值或 null。');
        }
        if (key === 'events') for (const refs of ['accountIds', 'evidenceIds']) {
          if (row[refs] != null && (!Array.isArray(row[refs]) || row[refs].some(x => typeof x !== 'string'))) throw new Error(path + '.' + refs + ' 须为文字 ID 数组。');
        }
      }
      if (['accounts', 'events', 'evidence', 'methods', 'sources'].includes(key)) {
        const idKey = key === 'accounts' ? 'uid' : 'id', seen = new Set();
        for (const row of input[key]) {
          if (seen.has(row[idKey])) throw new Error(key + ' 中 ID 重复：' + row[idKey]);
          seen.add(row[idKey]);
        }
      }
    }
    if (data.meta.progress != null && (typeof data.meta.progress !== 'number' || data.meta.progress < 1 || data.meta.progress > 10)) throw new Error('meta.progress 须为 1–10 的数值或 null；它是人工阶段判断。');
    if (data.meta.panelSummary != null) {
      if (!Array.isArray(data.meta.panelSummary) && !plain(data.meta.panelSummary)) throw new Error('meta.panelSummary 须为数组或按平台分组的对象。');
      if (Array.isArray(data.meta.panelSummary) && data.meta.panelSummary.some(p => !plain(p))) throw new Error('meta.panelSummary 数组只接受面板对象。');
      if (plain(data.meta.panelSummary)) for (const group of Object.values(data.meta.panelSummary)) {
        if (!plain(group) && (!Array.isArray(group) || group.some(p => !plain(p)))) throw new Error('meta.panelSummary 各平台须为面板对象或面板对象数组。');
      }
      for (const p of panelRows(data)) {
        if (p.platform != null && typeof p.platform !== 'string') throw new Error('面板 platform 须为文字或 null。');
        for (const key of ['frozenSlots', 'attempted', 'qualified', 'unresolved', 'inaccessible', 'readingInsufficient', 'openPool', 'excluded', 'unattempted']) {
          if (p[key] != null && (!Number.isInteger(p[key]) || p[key] < 0)) throw new Error('面板 ' + key + ' 须为非负整数或 null。');
        }
        if (p.frozenSlots != null && p.attempted != null && p.attempted > p.frozenSlots) warnings.push('面板 ' + text(p.panelId || p.platform) + ' 的已尝试数大于冻结槽位数，请核对口径。');
      }
    }
    if(data.contentMap!=null){
      const map=data.contentMap,raw=map.raw;
      if(!plain(map)||!plain(raw))throw new Error('contentMap 必须包含 raw 矩阵对象。');
      const objectRows=(parent,key,required)=>{
        if(parent[key]==null&&!required)return;
        if(!Array.isArray(parent[key])||parent[key].some(r=>!plain(r)))throw new Error('contentMap.'+key+' 须为对象数组。');
      };
      objectRows(raw,'records',true);objectRows(raw,'accountSummaries',true);objectRows(raw,'taxonomy',false);objectRows(raw,'exactLexicalObjectGroups',false);objectRows(raw,'crossAccountObjects',false);objectRows(map,'links',false);
      const seenMap=new Set();
      for(const r of raw.records){
        for(const k of ['recordId','slotId','noteId','title'])requireString(r,k,'contentMap.records');
        if(seenMap.has(r.recordId))throw new Error('contentMap 记录 ID 重复。');seenMap.add(r.recordId);
        if(r.taxonomyIds!=null&&(!Array.isArray(r.taxonomyIds)||r.taxonomyIds.some(x=>typeof x!=='string')))throw new Error('contentMap.taxonomyIds 须为文字数组。');
        objectRows(r,'mentionedEntities',false);
      }
      for(const s of raw.accountSummaries){requireString(s,'slotId','contentMap.accountSummaries');objectRows(s,'withinAccountRepeatedObjects',false);}
    }
    const accounts = new Set(data.accounts.map(a => a.uid)), evidence = new Set(data.evidence.map(e => e.id));
    for (const e of data.evidence) {
      const check = evidenceAssessment(e, data);
      if (e.accountId && !accounts.has(e.accountId)) warnings.push('证据 ' + e.id + ' 指向缺失账号 ' + e.accountId);
      if (check.relationship === 'platform_mismatch') warnings.push('证据 ' + e.id + ' 与账号 ' + e.accountId + ' 平台不一致，不能按正常关联计数。');
      if (!e.platform) warnings.push('证据 ' + e.id + ' 平台未记录，未自动归入账号平台。');
      if (check.missing.length) warnings.push('证据 ' + e.id + ' 待补：' + check.missing.join('、') + '。');
    }
    for (const e of data.events) {
      for (const refs of ['accountIds', 'evidenceIds']) if (new Set(e[refs] || []).size !== (e[refs] || []).length) warnings.push('事件 ' + e.id + ' 的 ' + refs + ' 有重复引用，展示计数已按 ID 去重，原始引用保留。');
      for (const id of new Set(e.accountIds || [])) if (!accounts.has(id)) warnings.push('事件 ' + e.id + ' 指向缺失账号 ' + id);
      for (const id of new Set(e.evidenceIds || [])) if (!evidence.has(id)) warnings.push('事件 ' + e.id + ' 指向缺失证据 ' + id);
    }
    return { data, warnings };
  }
  function validateReviews(raw, allowedIds) {
    if (raw == null) return {};
    if (!plain(raw)) throw new Error('localReview 必须是对象。');
    inspect(raw, 'localReview', 0);
    const result = Object.create(null);
    for (const [uid, r] of Object.entries(raw)) {
      if (allowedIds && !allowedIds.has(uid)) continue;
      if (!plain(r)) throw new Error('本机复核记录必须是对象。');
      if (r.status && !LOCAL_STATES.includes(r.status)) throw new Error('不支持的本机复核状态：' + text(r.status));
      if (r.note != null && (typeof r.note !== 'string' || r.note.length > 10000)) throw new Error('本机备注须为不超过 1 万字符的文字。');
      result[uid] = { status: r.status || '', note: r.note || '', updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '' };
    }
    return result;
  }
  function parseImport(raw) {
    if (new TextEncoder().encode(raw).length > MAX_BYTES) throw new Error('文件超过 8 MB，请拆分后导入。');
    let value;
    try { value = JSON.parse(raw); } catch (_) { throw new Error('JSON 格式无效；请检查引号、逗号和文件编码。'); }
    inspect(value, 'import', 0);
    const envelope = plain(value) && has(value, 'researchData');
    if (envelope && value.schemaVersion !== 1) throw new Error('导出包版本不支持，当前只接受 schemaVersion: 1。');
    const result = validateData(envelope ? value.researchData : value);
    result.localReview = envelope ? validateReviews(value.localReview, new Set(result.data.accounts.map(a => a.uid))) : null;
    result.localCandidates = envelope ? validateCandidates(value.localCandidates) : null;
    return result;
  }
  function validateCandidates(input) {
    if (input == null) return [];
    if (!Array.isArray(input) || input.length > 2000) throw new Error('本机候选须为最多 2000 条的数组。');
    inspect(input,'localCandidates',0);
    const ids=new Set();
    const allowed=['待核','需补证','暂缓','排除'];
    for (const r of input) {
      if (!plain(r)) throw new Error('本机候选须为对象。');
      requireString(r,'id','localCandidate'); requireString(r,'title','localCandidate');
      if (ids.has(r.id)) throw new Error('本机候选 ID 重复。'); ids.add(r.id);
      if (!allowed.includes(r.stage)) throw new Error('本机候选阶段无效；不能自动标记已证明。');
      for (const k of ['title','category','emotion','trigger','notes','parentEventId','sourceSnapshotAt','updatedAt']) if(r[k]!=null && (typeof r[k]!=='string'||r[k].length>10000)) throw new Error('候选 '+k+' 须为不超过 1 万字的文字。');
      if (r.evidenceIds!=null && (!Array.isArray(r.evidenceIds)||r.evidenceIds.some(x=>typeof x!=='string'))) throw new Error('候选 evidenceIds 须为文字数组。');
      if (r.revisions!=null && (!Array.isArray(r.revisions)||r.revisions.length>200||r.revisions.some(x=>!plain(x)||Object.hasOwn(x,'revisions')))) throw new Error('每项候选最多保留 200 条平铺修订；请先导出分期记录。');
    }
    return JSON.parse(JSON.stringify(input));
  }
  function upsertCandidate(existing, value, now) {
    const rows=validateCandidates(existing), next=validateCandidates([{...value,updatedAt:now||new Date().toISOString(),revisions:[]}])[0];
    const index=rows.findIndex(r=>r.id===next.id);
    if(index>=0){const previous={...rows[index]};delete previous.revisions;next.revisions=[...(rows[index].revisions||[]),previous];rows[index]=next;}
    else rows.push(next);
    return validateCandidates(rows);
  }
  function mergeCandidates(existing, incoming) {
    const rows=validateCandidates(existing);
    for(const item of validateCandidates(incoming)) {
      const found=rows.find(r=>r.id===item.id);
      if(!found){rows.push(item);continue;}
      if(JSON.stringify(found)===JSON.stringify(item))continue;
      let suffix=1,id;do{id=item.id+'-import-'+suffix++;}while(rows.some(r=>r.id===id));
      rows.push({...item,id,importedFromId:item.id});
    }
    return validateCandidates(rows);
  }
  function matches(row, q) { return !q || text(row).toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()); }
  function accountSearch(a, review) {
    return text([a.name, a.publicId, a.uid, a.platform, a.providerCategory, a.providerTags, a.verificationStatus, verificationLabel(a.verificationStatus), a.metricsRaw, a.checks, a.notes, a.provenance, a.panelMembership, review && review.note]);
  }
  function filterAccounts(accounts, filters, reviews) {
    const f = filters || {}, min = f.min === '' || f.min == null ? null : Number(f.min), max = f.max === '' || f.max == null ? null : Number(f.max);
    return accounts.filter(a => {
      const review = (reviews || {})[a.uid] || {};
      return (!f.platform || a.platform === f.platform) && (!f.category || text(a.providerCategory) === f.category) &&
        (!f.verification || (a.verificationStatus || '未知') === f.verification) && (!f.review || review.status === f.review) &&
        (min == null || (typeof a.followers === 'number' && a.followers >= min)) &&
        (max == null || (typeof a.followers === 'number' && a.followers <= max)) && matches(accountSearch(a, review), f.query);
    });
  }
  function sortAccounts(accounts, key, direction) {
    return accounts.slice().sort((a, b) => {
      const av = a[key], bv = b[key], an = av == null || av === '', bn = bv == null || bv === '';
      if (an !== bn) return an ? 1 : -1;
      let order;
      if (typeof av === 'number' && typeof bv === 'number') order = av - bv;
      else order = text(av).localeCompare(text(bv), 'zh-CN', {numeric: true});
      return order * (direction === 'desc' ? -1 : 1) || a.uid.localeCompare(b.uid);
    });
  }
  function platformStats(data) {
    const platforms = [...new Set([...data.accounts.map(a => a.platform), ...data.evidence.map(e => e.platform || '平台未记录'), ...data.coverage.map(c => c.platform).filter(Boolean)])];
    const assessments = new Map(data.evidence.map(e => [e.id, evidenceAssessment(e, data)]));
    const linkedAccounts = new Set(data.evidence.filter(e => assessments.get(e.id).relationship === 'matched').map(e => e.accountId));
    return platforms.map(platform => {
      const rows = data.accounts.filter(a => a.platform === platform), known = rows.filter(a => typeof a.followers === 'number');
      const platformEvidence = data.evidence.filter(e => (e.platform || '平台未记录') === platform), countQuality = quality => platformEvidence.filter(e => assessments.get(e.id).quality === quality).length;
      return {
        platform, accounts: rows.length, inBand: known.filter(a => a.followers >= 10000 && a.followers <= 100000).length,
        missingFollowers: rows.length - known.length, categories: new Set(rows.flatMap(a => a.sourceCategories || [a.providerCategory]).map(text).filter(c=>c&&c!=='全部')).size,
        allCategoryEntries: data.coverage.filter(c=>c.platform===platform&&c.category==='全部'&&c.includedInPool!==false).length,
        evidence: platformEvidence.length,
        nativeReadAccounts:new Set(platformEvidence.filter(e=>e.type==='profile_cards'&&e.accountId).map(e=>e.accountId)).size,
        externalEvidenceRecords:platformEvidence.filter(e=>e.outsideCore===true).length,
        traceableEvidence: countQuality('traceable'), providerOnlyEvidence: countQuality('provider_only'), scopeLimitedEvidence: countQuality('scope_limited'), incompleteEvidence: countQuality('incomplete'), associationIssues: countQuality('association_issue'),
        withEvidence: rows.filter(a => linkedAccounts.has(a.uid)).length,
        missingOriginal: rows.filter(a => !safeUrl(a.originalUrl)).length,
        approximateFollowers: known.filter(a => followerDisplay(a).approximate).length,
        missingProvenance: rows.filter(a => !provenanceRows(a).length).length
      };
    });
  }
  function nativeReadingsForAccount(data, uid) {
    const account = data.accounts.find(a => a.uid === uid);
    if (!account) return [];
    const parents = data.evidence.filter(e => e.accountId === uid && e.platform === account.platform && ['profile_cards', 'access_attempt'].includes(e.type));
    const time = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : -Infinity;
    return parents.map(e => {
      const raw = plain(e.rawObservation) ? e.rawObservation : {};
      const linked = data.evidence.filter(c => c.parentEvidenceId === e.id && c.accountId === uid && c.platform === account.platform && c.type === 'post_card');
      const sourceCards = Array.isArray(raw.posts) ? raw.posts : linked.map(c => plain(c.rawPost) ? c.rawPost : c);
      const cards = sourceCards.filter(plain).map((p, index) => {
        const child = linked.find(c => c.sourceRowOrdinal === p.sourceRowOrdinal);
        return { sourceRowOrdinal: p.sourceRowOrdinal ?? null, title: p.title || '标题未记录',
          likesRaw: p.likesRaw ?? null, publishedAtRaw: p.publishedAtRaw ?? null,
          dateSourceUrl: p.dateSourceUrl ?? null, dateScope: p.dateScope ?? null,
          publishedAt: child?.publishedAt ?? null, pinned: typeof p.pinned === 'boolean' ? p.pinned : null,
          url: p.url ?? null, noteId: p.noteId ?? null, evidenceId: child?.id ?? null,
          scope: child?.scope || '仅已记录的主页卡片；完整观看和评论范围未确认。',
          quality: child ? evidenceAssessment(child, data).quality : 'scope_limited', originalIndex: index };
      }).sort((a,b) => (a.sourceRowOrdinal ?? Infinity) - (b.sourceRowOrdinal ?? Infinity) || a.originalIndex - b.originalIndex);
      return { id: e.id, observationId: raw.id || e.id, observedAt: e.observedAt || null,
        slotId: raw.slotId || null, sourceUrl: raw.sourceUrl || e.url || null,
        identity: raw.identity || null, coverage: raw.coverage || null, failure: raw.failure || null,
        interpretation: raw.interpretation ?? e.interpretation ?? null, scope: e.scope || null,
        quality: evidenceAssessment(e, data).quality, invalidCardCount: sourceCards.filter(p => !plain(p)).length, cards };
    }).sort((a,b) => time(b.observedAt) - time(a.observedAt) || a.id.localeCompare(b.id));
  }
  function eventChain(event, data) {
    const evidenceIds = [...new Set(event.evidenceIds || [])], ev = evidenceIds.map(id => data.evidence.find(e => e.id === id)).filter(Boolean);
    const ids = new Set([...(event.accountIds || []), ...ev.filter(e => evidenceAssessment(e, data).relationship === 'matched').map(e => e.accountId).filter(Boolean)]);
    const qualities = ev.map(e => evidenceAssessment(e, data).quality);
    return { evidence: ev, accounts: data.accounts.filter(a => ids.has(a.uid)), missingEvidence: evidenceIds.filter(id => !data.evidence.some(e => e.id === id)), missingAccounts: [...new Set(event.accountIds || [])].filter(id => !data.accounts.some(a => a.uid === id)), traceableEvidence: qualities.filter(q => q === 'traceable').length, associationIssues: qualities.filter(q => q === 'association_issue').length };
  }
  function deepComparisons(data, accountUid) {
    const groups = new Map();
    for (const e of data.evidence) {
      if (e.type !== 'post_sample' || !plain(e.rawDeepObservation)) continue;
      const a = data.accounts.find(a => a.uid === e.accountId && a.platform === e.platform);
      const raw = e.rawDeepObservation;
      if (!a || accountUid && a.uid !== accountUid || !['T', 'C'].includes(raw.pairRole) || !raw.slotId) continue;
      // Imported malformed/mismatched source records do not join a normal comparison.
      if (raw.platform !== e.platform || raw.slotId !== e.slotId || raw.pairRole !== e.pairRole) continue;
      const id = e.platform + ':' + a.uid + ':' + raw.slotId;
      if (!groups.has(id)) groups.set(id, { id, accountId: a.uid, accountName: a.name, platform: e.platform, slotId: raw.slotId, T: [], C: [] });
      const comments = (Array.isArray(raw.comments) ? raw.comments : []).filter(plain).slice().sort((a,b) => (a.sourceOrdinal ?? Infinity) - (b.sourceOrdinal ?? Infinity));
      groups.get(id)[raw.pairRole].push({ id: e.id, observationId: raw.id, raw, comments,correction:e.correction,title:e.title,titleScope:e.titleScope,
        tags: typeof raw.description === 'string' ? [...new Set(raw.description.match(/#[^\s#]+/gu) || [])] : [],
        quality: evidenceAssessment(e, data).quality });
    }
    return [...groups.values()].sort((a,b) => a.platform.localeCompare(b.platform) || a.slotId.localeCompare(b.slotId, undefined, {numeric:true}));
  }
  function contentMapRows(data,filters) {
    const map=data.contentMap,raw=map?.raw;if(!plain(raw)||!Array.isArray(raw.records))return [];
    const f=filters||{},summaries=Array.isArray(raw.accountSummaries)?raw.accountSummaries:[],links=Array.isArray(map.links)?map.links:[];
    return raw.records.filter(plain).map(r=>({record:r,account:summaries.find(s=>s.slotId===r.slotId)||null,link:links.find(l=>l.recordId===r.recordId)||null})).filter(({record:r,account:a})=>{
      const isExtension=/^XHS-E/.test(r.slotId||'');
      return (!f.cohort||(f.cohort==='extension'?isExtension:!isExtension))&&(!f.taxonomy||(Array.isArray(r.taxonomyIds)?r.taxonomyIds:[]).includes(f.taxonomy))&&(!f.trigger||r.triggerState===f.trigger)&&(!f.qualification||a?.operationalQualificationStatus===f.qualification)&&(!f.slot||r.slotId===f.slot)&&matches([r,a?.name],f.query);
    });
  }
  function additionalDeepReadings(data,accountUid,external) {
    return data.evidence.filter(e=>e.type==='post_sample'&&plain(e.rawDeepObservation)&&e.rawDeepObservation.platform===e.platform&&e.rawDeepObservation.slotId===e.slotId&&e.pairRole===(external?'X':'D')&&(!accountUid||e.accountId===accountUid)).map(e=>({id:e.id,raw:e.rawDeepObservation,title:e.title,titleScope:e.titleScope,correction:e.correction,comments:(Array.isArray(e.rawDeepObservation.comments)?e.rawDeepObservation.comments:[]).filter(plain),tags:typeof e.rawDeepObservation.description==='string'?[...new Set(e.rawDeepObservation.description.match(/#[^\s#]+/gu)||[])]:[],quality:evidenceAssessment(e,data).quality}));
  }
  function exportBundle(data, reviews, now, candidates) {
    return { schemaVersion: 1, exportedAt: now || new Date().toISOString(), researchData: data, localReview: validateReviews(reviews, new Set(data.accounts.map(a => a.uid))), localCandidates:validateCandidates(candidates) };
  }
  return { MAX_BYTES, LISTS, LOCAL_STATES, text, safeUrl, verificationLabel, platformLabel, timeLabel, coverageLabel, followerDisplay, provenanceRows, panelRows, evidenceAssessment, validateData, validateReviews, validateCandidates, upsertCandidate, mergeCandidates, parseImport, matches, filterAccounts, sortAccounts, platformStats, nativeReadingsForAccount, deepComparisons, additionalDeepReadings, contentMapRows, eventChain, exportBundle };
});
