(function () {
  'use strict';
  const C = window.ResearchCore;
  const $ = id => document.getElementById(id);
  const number = n => typeof n === 'number' ? new Intl.NumberFormat('zh-CN').format(n) : '未知';
  const value = v => C.text(v) || '未记录';
  const qualityLabels = {traceable: '结构字段齐全（不含已标局部读取）', provider_only: '仅数据商记录', scope_limited: '局部读取 / 抽样，未完整核验', incomplete: '原文 / 来源信息待补', association_issue: '平台或账号关联异常'};
  const labels = { overview: '观察总览', accounts: '账号候选池', map:'内容地图', evidence: '事件与证据', method: '方法与迭代', presence:'账号感知', micro:'KOL / KOC 对照' };
  const storageKey = 'zaizai-x-research-local-review-v1';
  const candidateStorageKey = 'zaizai-x-research-local-candidates-v1';
  const state = { view: 'overview', query: '', platform: '', category: '', verification: '', review: '', min: '', max: '', sort: 'followers', direction: 'desc', page: 1, pageSize: 40, origin: '发布快照',mapMode:'accounts',mapCohort:'',mapTaxonomy:'',mapTrigger:'',mapQualification:'',mapSlot:'' };
  let data, published, warnings = [], reviews = {}, candidates = [], storageAvailable = true, openedAccountUid = '';
  const node = (tag, cls, content) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content != null) e.textContent = String(content);
    return e;
  };
  function button(label, action, cls) {
    const e = node('button', cls || 'text-button', label); e.type = 'button'; e.addEventListener('click', action); return e;
  }
  function link(label, url) {
    const safe = C.safeUrl(url);
    if (!safe) return node('span', 'quiet', label + '（链接未记录或不可用）');
    const a = node('a', '', label); a.href = safe; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function pill(label, accent) { return node('span', 'pill' + (accent ? ' accent' : ''), label); }
  function empty(title, message) {
    const e = node('div', 'empty'); e.append(node('div', 'empty-symbol', '＋'), node('h3', '', title), node('p', '', message)); return e;
  }
  function section(title, subtitle, content) {
    const e = node('section', 'section'), h = node('div', 'section-title'); h.append(node('h2', '', title));
    if (subtitle) h.append(node('p', '', subtitle)); e.append(h); if (content) e.append(content); return e;
  }
  function lines(raw, cls) {
    if (Array.isArray(raw)) { const ul = node('ul', cls); raw.forEach(x => ul.append(node('li', '', C.text(x)))); return ul; }
    return node('p', cls, value(raw));
  }
  function kv(label, raw) {
    const e = node('div', 'label-value'),display=node('div', '', typeof raw==='string'&&/时间/.test(label)?C.timeLabel(raw):value(raw));display.title=typeof raw==='string'?raw:'';e.append(node('span', 'label', label), display); return e;
  }
  function timeNode(tag,raw,prefix) {const e=node(tag,'',(prefix||'')+C.timeLabel(raw));e.title='原值：'+value(raw);return e;}
  function notice(message, error) {
    $('notice').hidden = !message; $('notice').className = 'notice' + (error ? ' error' : ''); $('notice').textContent = message || '';
  }
  function saveReviews() {
    try { localStorage.setItem(storageKey, JSON.stringify(reviews)); storageAvailable = true; return true; }
    catch (_) { storageAvailable = false; notice('本浏览器无法保存本机备注（可能为隐私模式、file:// 限制或空间不足）。本页仍可编辑，请导出工作记录保存。', true); return false; }
  }
  try {
    const checked = C.validateData(window.RESEARCH_DATA); data = checked.data; warnings = checked.warnings; published = data;
  } catch (e) {
    data = { meta: {title: 'X 市场观察工作台', status: '快照格式待修复', limitations: ['data.js 未通过结构校验。']}, accounts: [], events: [], evidence: [], coverage: [], methods: [], sources: [], log: [] };
    published = data; notice('发布快照读取失败：' + e.message, true);
  }
  try { const raw = localStorage.getItem(storageKey); reviews = raw ? C.validateReviews(JSON.parse(raw)) : {}; }
  catch (_) { storageAvailable = false; notice('本机复核记录暂不可用。研究快照仍可阅读；新备注请导出保存。', true); }
  try { candidates=C.validateCandidates(JSON.parse(localStorage.getItem(candidateStorageKey)||'[]')); }
  catch (_) { notice('本机候选分类暂不可用；可导入此前导出的工作包恢复。',true); }

  function snapshotHeader() {
    $('heading-scope').open=state.view==='overview';$('heading-scope-label').hidden=state.view==='overview';
    document.title = labels[state.view] + ' · ' + (data.meta.title || '在在研究');
    $('page-title').textContent = labels[state.view];
    $('snapshot-status').textContent = data.meta.status || '状态未记录';
    $('snapshot-description').textContent = data.meta.summary || '尚未记录本轮问题、范围和结论边界。';
    $('sidebar-version').textContent = 'V' + (data.meta.version || '—');
    $('snapshot-meta').replaceChildren(node('span', '', '版本 ' + (data.meta.version || '未记录')), timeNode('span',data.meta.observedAt,'快照记录截至 '), node('span', '', '数据来源：' + state.origin));
    if (data.meta.publicationTarget) $('snapshot-meta').append(node('span', '', '使用范围：' + ({local:'本地工作包',private_repo:'私有仓库资料',public_site:'公开站点（仍须字段审查）'}[data.meta.publicationTarget] || C.text(data.meta.publicationTarget))));
    $('account-count').textContent = number(data.accounts.length);
    $('event-count').textContent = number(data.events.length);
    $('account-count').title = '账号记录条数，未跨平台合并身份';
    $('event-count').title = '事件命题条数，不等于已证实事件数';
    $('footer-origin').textContent = '当前来源：' + state.origin;
    if(state.view==='presence'&&window.ResearchPresenceView){
      const meta=window.ResearchPresenceView.metadata();
      $('snapshot-status').textContent=meta.status;$('snapshot-description').textContent=meta.summary;
      $('snapshot-meta').replaceChildren(timeNode('span',meta.observedAt,'本轮读取截至 '),node('span','','数据来源：'+meta.origin));
      $('footer-origin').textContent='当前来源：'+meta.origin;
    }
    if(state.view==='micro'&&window.ResearchLayeredNativeView){
      const meta=window.ResearchLayeredNativeView.metadata();
      $('snapshot-status').textContent=meta.status;$('snapshot-description').textContent=meta.summary;
      $('snapshot-meta').replaceChildren(timeNode('span',meta.observedAt,'本轮读取截至 '),node('span','','数据来源：'+meta.origin));
      $('footer-origin').textContent='当前来源：'+meta.origin;
    }
    for (const a of document.querySelectorAll('[data-view]')) {
      if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    $('clear-search').hidden = !state.query;
  }
  function platformCard(s) {
    const box = node('article', 'platform-card'), h = node('h3', '', C.platformLabel(s.platform)); h.append(pill('平台内统计')); box.append(h);
    const big = node('div', 'platform-number', number(s.accounts)); big.append(node('span', '', '账号记录')); box.append(big);
    const list = node('dl', 'mini-metrics');
    [['原平台主页已读账号',s.nativeReadAccounts],['展示数落入 1 万–10 万', s.inBand], ['已记录类目', s.categories], ['平台匹配的关联账号', s.withEvidence], ['证据记录（含待补 / 异常）', s.evidence],['面板外横查记录',s.externalEvidenceRecords]].forEach(([k, v]) => {const part = node('div'); part.append(node('dt', '', k), node('dd', '', number(v))); list.append(part);});
    box.append(list,node('p','quiet','类目数不含“全部”入口；另有“全部”入口 '+number(s.allCategoryEntries)+' 个已读窗口。'));
    const breakdown = node('div', 'quality-breakdown');
    [['字段齐全 / 未标局部', s.traceableEvidence], ['仅数据商', s.providerOnlyEvidence], ['局部读取', s.scopeLimitedEvidence], ['待补记录', s.incompleteEvidence], ['关联异常', s.associationIssues]].forEach(([label, n]) => breakdown.append(pill(label + ' ' + number(n), label === '关联异常' && n > 0)));
    box.append(breakdown, node('p', 'quiet', '粉丝约数 ' + number(s.approximateFollowers) + ' 条 · 粉丝未知 ' + number(s.missingFollowers) + ' 条 · 原主页缺失 ' + number(s.missingOriginal) + ' 条 · 来源位置未记录 ' + number(s.missingProvenance) + ' 条'));
    box.append(button('查看 ' + C.platformLabel(s.platform) + ' 账号 →', () => { resetFilters(); state.platform = s.platform; location.hash = 'accounts'; })); return box;
  }
  function overview() {
    const out = document.createDocumentFragment();
    if (state.query) out.append(searchResults());
    const stats = C.platformStats(data), grid = node('div', 'platform-grid');
    if (stats.length) stats.forEach(s => grid.append(platformCard(s)));
    else grid.append(empty('等待第一批真实数据', '将已记录的研究快照写入 data.js，或点击“导入 JSON”。没有观察记录时，工作台不会生成账号、趋势或市场排名。'));
    out.append(section('平台观察范围', '分别统计各平台，未将账号记录相加为独立人数。', grid));
    out.append(node('p', 'quiet section', '原平台主页已读账号是实际读取数；下方质量分组只检查记录字段和范围标记。“字段齐全 / 未标局部”不含已标局部读取记录，0 不等于未读取或未做研究，也不证明事实、受众或趋势。'));
    out.append(section('固定面板与开放候选池', '冻结分母来自明确记录，不以当前账号条数、搜索结果或筛选数代替。', panelSummary()));
    const columns = node('div', 'overview-columns'), progress = node('article', 'panel'); progress.append(node('h3', '', '这轮走到了哪里'));
    const p = data.meta.progress;
    const pn = node('div', 'progress-number', p == null ? '未评定' : p); if (p != null) pn.append(node('span', '', '/ 10 · 人工阶段判断')); progress.append(pn);
    const meter = node('div', 'stage-meter'); meter.setAttribute('aria-hidden', 'true'); for (let i = 1; i <= 10; i++) meter.append(node('span', i <= p ? 'filled' : '')); progress.append(meter);
    progress.append(node('p', 'quiet', '阶段数表示本轮工作收敛进度，不是统计置信度、市场覆盖率或趋势概率。10 分也可以是“证据不足，结束本轮”。'));
    progress.append(node('hr', 'divider'), node('p', 'quiet', '事件命题 ' + number(data.events.length) + ' 条；其中无关联证据记录 ' + number(data.events.filter(e => !C.eventChain(e, data).evidence.length).length) + ' 条。命题仍需逐项核验。'));
    const gaps = node('article', 'panel'); gaps.append(node('h3', '', '保留的未知与限制'));
    const limitationList = Array.isArray(data.meta.limitations) ? data.meta.limitations.slice() : data.meta.limitations ? [data.meta.limitations] : [];
    if (!limitationList.length) limitationList.push('快照尚未填写研究限制，不能据此视为没有限制。');
    if (warnings.length) limitationList.push('完整性检查发现 ' + warnings.length + ' 项提示（引用、平台一致性或信息缺口），详情见方法页。');
    if (!C.panelRows(data).length) limitationList.push('冻结面板分母未记录，不能用候选池账号数量代替固定样本量。');
    if (!data.evidence.length) limitationList.push('当前没有可追溯的证据记录，不能确认某个事件正在初主升。');
    gaps.append(lines(limitationList, 'gap-list')); columns.append(progress, gaps); out.append(section('研究边界', '', columns));
    out.append(section('覆盖记录', '这是实际入口与读取范围；类目数量不代表市场代表性。', coverageTable()));
    if (data.events.length) { const list = node('div', 'event-grid'); data.events.slice(0, 4).forEach(e => list.append(eventCard(e))); out.append(section('当前待检验命题', '按数据记录顺序呈现，不自动推定机会排名。', list)); }
    return out;
  }
  function panelSummary() {
    const panels = C.panelRows(data);
    if (!panels.length) return empty('冻结面板尚未记录', 'meta.panelSummary 未提供。候选池大小、已读数量和计划预算都不是冻结样本分母；未记录的指标保持未知。');
    const grid = node('div', 'platform-grid');
    for (const p of panels) {
      const card = node('article', 'panel'), head = node('div', 'card-header'); head.append(node('h3', '', C.platformLabel(p.platform)), pill(p.cohortKind==='coverage_extension_after_original_matrix'?'覆盖扩展批次':'初始固定面板')); head.title=p.panelId||'面板 ID 未记录';card.append(head);
      const denominator = node('div', 'progress-number', number(p.frozenSlots)); denominator.append(node('span', '', '冻结槽位 · 固定分母')); card.append(denominator);
      const metrics = node('dl', 'mini-metrics');
      [['已记录读取尝试', p.attempted], ['创作者入组（口径见下）', p.qualified], ['未解决', p.unresolved], ['不可访问', p.inaccessible], ['资格排除（槽位保留）', p.excluded], ['尚无尝试记录', p.unattempted], ['读取不足（可与资格重叠）', p.readingInsufficient], ['开放候选池', p.openPool]].forEach(([k, v]) => {const item = node('div'); item.append(node('dt', '', k), node('dd', '', number(v))); metrics.append(item);});
      card.append(metrics, kv('冻结时间',p.frozenAt),kv('配置版本',p.configVersion), kv('资格层级与计数口径', p.qualificationScope || p.definition || '未记录；不能把“资格通过”解释为受众或趋势已确认。'));
      if(p.cohortKind)card.append(kv('批次设计时点',p.designTiming),node('p','quiet','覆盖扩展是在阅读旧矩阵之后设计，不是新一次从零复测或代表性随机样本。'));
      card.append(node('p', 'quiet', '此处为记录的固定面板状态，不随界面筛选改变。各状态是否互斥按记录口径判断，不自动相加或计算通过率。')); grid.append(card);
    }
    return grid;
  }
  function coverageTable() {
    if (!data.coverage.length) return empty('尚无覆盖记录', '需要记录平台、类目、可见行数、来源和缺口，才能判断下一轮应补哪里。');
    const wrap = node('div', 'table-wrap'), table = node('table', 'coverage-table'), head = node('thead'), row = node('tr');
    ['平台 / 类目', '状态', '可见记录', '范围说明'].forEach(t => { const th = node('th', '', t); th.scope = 'col'; row.append(th); }); head.append(row); table.append(head);
    const body = node('tbody');
    for (const c of data.coverage) { const tr = node('tr'), first = node('td'); first.append(node('strong', '', C.platformLabel(c.platform)), node('span', 'record-sub', value(c.category))); const note = node('td'); note.append(node('p', '', value(c.note))); if (c.sourceUrl) note.append(link('查看入口 ↗', c.sourceUrl));const status=node('td','',C.coverageLabel(c));status.title=c.status;tr.append(first,status, node('td', 'numeric', c.rows == null ? '未知' : C.text(c.rows)), note); body.append(tr); }
    table.append(body); wrap.append(table); return wrap;
  }
  function resetFilters() { Object.assign(state, { platform: '', category: '', verification: '', review: '', min: '', max: '', page: 1 }); }
  function fieldSelect(label, id, choices, current, change) {
    const lab = node('label', 'field', label), select = node('select'); select.id = id;
    choices.forEach(([v, t]) => {const o = node('option', '', t); o.value = v; o.selected = v === current; select.append(o);});
    select.addEventListener('change', () => { change(select.value); state.page = 1; render(); $(id)?.focus(); }); lab.append(select); return lab;
  }
  function accountView() {
    const out = document.createDocumentFragment(), filters = node('div', 'filters');
    const unique = key => [...new Set(data.accounts.map(a => key === 'verificationStatus' ? a[key] || '未知' : C.text(a[key])).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    filters.append(fieldSelect('平台', 'filter-platform', [['', '全部平台'], ...unique('platform').map(x => [x, C.platformLabel(x)])], state.platform, v => state.platform = v));
    filters.append(fieldSelect('数据商类目', 'filter-category', [['', '全部类目'], ...unique('providerCategory').map(x => [x, x])], state.category, v => state.category = v));
    filters.append(fieldSelect('快照核验状态', 'filter-verification', [['', '全部状态'], ...unique('verificationStatus').map(x => [x, C.verificationLabel(x)])], state.verification, v => state.verification = v));
    filters.append(fieldSelect('本机复核状态', 'filter-review', [['', '全部状态'], ...C.LOCAL_STATES.map(x => [x, x])], state.review, v => state.review = v));
    const range = node('div', 'field field-wide'); range.append(node('span', '', '粉丝数区间（按来源展示值换算，含边界）'));
    const inputs = node('div', 'range-inputs');
    for (const [key, label] of [['min', '最少粉丝数'], ['max', '最多粉丝数']]) {
      const input = node('input'); input.type = 'number'; input.min = '0'; input.step = '1'; input.value = state[key]; input.placeholder = key === 'min' ? '不限下限' : '不限上限'; input.id = 'filter-' + key; input.setAttribute('aria-label', label);
      input.addEventListener('change', () => { state[key] = input.value; state.page = 1; render(); $('filter-' + key)?.focus(); });
      if (key === 'max') inputs.append(node('span', '', '—')); inputs.append(input);
    }
    range.append(inputs); filters.append(range);
    const tail = node('div', 'filter-footer'); tail.append(button('设为 1 万–10 万', () => {state.min = '10000'; state.max = '100000'; state.page = 1; render();}), button('重置筛选', () => {resetFilters(); render();})); filters.append(tail); out.append(filters);
    if (state.min !== '' && state.max !== '' && Number(state.min) > Number(state.max)) { out.append(empty('粉丝区间需要调整', '下限不能大于上限。')); return out; }
    const filtered = C.sortAccounts(C.filterAccounts(data.accounts, state, reviews), state.sort, state.direction), pages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    state.page = Math.min(state.page, pages);
    const top = node('div', 'results-top'); top.append(node('span', '', '显示 ' + number(filtered.length) + ' / ' + number(data.accounts.length) + ' 条账号记录'), node('span', '', '未知数值不作为 0；区间筛选会排除未知。')); out.append(top);
    out.append(node('p', 'quiet section', '按粉丝数排序只是规模导航，约数位于区间边界时需回原平台复核。' + (!state.platform ? '当前为混合平台列表，近 7 天指标口径未必可比；请先选单平台再比较。' : '近 7 天指标的时间窗和定义以来源记录为准。')));
    if (!filtered.length) {out.append(empty(data.accounts.length ? '没有符合筛选的账号' : '账号池尚未载入', data.accounts.length ? '可清除搜索、放宽范围或重置筛选。没有结果并不代表市场不存在这类账号。' : '先导入真实的来源记录，再做范围筛选与逐条复核。')); return out;}
    const wrap = node('div', 'table-wrap'), table = node('table', 'account-table'), head = node('thead'), hr = node('tr');
    const cols = [['name', '账号 / 稳定标识'], ['platform', '平台'], ['providerCategory', '类目 / 标签'], ['followers', '粉丝（来源显示）'], ['notes7', '近 7 天笔记 / 作品'], ['verificationStatus', '快照 / 本机复核'], ['observedAt', '读取时间']];
    cols.forEach(([key, title]) => { const th = node('th'); th.scope = 'col'; th.setAttribute('aria-sort', state.sort === key ? state.direction === 'asc' ? 'ascending' : 'descending' : 'none'); th.append(button(title + (state.sort === key ? state.direction === 'asc' ? ' ↑' : ' ↓' : ' ↕'), () => { state.direction = state.sort === key && state.direction === 'desc' ? 'asc' : 'desc'; state.sort = key; render(); }, 'sort-button')); hr.append(th); }); head.append(hr); table.append(head);
    const body = node('tbody');
    for (const a of filtered.slice((state.page - 1) * state.pageSize, state.page * state.pageSize)) {
      const tr = node('tr'), name = node('td'), category = node('td'), followers = node('td', 'numeric'), verification = node('td');
      const nameButton = button(a.name, () => openAccount(a.uid), 'name-button'); nameButton.dataset.accountUid = a.uid;
      name.append(nameButton, node('span', 'record-sub', a.publicId ? 'ID ' + a.publicId : '原平台 ID 未记录'));
      category.append(node('div', '', C.text(a.providerCategory) || '未知'), node('div', 'tags', C.text(a.providerTags)));
      const display = C.followerDisplay(a); followers.append(node('span', '', display.main), node('span', 'record-sub', display.raw ? '换算 ' + display.normalized + (display.approximate ? ' · 约数' : '') : '来源原始字符串未记录'));
      const verificationPill = pill(C.verificationLabel(a.verificationStatus)); verificationPill.title = '原始状态：' + (a.verificationStatus || '未记录'); verification.append(verificationPill); if (reviews[a.uid]?.status) verification.append(node('span', 'record-sub', '本机：' + reviews[a.uid].status));
      tr.append(name, node('td', '', C.platformLabel(a.platform)), category, followers, node('td', 'numeric', number(a.notes7)), verification, timeNode('td',a.observedAt)); body.append(tr);
    }
    table.append(body); wrap.append(table); out.append(wrap);
    const pagination = node('div', 'pagination'), prev = button('← 上一页', () => {state.page--; render();}, 'button secondary'), next = button('下一页 →', () => {state.page++; render();}, 'button secondary');
    prev.disabled = state.page <= 1; next.disabled = state.page >= pages; pagination.append(prev, node('span', '', state.page + ' / ' + pages + ' 页 · 每页 ' + state.pageSize + ' 条'), next); out.append(pagination);
    out.append(node('p', 'quiet', '数据商分类只是观察入口；账号身份、作者性别、目标受众关联和近期活跃度分别核验。点击账号查看原始口径与证据。')); return out;
  }
  function eventCard(e) {
    const box = node('article', 'event-card'); box.id = 'event-' + e.id;
    const h = node('div', 'card-header'); h.append(node('h3', '', e.title || e.id), pill(e.stage || '阶段未记录', true)); box.append(h, node('p', '', value(e.description)), kv('触发背景 / 是否共同触发（待核）', e.trigger), kv('情绪解释 / 待核命题', e.emotion));
    const chain = C.eventChain(e, data), ac = node('div', 'link-row');
    chain.accounts.forEach(a => ac.append(button(a.name + ' · ' + C.platformLabel(a.platform), () => openAccount(a.uid), 'chip-button')));
    box.append(kv('关联记录（按 ID 去重）', chain.accounts.length + ' 个账号 · ' + chain.evidence.length + ' 条记录；其中原平台要素齐全 ' + chain.traceableEvidence + ' 条（不代表独立验证）'), ac);
    const ev = node('div', 'link-row'); chain.evidence.forEach(x => ev.append(button('证据：' + (x.title || x.id), () => jumpEvidence(x.id), 'chip-button')));const evidenceDetails=node('details');evidenceDetails.append(node('summary','','展开关联证据 · '+chain.evidence.length+' 条'),ev);box.append(evidenceDetails);
    if (!chain.evidence.length) box.append(node('p', 'quiet', '缺口：尚无可回溯的关联证据，保留为待检验命题。'));
    if (chain.missingEvidence.length) box.append(node('p', 'quiet', '缺失证据 ID：' + chain.missingEvidence.join('、')));
    if (chain.missingAccounts.length) box.append(node('p', 'quiet', '缺失账号 ID：' + chain.missingAccounts.join('、')));
    if (chain.associationIssues) box.append(node('p', 'quiet', '关联异常 ' + chain.associationIssues + ' 条：请核对平台与账号映射，不能作为正常跨账号复现。'));
    const detail = node('details'); detail.append(node('summary', '', '支持、反证与下一项核验'),kv('支持',e.support),kv('反证',e.counterEvidence),kv('面板外账号范围',e.externalAccountScope), kv('替代解释', e.alternatives), kv('下一项核验', e.nextCheck),kv('本轮决定',e.decision),kv('候选范围',e.candidateScope)); box.append(detail); return box;
  }
  function evidenceCard(e) {
    const box = node('article', 'evidence-card'); box.id = 'evidence-' + e.id;
    const assessment = C.evidenceAssessment(e, data);
    const header = node('div', 'card-header'); header.append(node('h3', '', e.title || e.id), pill(C.verificationLabel(e.status))); box.append(header, pill(qualityLabels[assessment.quality], assessment.associationIssue));
    const types={provider_row:'数据商来源行',profile_cards:'主页卡片轻读',post_card:'帖子卡片',access_attempt:'访问尝试',post_sample:'原帖局部抽样',comment_sample:'默认窗口评论'};
    const meta = node('div', 'meta-line'); meta.append(node('span', '', C.platformLabel(e.platform) + ' / ' + (types[e.type]||e.type||'类型未记录')), node('span', '', '发布原文：' + (e.publishedAtRaw ?? e.publishedAt ?? '未知')),timeNode('span',e.observedAt,'读取：')); box.append(meta);
    if (e.verbatimQuote) {box.append(node('p', 'quiet', '原文引述'), node('blockquote', '', C.text(e.verbatimQuote)));}
    if (e.observation) box.append(kv('实际观察记录', e.observation));
    if (e.interpretation) box.append(kv('研究者解释（非原话）', e.interpretation));
    if (e.qualificationAssessment) box.append(kv('创作者资格判断（研究者记录）', e.qualificationAssessment));
    if (e.text) {
      if (['verbatimQuote', 'verbatim_quote', 'quote'].includes(e.kind)) box.append(node('blockquote', '', C.text(e.text)));
      else box.append(kv(e.kind === 'interpretation' ? '研究者解释（非原话）' : e.kind === 'observation' ? '实际观察记录' : '记录内容（未标明引文 / 观察）', e.text));
    }
    if (!e.text && !e.verbatimQuote && !e.observation && !e.interpretation) box.append(node('p', 'quiet', '原文 / 观察内容未记录。'));
    box.append(kv('读取范围与口径', e.scope));
    if(e.titleScope==='description_excerpt_original_title_empty')box.append(node('p','quiet','原页无独立标题；上方名称仅为正文摘录，完整原始标题仍为空字符串。'));
    if(e.correction)box.append(kv('采集范围更正（原始记录不改写）',e.correction));
    if(e.externalIdentity)box.append(kv('面板外身份记录（不加入抽样池）',e.externalIdentity));
    if(e.officialSourceRefs){const official=node('div','link-row');e.officialSourceRefs.forEach(ref=>official.append(sourceRef(ref)));box.append(official,kv('日期审计原文与限制',e.rawAnchor));}
    if (assessment.scopeLimited) box.append(node('p', 'quiet', '局部读取只证明记录中的可见内容；卡片数不等于完整观看次数，播放位置不等于观看时长，评论记录数不等于独立用户数。'));
    if (e.identityMatched === false) box.append(node('p', 'quiet', '本次原平台身份未匹配，内容暂不能归属于目标候选账号。'));
    if (assessment.missing.length) box.append(kv('尚缺的回访要素', assessment.missing));
    if (assessment.associationIssue) box.append(kv('关联问题', {unknown_platform:'平台未记录，没有自动归入关联账号的平台。',dangling:'关联账号 ID 不存在。',platform_mismatch:'证据标注平台与关联账号平台不一致。'}[assessment.relationship]));
    const row = node('div', 'link-row'), account = data.accounts.find(a => a.uid === e.accountId);
    if (account) row.append(button(account.name + ' 的档案', () => openAccount(account.uid), 'chip-button'));
    else if (e.accountId) row.append(node('span', 'quiet', '关联账号缺失：' + e.accountId));
    row.append(link('打开原始来源 ↗', assessment.sourceUrl)); box.append(row); return box;
  }
  const mapTriggerLabels={undetermined:'触发未知',calendar_background:'日历背景',recurring_situation:'可重复情境',explicit_named_event_change:'明确命名 / 变化'};
  const mapQualificationLabels={qualified:'操作性入组',uncertain:'资格未解决',excluded:'资格排除'};
  const listOf=v=>Array.isArray(v)?v:[];
  function contentMapCard(item,compact) {
    const r=item.record,a=item.account,box=node(compact?'li':'article',compact?'map-card-compact':'event-card');
    const top=node('div','card-header');top.append(node(compact?'strong':'h3','',value(r.title)),pill(mapTriggerLabels[r.triggerState]||'触发口径未知',r.triggerState==='undetermined'));box.append(top);
    box.append(node('p','quiet',value(r.slotId)+' · '+value(a?.name)+' · 来源卡片第 '+value(r.sourceOrdinal)+' 行 · '+(r.publishedAtRaw?'日期原文：'+r.publishedAtRaw:'发布日期未读取')));
    if(!compact){
      box.append(kv('标题内可见对象',listOf(r.mentionedEntities).map(e=>e.label+' ←「'+e.evidence+'」'+(e.referenceResolution==='ambiguous_reference'?'（指代待核）':'')).join('；')||'标题未能识别明确对象'));
      box.append(kv('形式提示（仅据标题）',r.contentFormHint?.label||'未知'),kv('实际媒体形式 / 视频动作','本矩阵未施测'),kv('触发判断依据',r.triggerEvidence||'未记录明确触发原句'),kv('局限',r.limitations));
      box.append(node('p','quiet','标题与标签对应清晰度：'+({high:'较清晰',medium:'中等',low:'较弱'}[r.classificationConfidence]||'未记录')+'；不表示热度、情绪或因果置信度。'));
    }
    const links=node('div','link-row');links.append(link('原帖 ↗',r.sourceUrl));
    if(item.link?.accountId)links.append(button('账号档案',()=>openAccount(item.link.accountId),'chip-button'));
    if(!compact)listOf(item.link?.evidenceIds).forEach(id=>links.append(button('卡片证据',()=>jumpEvidence(id),'chip-button')));
    box.append(links);return box;
  }
  function contentMapView() {
    const out=document.createDocumentFragment(),mapped=data.contentMap,raw=mapped?.raw;
    if(!raw||!Array.isArray(raw.records)){out.append(empty('尚无标题级内容地图','此页只呈现经过原卡片匹配的内容观察矩阵。没有矩阵时，不从账号类目推算账号正在做什么。'));return out;}
    const intro=node('div','map-intro');intro.append(node('p','quiet','仅标题级观察；同词、对象与主题分层，不代表同一事件、共同情绪或初主升。'));
    const audit=node('details');audit.append(node('summary','','展开范围、分类版本与来源校验'),node('p','quiet','初始面板与覆盖扩展面板分开标记；扩展在已知旧矩阵后设计。卡片是主页首条可见非置顶顺序，并非严格最新排序，也不是随机市场样本。'),kv('矩阵文件 / 版本',mapped.file+' / '+value(raw.version)),kv('生成时间',raw.createdAt),lines(raw.warnings,'gap-list'),kv('分类施测范围',raw.codingVersion||raw.codingVersions||raw.scope),kv('输入哈希核验',mapped.sourceChecks));intro.append(audit);out.append(intro);
    const summaries=listOf(raw.accountSummaries),taxonomies=listOf(raw.taxonomy),filters=node('div','filters');
    filters.append(fieldSelect('阅读方式','map-mode',[['accounts','逐账号看已读可见卡片'],['shared','跨账号对象交集'],['cards','逐卡查看判断依据']],state.mapMode,v=>state.mapMode=v));
    filters.append(fieldSelect('面板批次','map-cohort',[['','两批分别展示'],['original','初始固定面板'],['extension','覆盖扩展面板']],state.mapCohort,v=>state.mapCohort=v));
    filters.append(fieldSelect('宽概念族（多标签）','map-taxonomy',[['','全部对象族'],...taxonomies.map(t=>[t.taxonomyId,t.label])],state.mapTaxonomy,v=>state.mapTaxonomy=v));
    filters.append(fieldSelect('触发文字分类','map-trigger',[['','全部 / 含未知'],...Object.entries(mapTriggerLabels)],state.mapTrigger,v=>state.mapTrigger=v));
    filters.append(fieldSelect('操作性资格','map-qualification',[['','全部资格状态'],...Object.entries(mapQualificationLabels)],state.mapQualification,v=>state.mapQualification=v));
    filters.append(fieldSelect('账号槽位','map-slot',[['','全部槽位'],...summaries.map(s=>[s.slotId,s.slotId+' '+s.name])],state.mapSlot,v=>state.mapSlot=v));
    const reset=node('div','filter-footer');reset.append(button('清除地图筛选',()=>{Object.assign(state,{mapCohort:'',mapTaxonomy:'',mapTrigger:'',mapQualification:'',mapSlot:''});render();}));filters.append(reset);out.append(filters);
    const rows=C.contentMapRows(data,{query:state.query,cohort:state.mapCohort,taxonomy:state.mapTaxonomy,trigger:state.mapTrigger,qualification:state.mapQualification,slot:state.mapSlot});
    const rowSlots=new Set(rows.map(x=>x.record.slotId)),allRecords=listOf(raw.records);
    const counts=node('div','results-top');counts.append(node('span','','当前 '+number(rows.length)+' / '+number(allRecords.length)+' 张卡片 · '+number(rowSlots.size)+' 个有卡片槽位'),node('span','','标签可重叠，数量不可相加；资格不表示受众已核。'));out.append(counts);
    if(state.mapMode==='accounts'){
      const grid=node('div','map-account-grid');
      const visible=summaries.filter(s=>rowSlots.has(s.slotId)||(s.cardCount===0&&!state.query&&!state.mapTaxonomy&&!state.mapTrigger&&(!state.mapSlot||s.slotId===state.mapSlot)&&(!state.mapQualification||s.operationalQualificationStatus===state.mapQualification)&&(!state.mapCohort||(state.mapCohort==='extension'?/^XHS-E/.test(s.slotId):!/^XHS-E/.test(s.slotId)))));
      for(const s of visible){
        const box=node('article','panel'),head=node('div','card-header'),sr=rows.filter(x=>x.record.slotId===s.slotId);head.append(node('h3','',s.slotId+' · '+s.name),pill(mapQualificationLabels[s.operationalQualificationStatus]||'资格未知'));box.append(head);
        box.append(node('p','quiet',/^XHS-E/.test(s.slotId)?'覆盖扩展批次（已知旧矩阵后设计）':'初始固定面板'),node('p','quiet','操作性入组仅指公开自填女性＋个人创作者；实名身份与受众性别均未因此确认。'));
        const objects=[...new Set(sr.flatMap(x=>listOf(x.record.mentionedEntities).map(e=>e.label)))];box.append(kv('这些卡片明确提到',objects.join('、')||'没有可判定对象'));
        const repeated=listOf(s.withinAccountRepeatedObjects).filter(o=>sr.some(x=>listOf(o.noteIds).includes(x.record.noteId)));
        if(repeated.length)box.append(kv('本账号批内重复对象',repeated.map(o=>o.label).join('、')));
        box.append(node('p','quiet','显示 '+number(sr.length)+' / '+number(s.cardCount)+' 张已读卡；日期缺失 '+number(sr.filter(x=>!x.record.publishedAtRaw).length)+' 张。'));
        if(sr.length){const ul=node('ol','map-cards');sr.forEach(x=>ul.append(contentMapCard(x,true)));box.append(ul);}else box.append(node('p','quiet','空槽保留：本次没有读到卡片，不用其他账号替补。'));
        box.append(link('原主页 ↗',s.sourceUrl));grid.append(box);
      }
      out.append(grid.children.length?grid:empty('没有符合筛选的标题','可以放宽筛选。未出现的对象不能推断为市场不存在。'));
    }else if(state.mapMode==='shared'){
      function sharedSection(title,subtitle,groups,exact){
        const grid=node('div','event-grid');
        for(const g of listOf(groups)){
          const members=rows.filter(x=>listOf(g.noteIds).includes(x.record.noteId)&&listOf(g.slotIds).includes(x.record.slotId));
          const slots=[...new Set(members.map(x=>x.record.slotId))];if(slots.length<2)continue;
          const card=node('article','event-card');card.append(node('h3','',value(exact?g.objectTerm:g.label)),pill(exact?'精确同词':'规范化对象 / 近义归一'),node('p','quiet',number(slots.length)+' 个当前可见槽位 · '+number(members.length)+' 张卡片；按来源顺序展示，不按机会排序。'));
          card.append(kv('共同之处的边界',g.caution||({shared_title_object_or_near_synonym_only:'仅共有标题对象或近义归一；是否同一现实事件尚未成立。'}[g.comparisonMeaning])||'只说明标题对象交集；尚未核对是否同一个现实触发。'));
          const detail=node('details');detail.append(node('summary','','展开标题原句与原帖（'+members.length+'）'));
          const ul=node('ol','map-cards');members.forEach(x=>ul.append(contentMapCard(x,true)));detail.append(ul);card.append(detail);grid.append(card);
        }
        return section(title,subtitle,grid.children.length?grid:empty('当前筛选下没有跨账号交集','需要至少两个不同槽位；不存在交集不等于市场没有该对象。'));
      }
      out.append(sharedSection('精确同词','标题中出现相同文字，仍可能不同指代；不证明同一事件。',raw.exactLexicalObjectGroups,true));
      out.append(sharedSection('规范化对象 / 近义归一','归一对象是研究者解释；与精确同词分开，不能用宽概念族替代共同触发。',raw.crossAccountObjects,false));
    }else{
      const grid=node('div','event-grid');rows.forEach(x=>grid.append(contentMapCard(x,false)));out.append(rows.length?grid:empty('没有符合筛选的卡片','清除搜索或放宽对象、触发及批次条件。'));
    }
    return out;
  }
  function evidenceView() {
    const out = document.createDocumentFragment();
    const events = data.events.filter(e => C.matches([e, C.eventChain(e, data)], state.query)), evidence = data.evidence.filter(e => C.matches(e, state.query));
    const eventGrid = node('div', 'event-grid'); events.forEach(e => eventGrid.append(eventCard(e)));
    out.append(section('事件命题 · ' + events.length, '事实、解释、替代解释分别保留。点击关联记录逐层核验。', events.length ? eventGrid : empty('暂无符合条件的事件命题', '先记录具体情境与用户回应，再检查是否由同一外部事件激发；日常情境、重复发生或触发未知的线索也可进入观察。')));
    out.append(localCandidateSection(),deepComparisonSection(),additionalDeepSection(undefined,false),additionalDeepSection(undefined,true),researchAttachmentSection(),modelCodingSection());
    const list = node('div', 'evidence-list'); evidence.forEach(e => list.append(evidenceCard(e)));
    out.append(section('证据记录 · ' + evidence.length, '保留发表时间、读取时间、实际链接和可见范围；不补写未读到的内容。', evidence.length ? list : empty('暂无符合条件的证据', '评论原话、帖子内容和数据商字段都应记录来源与可见边界，再关联到命题。'))); return out;
  }
  function saveCandidates() {
    try {localStorage.setItem(candidateStorageKey,JSON.stringify(candidates));return true;}
    catch (_) {notice('候选只保留在本页，浏览器未能保存。请导出工作包。',true);return false;}
  }
  function localCandidateSection() {
    const details=node('details','panel local-candidates');
    details.append(node('summary','','本机事件候选分类 · '+candidates.length+' 条（手动记录）'),node('p','quiet','这里只保存你的待核命题与分类，不改写发布快照、不产生已证实事件。修改保留上一版本；导入同 ID 冲突保留为副本。数据在本机，请导出留档。'));
    const form=node('form','candidate-form'), select=node('select'), selectLabel=node('label','field','选择 / 新建候选');selectLabel.append(select);form.append(selectLabel);
    select.append(node('option','','新增本机候选'));select.options[0].value='';
    candidates.forEach(c=>{const o=node('option','',c.title+' · '+c.category);o.value=c.id;select.append(o);});
    const inputs={};
    [['title','候选名称'],['category','事件候选分类'],['emotion','情绪解释（待核）'],['trigger','触发事件 / 未知'],['notes','下一步、替代解释与备注'],['evidenceIds','证据 ID（每行一项，可暂空）']].forEach(([key,label])=>{
      const lab=node('label','field',label),input=node(['notes','evidenceIds'].includes(key)?'textarea':'input');input.maxLength=10000;if(key==='title')input.required=true;lab.append(input);form.append(lab);inputs[key]=input;
    });
    const stageLabel=node('label','field','本机阶段'),stage=node('select');['待核','需补证','暂缓','排除'].forEach(s=>{const o=node('option','',s);o.value=s;stage.append(o);});stageLabel.append(stage);form.append(stageLabel);
    const save=node('button','button secondary','保存本机分类（保留修订）');save.type='submit';form.append(save);
    const history=node('details');history.append(node('summary','','所选候选修订历史'));const historyBody=node('div');history.append(historyBody);form.append(history);
    select.addEventListener('change',()=>{const row=candidates.find(c=>c.id===select.value);for(const [k,input] of Object.entries(inputs))input.value=k==='evidenceIds'?(row?.evidenceIds||[]).join('\n'):row?.[k]||'';stage.value=row?.stage||'待核';historyBody.replaceChildren(lines(row?.revisions||['尚无修订']));});
    form.addEventListener('submit',e=>{e.preventDefault();try{
      const previous=candidates.find(c=>c.id===select.value),candidate={id:previous?.id||'local-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)),title:inputs.title.value.trim(),category:inputs.category.value.trim(),emotion:inputs.emotion.value.trim(),trigger:inputs.trigger.value.trim(),notes:inputs.notes.value,evidenceIds:[...new Set(inputs.evidenceIds.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))],stage:stage.value,sourceSnapshotAt:data.meta.observedAt||'',parentEventId:previous?.parentEventId||''};
      candidates=C.upsertCandidate(candidates,candidate);const saved=saveCandidates();render();notice(saved?'候选分类已保存到本机；发布证据和事件未改写，请导出保留本次修订。':'候选保留于页面，请导出。',!saved);
    }catch(error){notice('候选未保存：'+error.message,true);}});
    details.append(form);return section('候选分类与迭代','可手动新增待核命题；没有真实数据时保持空白。',details);
  }
  function modelCodingSection() {
    const model=data.modelCoding;
    if(!model) return document.createDocumentFragment();
    if(Array.isArray(model.batches)) {
      const container=node('div','model-coding-batches'),summary=model.summary?.raw;
      if(summary){const info=node('details','panel');info.append(node('summary','','模型编码汇总 · 核心与诊断分开'),lines(summary.displayWarnings,'gap-list'));
        const scopes={core:'操作性核心',diagnostic:'资格 / 事件定位诊断',external:'面板外横查',all:'全部已编码窗口'};
        for(const [key,rows] of Object.entries(summary.codeCounts||{}))if(Array.isArray(rows)){
          const group=node('details','coding-count-group');group.append(node('summary','',scopes[key]||key));
          const denominator=summary.denominators?.[key==='core'?'operationalCore':key];
          if(denominator)group.append(kv('来源范围说明',denominator.label||'已保存窗口的描述汇总'),kv('帖子 / 评论记录',[denominator.posts??'未知',denominator.commentRecords??'未知']),node('p','quiet','跨帖真实独立人数未知；“本帖别名键”不等于独立人。'));
          const wrap=node('div','table-wrap'),table=node('table'),head=node('thead'),hr=node('tr');['代码 / 含义','标签次数','已施测记录','未施测记录','状态'].forEach(label=>{const th=node('th','',label);th.scope='col';hr.append(th);});head.append(hr);table.append(head);const body=node('tbody');
          rows.filter(r=>r&&typeof r==='object').forEach(r=>{const tr=node('tr');tr.append(node('td','',(r.code||'')+' · '+(r.label||'未记录')),node('td','numeric',r.count==null?'未施测 / 未知':number(r.count)),node('td','numeric',number(r.assessedCommentRecords)),node('td','numeric',number(r.notAssessedCommentRecords)),node('td','',r.assessmentStatus==='assessed'?'已施测':r.assessmentStatus==='not_assessed'?'未施测':C.verificationLabel(r.assessmentStatus)));body.append(tr);});table.append(body);wrap.append(table);group.append(wrap);info.append(group);
        }
        const rawDenominators=node('details');rawDenominators.append(node('summary','','原始分母字段（审计）'),kv('原记录',summary.denominators));info.append(rawDenominators,node('p','quiet','旧批未施测的新标签不是 0；标签可多选，合计不是人数或情绪强度。'));container.append(info);}
      model.batches.filter(batch=>batch&&typeof batch==='object').forEach(batch=>container.append(modelCodingBatch(batch)));
      return section('评论编码附件','模型解释层，非人工双盲或代表性受众调查；不增加原平台证据条数。',container);
    }
    return section('评论编码附件','模型解释层，不增加原平台证据条数。',modelCodingBatch(model));
  }
  function modelCodingBatch(model) {
    const raw=model.raw||{},rows=Array.isArray(raw.records)?raw.records.filter(r=>r&&typeof r==='object'):[],book=model.codebook?.raw;
    const details=node('details','panel model-coding');details.append(node('summary','','独立模型评论编码 · '+rows.length+' 条记录 · '+(raw.codingId||raw.batchId||'版本未记录')));
    details.append(node('p','quiet',model.scope||'这是模型解释层，不是人工双盲、受众代表样本或趋势证明；别名只在帖内有效。'),kv('编码文件 / 哈希',[model.file,model.sha256]),kv('批次范围（不作为全体人数）',raw.coverage||raw.denominator),kv('编码限制',raw.methodLimitations),kv('代码本勘误',raw.codebookErratum));
    if(book){const codebook=node('details');codebook.append(node('summary','','代码含义、纳入 / 排除与计数规则'),kv('代码本版本',[book.codebookId,book.version]),kv('计数规则（保留代码本原批次语境）',book.countingRules),lines(book.rules));
      (Array.isArray(book.codes)?book.codes:[]).filter(code=>code&&typeof code==='object').forEach(code=>codebook.append(kv(code.id+' · '+code.label,{纳入:code.include,排除:code.exclude})));details.append(codebook);
    }else details.append(node('p','quiet','代码本未附入；不猜测代码含义。'));
    const counts=node('details');counts.append(node('summary','','批次描述计数与审计解释（非情绪排行）'),kv('初码标签次数',raw.codeFrequencies),kv('语境复核后标签次数',raw.contextReviewedCodeFrequencies),kv('配对审计',raw.pairAssessment),kv('整体审计',raw.overallAssessment),node('p','quiet','标签可多选，合计可超过评论数；这些是已编码窗口的描述次数，不能当作全体情绪比例或独立人数。'));details.append(counts);
    rows.filter(r=>C.matches(r,state.query)).forEach(r=>{const record=node('details','model-coding-record');record.append(node('summary','',(r.noteId||'帖子未知')+' · 本帖 '+(r.localAuthorAlias||'别名未知')+' · '+(r.blindId||'记录 ID 未知')),node('blockquote','',r.text===''?'（原评论文字为空）':r.text??'原文未记录'),kv('初码（模型解释）',r.blindCoding),kv('语境复核（追加解释）',r.contextReview));const ref=model.references?.find(x=>x.blindId===r.blindId),links=node('div','link-row');
      if(ref?.evidenceIds?.length)ref.evidenceIds.forEach(id=>links.append(button('回到局部原始评论',()=>jumpEvidence(id),'chip-button')));else links.append(node('p','quiet','未找到精确匹配的原始评论记录；不凭别名关联。'));record.append(links);details.append(record);
    });return details;
  }
  function sourceRef(raw) {
    if (typeof raw === 'object' && raw !== null) return link(raw.title || raw.url || '来源', raw.url);
    const s = data.sources.find(x => x.id === raw); return s ? link(s.title || s.id, s.url) : C.safeUrl(raw) ? link(raw, raw) : node('span', 'quiet', C.text(raw));
  }
  function methodView() {
    const out = document.createDocumentFragment(), methods = data.methods.filter(m => C.matches(m, state.query));
    out.append(modelCodingSection());
    const list = node('div', 'method-list');
    methods.forEach(m => {const box = node('article', 'method-card'); box.append(node('span', 'eyebrow', m.id), node('h3', '', m.title || '方法记录'), node('div', 'method-body', value(m.body))); if (m.sources) {const links = node('div', 'link-row'); (Array.isArray(m.sources) ? m.sources : [m.sources]).forEach(s => links.append(sourceRef(s))); box.append(links);} list.append(box);});
    out.append(section('研究方法', '流程约束与当前版本的决策规则。', methods.length ? list : empty('尚无符合条件的方法记录', '可在 methods 数组中记录抽样、比较窗口、评论编码、复核与停止条件。')));
    const sources = data.sources.filter(s => C.matches(s, state.query)), sourceList = node('ul', 'source-list');
    sources.forEach(s => {const li = node('li'); li.append(link(s.title || s.id, s.url),timeNode('p',s.date,'来源日期：'),node('p','',value(s.note))); sourceList.append(li);});
    out.append(section('来源目录', '来源存在不等于结论有效，按各自适用范围使用。', sources.length ? sourceList : empty('尚无符合条件的来源', '保留公开方法与实际数据入口，失效链接不自动视为原内容已删除。')));
    const logs = data.log.filter(l => C.matches(l, state.query)), timeline = node('ol', 'timeline');
    logs.forEach(l => {const li = node('li'), right = node('div'); right.append(node('strong', '', value(l.action)), node('p', '', value(l.result))); li.append(timeNode('time',l.date), right); timeline.append(li);});
    out.append(section('迭代日志', '按原始数据顺序展示，不伪造回溯日期。', logs.length ? timeline : empty('尚无符合条件的迭代记录', '每次更新写明做了什么、读到什么、结论怎样改变。')));
    const integrity = node('div', 'panel'); integrity.append(node('h3', '', '数据与本机状态'));
    integrity.append(node('p', 'quiet', '本页不会自动请求平台数据。快照核验状态来自导入文件；本机复核状态与备注只是你在当前浏览器的工作记录，不改写原始数据。导出是保留原始字段的本地研究包，不是已审查的公开发布包。私有仓库与站点部署可见性也需分别确认。公开内容链接的 xsec_token 等访问参数按原链保留，不等同登录凭据。'));
    integrity.append(kv('本机存储', storageAvailable ? '可用（同一浏览器 / 同一站点；file:// 行为取决于浏览器）' : '不可用或读取失败，请导出保存'), kv('文件接口', '支持原始数据对象，或 schemaVersion: 1 的导出包；最大 8 MB。导入数据只在当前页面会话使用，刷新恢复发布快照。'));
    integrity.append(button('恢复发布快照', () => $('confirm-dialog').showModal()));
    if (warnings.length) integrity.append(kv('引用、平台一致性与回访要素提示', warnings)); else integrity.append(node('p', 'quiet', '未检测到已覆盖的结构或引用问题。此项不证明内容真实、资格通过或趋势成立。'));
    out.append(section('完整性与使用说明', '', integrity)); return out;
  }
  function searchResults() {
    const out = node('section', 'section'), groups = [
      ['账号', C.filterAccounts(data.accounts, {query: state.query}, reviews), x => x.name, x => openAccount(x.uid)],
      ['事件', data.events.filter(e => C.matches(e, state.query)), x => x.title || x.id, x => jumpEvent(x.id)],
      ['证据', data.evidence.filter(e => C.matches(e, state.query)), x => x.title || x.id, x => jumpEvidence(x.id)],
      ['方法 / 来源', [...data.methods, ...data.sources].filter(e => C.matches(e, state.query)), x => x.title || x.id, () => location.hash = 'method']
    ];
    out.append(node('div', 'search-summary', '全文搜索“' + state.query + '” · ' + groups.map(([label, rows]) => label + ' ' + rows.length).join(' / ')));
    groups.forEach(([label, rows, name, action]) => rows.slice(0, 5).forEach(item => {const row = node('div', 'search-result'); row.append(button(name(item), () => action(item)), node('small', '', label)); out.append(row);}));
    out.append(node('p', 'quiet', '每类预览最多 5 条；切换到对应工作区查看全部匹配记录。下方总览仍为整个快照范围。')); return out;
  }
  function openAccount(uid) {
    const a = data.accounts.find(x => x.uid === uid); if (!a) {notice('未找到账号记录：' + uid, true); return;}
    openedAccountUid = uid;
    const content = $('drawer-content'); content.replaceChildren();
    const title = node('h2', '', a.name); title.id = 'drawer-title'; content.append(title);
    const meta = node('div', 'meta-line'); meta.append(node('span', '', C.platformLabel(a.platform)), node('span', '', 'UID ' + a.uid), pill(C.verificationLabel(a.verificationStatus))); content.append(meta);
    const links = node('div', 'link-row'); links.append(link('原平台主页 ↗', a.originalUrl), link('数据商 / 来源页 ↗', a.sourceUrl)); content.append(links);
    const detail = node('dl', 'detail-grid');
    const display = C.followerDisplay(a);
    [['平台公开 ID', a.publicId], ['读取时间', a.observedAt], ['粉丝展示值换算（非个位精度承诺）', display.normalized], ['粉丝原始显示', a.followersRaw], ['近 7 天笔记 / 作品', typeof a.notes7 === 'number' ? number(a.notes7) : '未知'], ['来源类目', a.providerCategory]].forEach(([label, v]) => { const part = node('div'); part.append(node('dt', '', label),label==='读取时间'?timeNode('dd',v):node('dd', '', value(v))); detail.append(part); }); content.append(detail);
    const qualification = node('section', 'detail-section'), checks = a.checks && !Array.isArray(a.checks) && typeof a.checks === 'object' ? a.checks : {};
    qualification.append(node('h3', '', '资格分层'), kv('数据商性别标注（不代替本人核验）', checks.providerGender), kv('原平台身份匹配', checks.identity), kv('原平台创作者准入', checks.originalCreator ?? checks.creatorEligibility), kv('原生粉丝原始显示（与供应商观察另存）', a.nativeFollowersRaw), kv('原平台读取范围', checks.nativeReading), kv('目标受众关联', checks.audienceRelevance ?? checks.targetAudience), kv('原始状态 / 资格适用范围', [a.verificationStatus || '未记录', a.qualificationScope || '资格范围未记录']));
    qualification.append(node('p', 'quiet', '作者性别、创作者资格、近期观众及其情绪回应分别核验；没有记录时保持未知。')); content.append(accountNativeReadings(a), deepComparisonSection(a.uid),additionalDeepSection(a.uid,false), qualification, accountProvenance(a));
    for (const [label, v] of [['来源标签', a.providerTags], ['原始指标与口径', a.metricsRaw], ['核验项目', a.checks], ['研究记录', a.notes]]) {const sec = node('section', 'detail-section'); sec.append(node('h3', '', label), lines(v)); content.append(sec);}
    const ev = data.evidence.filter(e => e.accountId === a.uid), related = node('section', 'detail-section'); related.append(node('h3', '', '关联证据 · ' + ev.length));
    if (!ev.length) related.append(node('p', 'quiet', '尚未关联帖子或评论证据，不能仅由账号规模推断需求。'));
    else ev.forEach(e => related.append(button((e.title || e.id) + ' · ' + qualityLabels[C.evidenceAssessment(e, data).quality], () => { $('account-dialog').close(); jumpEvidence(e.id); }, 'chip-button'))); content.append(related);
    const local = node('section', 'local-review'); local.append(node('h3', '', '本机复核记录'), node('p', 'quiet', '自动保存于此浏览器；“已复核”仅为工作状态，不等于已证明趋势或受众匹配。'));
    const record = reviews[a.uid] || {}, lab = node('label', 'field', '本机状态'), select = node('select'); select.id = 'local-status';
    [['', '未设置'], ...C.LOCAL_STATES.map(s => [s, s])].forEach(([v, t]) => {const o = node('option', '', t); o.value = v; o.selected = v === record.status; select.append(o);}); lab.append(select); local.append(lab);
    const noteLabel = node('label', 'field', '备注 / 下一项核验'), note = node('textarea'); note.id = 'local-note'; note.maxLength = 10000; note.value = record.note || ''; note.placeholder = '记录证据缺口、替代解释和下一步…'; noteLabel.append(note); local.append(noteLabel);
    const saved = node('div', 'save-state', record.updatedAt ? '本机保存于 ' + record.updatedAt : '尚无本机修改'); saved.setAttribute('role', 'status'); local.append(saved);
    function save() { reviews[a.uid] = {status: select.value, note: note.value, updatedAt: new Date().toLocaleString('zh-CN', {hour12: false})}; saved.textContent = saveReviews() ? '已保存到本机 · ' + reviews[a.uid].updatedAt : '仅保留在本页，请导出保存'; }
    select.addEventListener('change', save); note.addEventListener('input', save); content.append(local);
    if (!$('account-dialog').open) $('account-dialog').showModal(); $('close-dialog').focus();
  }
  function deepPostCard(item, role) {
    const raw = item.raw, box = node('article', 'deep-post-card');
    box.append(pill(role + (role==='X'?' · 面板外横查':role==='D'?' · 诊断用途':' · 观察配对标签')), node('h4', '', item.title||raw.title || '原页无标题'));
    if(item.titleScope==='description_excerpt_original_title_empty')box.append(node('p','quiet','上方为正文摘录；原页独立标题为空，不补造标题。'));
    if(item.correction)box.append(kv('范围更正（保留原始记录）',item.correction));
    if(raw.externalIdentity)box.append(kv('面板外身份 / 不计入样本池',raw.externalIdentity));
    const links = node('div', 'link-row'); links.append(link('打开原帖 ↗', raw.sourceUrl), button('原始证据记录', () => {if ($('account-dialog').open) $('account-dialog').close(); jumpEvidence(item.id);}, 'chip-button')); box.append(links);
    box.append(kv('发布日期原文', raw.publishedAtRaw ?? '未读取 / 缺失'), kv('读取时间', raw.observedAt));
    const media = Array.isArray(raw.media) ? raw.media : [];
    if (!media.length) box.append(kv('形式与时长', '未记录视频媒体或时长；具体形式见下方抽样观察，不能据此补算时长。'));
    media.filter(m => m && typeof m === 'object').forEach(m => box.append(kv('媒体类型 / 原始时长', [m.type || '类型未记录', m.durationSeconds == null ? '时长未记录' : m.durationSeconds + ' 秒']), kv('读取时播放位置（非观看时长）', m.currentTimeAtRead == null ? '未记录' : m.currentTimeAtRead + ' 秒')));
    const metrics = raw.metrics || {};
    box.append(kv('互动显示原值', ['点赞 ' + (metrics.likesRaw ?? '未知'), '收藏 ' + (metrics.collectsRaw ?? '未知'), '评论 ' + (metrics.commentsRaw ?? '未知')]));
    const body = node('details', 'deep-source-body'); body.append(node('summary', '', '正文、标签与商业线索'), kv('正文原文', raw.description ?? '未记录'), kv('正文标签（仅文本提取）', item.tags.length ? item.tags : '未提取到标签，不等于没有商业合作'), kv('商业标签观察', raw.commercialObservation ?? '未单独编码；正文标签与下方抽样观察可供复核，不自动判定商单或自然流量。')); box.append(body);
    box.append(kv('实际抽样观察', raw.contentObservation), kv('研究者解释（非评论原话）', raw.interpretation), kv('读取范围与局限', raw.scope));
    const commentDetails = node('details', 'deep-comments');
    commentDetails.append(node('summary', '', '默认窗口评论 · ' + item.comments.length + ' 条记录'), node('p', 'quiet', '保存的默认评论窗口；具体层级、作者排除与回复展开情况见本帖范围。本帖别名不跨帖匹配，记录数不等于独立用户数，评论者目标受众身份未核验。'), kv('本帖可见匿名别名数', raw.uniqueVisibleCommentAuthors ?? '未记录'), kv('已排除作者评论数', raw.excludedAuthorComments ?? '未记录，不能视为 0'), kv('排序与窗口', raw.scope?.comments), kv('最新排序可用性', raw.scope?.latestOrderAvailable === false ? '本次未提供可用最新排序' : raw.scope?.latestOrderAvailable === true ? '本次记录为可用；实际所用顺序见范围' : '未记录'));
    if(raw.id==='deep-xhs-07-t')commentDetails.append(node('p','quiet','此帖页面显示 2 条；存档只有 1 条顶层评论，另有 1 条回复的计数与研究者描述，没有该回复的独立评论记录，因此样本只计 1 条。'));
    for (const c of item.comments) {
      const comment = node('article', 'deep-comment');
      comment.append(node('h5', '', '原始第 ' + (c.sourceOrdinal ?? '未知') + ' 条 · 本帖 ' + (c.localAuthorAlias || '别名未记录')), node('blockquote', '', c.text === '' ? '（记录中文字为空；不补写图像或含义）' : c.text ?? '文字未记录'), node('p', 'quiet', '日期原文：' + (c.dateRaw ?? '未记录') + ' · 点赞原值：' + (c.likesRaw ?? '未记录') + ' · 回复原值：' + (c.repliesRaw ?? '未记录') + ' · ' + (c.hasImage === true ? '有图片标记，图片内容未在此核验' : c.hasImage === false ? '未标记图片' : '图片状态未记录')),node('p','quiet',c.parentScope===true?'采集标记为顶层；本标记不是额外独立核验。':'此条未单独标记评论层级，保留原帖采样范围说明。')); commentDetails.append(comment);
    }
    box.append(commentDetails); return box;
  }
  function deepComparisonSection(accountUid) {
    const groups = C.deepComparisons(data, accountUid).filter(g => !state.query || C.matches(g, state.query));
    const list = node('div', 'deep-comparison-list');
    for (const g of groups) {
      const group = node('section', 'deep-comparison');
      group.append(node('h3', '', g.slotId + ' · ' + (g.accountName || g.accountId)), node('p', 'quiet', C.platformLabel(g.platform) + ' · 同账号对照；T/C 不是随机实验组。日期、形式、时长、题材、商业标签及曝光差异尚未控制。'));
      const columns = node('div', 'deep-pair-grid');
      for (const role of ['T', 'C']) {
        const column = node('div', 'deep-pair-column');
        g[role].forEach(item => column.append(deepPostCard(item, role)));
        if (!g[role].length) column.append(empty(role + ' 记录缺失', '不自动补配或替换对照。'));
        if (g[role].length > 1) column.prepend(node('p', 'quiet', role + ' 有多次 / 多帖记录，全部保留；未自动择优。'));
        columns.append(column);
      }
      group.append(columns); list.append(group);
    }
    return section('同账号 T/C 读取窗口 · ' + groups.length + ' 组', '含缺失 C 的资格诊断窗口，并非全部是核心配对。保留原值、抽样边界和差异；评论窗口不是全体受众，点赞差异不自动归因于情绪。', groups.length ? list : empty('尚无匹配的局部对照', '深读观察文件为可选输入。没有数据时，不由主页卡片推演评论或对照结论。'));
  }
  function additionalDeepSection(accountUid,external){
    const rows=C.additionalDeepReadings(data,accountUid,external).filter(r=>C.matches(r,state.query));
    if(!rows.length)return document.createDocumentFragment();
    const grid=node('div','event-grid');rows.forEach(item=>grid.append(deepPostCard(item,external?'X':'D')));
    return section(external?'面板外横查 · '+rows.length+' 帖':'诊断用途局部读取 · '+rows.length+' 帖',external?'独立旁证，不加入账号候选池、48 槽面板或核心评论分母。':'诊断可以针对事件定位或创作者形态，不等于作者身份不明；不自动组成 T/C 对照。',grid);
  }
  function researchAttachmentSection(){
    const input=data.researchAttachments;if(!input)return document.createDocumentFragment();const box=node('details','panel');box.append(node('summary','','搜索横查与官方事件锚点 · 展开来源和范围'));
    if(input.search){const r=input.search.raw;box.append(kv('搜索窗口范围',r.scope),link('搜索原入口 ↗',r.sourceUrl));for(const row of listOf(r.results)){const d=node('details');d.append(node('summary','','原始结果位 '+row.ordinal),node('p','',row.text));listOf(row.links).forEach(l=>{if(l.text)d.append(link(l.text,l.href));});box.append(d);}}
    if(input.anchor){const r=input.anchor.raw;box.append(kv('外部日期核查目的',r.purpose),lines(r.limits));for(const row of listOf(r.events)){const d=node('details');d.append(node('summary','',row.slotId+' · '+row.id),kv('可支持',row.strongestSupported),kv('不能支持',row.notSupported),kv('决定',row.decision));listOf(row.officialSourceRefs).forEach(id=>d.append(sourceRef('anchor-source:'+id)));box.append(d);}}
    return section('横查附件','搜寻结果不是随机样本；日期锚点不证明情绪与流量因果。',box);
  }
  function accountNativeReadings(a) {
    const section = node('section', 'detail-section native-readings'), readings = C.nativeReadingsForAccount(data, a.uid);
    section.append(node('h3', '', '原平台轻读 · ' + readings.length + ' 次记录'));
    if (!readings.length) {
      section.append(node('p', 'quiet', '尚无原平台读取记录。供应商表格不代替主页、作品或评论。')); return section;
    }
    section.append(node('p', 'quiet', '下列均为局部读取。卡片按来源位置排列，不保证是严格最新发布顺序；标题与点赞不代表完整观看，日期与评论未读仍为空。'));
    readings.forEach((reading, index) => {
      const details = node('details', 'native-reading'); details.open = index === 0;
      const summary=node('summary','',(index===0?'最近记录 · ':'历史记录 · ')+C.timeLabel(reading.observedAt)+' · '+reading.cards.length+' 张卡片');summary.title=reading.observedAt||'';details.append(summary);
      const links = node('div', 'link-row'); links.append(link('此次主页来源 ↗', reading.sourceUrl), button('读取证据与原始记录', () => { $('account-dialog').close(); jumpEvidence(reading.id); }, 'chip-button')); details.append(links);
      const qualification = reading.identity?.qualificationStatus;
      const qualificationText = reading.identity?.publicIdMatched === false ? '本次身份未匹配，入组判断不能归属此候选' : qualification === 'qualified' ? '操作性入组：公开自填女性＋个人创作者；非实名或受众确认'
        : qualification === 'excluded' ? '操作性入组记录为排除；保留原槽位' : '操作性入组资格不明';
      details.append(kv('公开 ID 核对 / 入组判断', [reading.identity?.publicIdMatched === true ? '公开 ID 匹配' : reading.identity?.publicIdMatched === false ? '公开 ID 不匹配' : '身份核对未记录', qualificationText]), kv('判断理由', reading.identity?.reason), kv('本次读取范围', reading.scope));
      if (reading.failure) details.append(kv('访问失败记录', reading.failure));
      if (reading.invalidCardCount) details.append(node('p', 'quiet', '有 ' + reading.invalidCardCount + ' 条卡片结构不完整，未作为有效卡片展示，请核原始记录。'));
      const coverage = reading.coverage || {}, metrics = node('div', 'native-read-counts');
      [['明确非置顶卡片', coverage.nonPinnedPosts], ['已读发布日期', coverage.publishedDatesRead], ['已读评论', coverage.commentsRead]].forEach(([label, n]) => metrics.append(pill(label + '：' + (typeof n === 'number' ? number(n) : '未记录')))); details.append(metrics);
      const grid = node('div', 'native-card-grid');
      reading.cards.forEach(card => {
        const box = node('article', 'native-post-card');
        box.append(node('div', 'native-card-order', '来源第 ' + (card.sourceRowOrdinal ?? '未知') + ' 行 · ' + (card.pinned === true ? '置顶' : card.pinned === false ? '非置顶' : '置顶状态未知')));
        const title = node('h4'); title.append(link(card.title, card.url)); box.append(title);
        const metrics = node('dl', 'native-card-metrics');
        [['原始点赞', card.likesRaw ?? '未记录'], ['发布日期', card.publishedAtRaw ?? card.publishedAt ?? '未读取 / 缺失']].forEach(([label, raw]) => { const pair = node('div'); pair.append(node('dt', '', label), node('dd', '', C.text(raw))); metrics.append(pair); }); box.append(metrics);
        if (card.dateSourceUrl) box.append(link('日期来源：' + (card.dateScope === 'search_card' ? '搜索卡片' : card.dateScope || '范围未记录') + ' ↗', card.dateSourceUrl));
        const scope = node('details', 'native-card-scope'); scope.append(node('summary', '', '读取范围'), node('p', 'quiet', card.scope)); box.append(scope);
        const links = node('div', 'link-row'); links.append(link('打开原帖 ↗', card.url));
        if (card.evidenceId) links.append(button('证据', () => { $('account-dialog').close(); jumpEvidence(card.evidenceId); }, 'chip-button')); box.append(links); grid.append(box);
      });
      if (reading.cards.length) details.append(grid); else details.append(node('p', 'quiet', '此次没有取得帖子卡片；不补写标题或互动。'));
      if (reading.interpretation) details.append(kv('研究者解释（非原话）', reading.interpretation));
      section.append(details);
    });
    return section;
  }
  function accountProvenance(a) {
    const section = node('section', 'detail-section'); section.append(node('h3', '', '来源位置与面板归属'));
    const rows = C.provenanceRows(a);
    if (!rows.length) section.append(node('p', 'quiet', '采集批次与原始行序号未记录；当前表格排序位置不能代替来源位置。'));
    for (const p of rows) {
      const detail = node('details'); detail.append(node('summary', '', '批次 ' + value(p.batchId) + ' · 原始行 ' + value(p.rowOrdinal)), kv('来源类目', p.sourceCategory), kv('采样筛选条件', p.filters), kv('来源排序', p.sort), kv('读取时间', p.observedAt));
      if (p.evidenceRef) {
        const refs = Array.isArray(p.evidenceRef) ? p.evidenceRef : [p.evidenceRef], links = node('div', 'link-row');
        refs.forEach(ref => {const e = data.evidence.find(x => x.id === ref); if (e) links.append(button('关联证据 ' + (e.title || e.id), () => {$('account-dialog').close(); jumpEvidence(e.id);}, 'chip-button')); else links.append(sourceRef(ref));}); detail.append(links);
      } else detail.append(kv('来源证据定位', '未记录'));
      section.append(detail);
    }
    const memberships = Array.isArray(a.panelMembership) ? a.panelMembership : a.panelMembership ? [a.panelMembership] : [];
    if (!memberships.length) section.append(kv('固定面板归属', '未记录，不自动视为核心样本或开放池。'));
    memberships.forEach(p => section.append(kv('面板 / 槽位 / 分层 / 读取状态', [p.panelId || '面板未记录', p.slotId || '槽位未记录', p.selectionStratum || '分层未记录', p.attemptStatus || '读取状态未记录'])));
    return section;
  }
  function jumpEvidence(id) { state.query = ''; $('search').value = ''; const target = 'evidence/' + encodeURIComponent(id); if (location.hash.slice(1) === target) route(); else location.hash = target; }
  function jumpEvent(id) { state.query = ''; $('search').value = ''; const target = 'evidence/event/' + encodeURIComponent(id); if (location.hash.slice(1) === target) route(); else location.hash = target; }
  function render() {
    snapshotHeader();
    const renderers = {overview, accounts: accountView, map:contentMapView, evidence: evidenceView, method: methodView,presence:()=>window.ResearchPresenceView.render({query:state.query,rerender:render}),micro:()=>window.ResearchLayeredNativeView.render({query:state.query,rerender:render})};
    $('view-content').replaceChildren(renderers[state.view]());
  }
  function route() {
    const parts = location.hash.slice(1).split('/'); state.view = Object.hasOwn(labels, parts[0]) ? parts[0] : 'overview'; render();
    if (state.view === 'evidence' && parts.length > 1) {
      let id; try { id = decodeURIComponent(parts[1] === 'event' ? parts.slice(2).join('/') : parts.slice(1).join('/')); } catch (_) { return; }
      const target = $(parts[1] === 'event' ? 'event-' + id : 'evidence-' + id);
      if (target) {target.classList.add('highlight'); target.tabIndex = -1; target.focus({preventScroll: true}); target.scrollIntoView({block: 'center', behavior: 'instant'});}
    }
  }
  $('search').addEventListener('input', e => { state.query = e.target.value; state.page = 1; render(); });
  $('clear-search').addEventListener('click', () => { state.query = ''; $('search').value = ''; state.page = 1; render(); $('search').focus(); });
  $('close-dialog').addEventListener('click', () => $('account-dialog').close());
  $('account-dialog').addEventListener('close', () => {
    if (state.view === 'accounts') {
      render();
      const opener = [...document.querySelectorAll('[data-account-uid]')].find(e => e.dataset.accountUid === openedAccountUid);
      (opener || $('main')).focus({preventScroll: true});
    }
  });
  $('account-dialog').addEventListener('click', e => {if (e.target === $('account-dialog')) {const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();}});
  $('import-btn').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      if (file.size > C.MAX_BYTES) throw new Error('文件超过 8 MB，请拆分后导入。');
      const result = C.parseImport(await file.text());
      const nextCandidates=result.localCandidates?C.mergeCandidates(candidates,result.localCandidates):candidates;
      data = result.data; warnings = result.warnings; state.origin = '本次导入：' + file.name; resetFilters(); state.query = ''; $('search').value = '';
      if (result.localReview) {reviews = {...result.localReview, ...reviews}; saveReviews();}
      if (result.localCandidates) {candidates=nextCandidates;saveCandidates();}
      render(); notice('已切换到导入快照；并未自动合并跨期统计。刷新恢复发布快照。已有本机备注保留，候选 ID 冲突另存副本。' + (warnings.length ? '有 ' + warnings.length + ' 项完整性提示，请在方法页核查。' : '结构校验通过；事实内容仍需复核。') + (!storageAvailable ? ' 本机存储不可用，请及时导出备注。' : ''));
    } catch (err) {notice('导入失败：' + err.message + ' 当前数据未更改。', true);}
    e.target.value = '';
  });
  $('export-btn').addEventListener('click', () => {
    try {
      const serialized = JSON.stringify(C.exportBundle(data, reviews, undefined, candidates), null, 2);
      if (new TextEncoder().encode(serialized).length > C.MAX_BYTES) throw new Error('工作记录超过 8 MB 的导入上限，请拆分研究数据后再导出。');
      const url = URL.createObjectURL(new Blob([serialized], {type: 'application/json;charset=utf-8'})), a = node('a');
      a.href = url; a.download = 'zaizai-x-research-' + new Date().toISOString().replace(/[:.]/g,'-') + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      notice('已发起导出：研究快照 + 本机复核记录 + 候选分类修订历史。文件名含完整时间；导出不会自动写入 GitHub。');
    } catch (e) {notice('导出失败：' + e.message, true);}
  });
  $('reset-data').addEventListener('click', () => $('confirm-dialog').showModal());
  $('cancel-reset').addEventListener('click', () => $('confirm-dialog').close());
  $('confirm-reset').addEventListener('click', () => { data = published; warnings = C.validateData(data).warnings; state.origin = '发布快照'; resetFilters(); state.query = ''; $('search').value = ''; $('confirm-dialog').close(); render(); notice('已恢复发布快照；本机备注保留。'); });
  window.addEventListener('hashchange', route);
  route();
})();
