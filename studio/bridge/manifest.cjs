'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadPool } = require('../pool/index.cjs');
const project = path.resolve(__dirname, '../..');
const markets = ['中国', '日本', '韩国'];
const poolFile = 'studio/pool/v1.json';
const text = v => typeof v === 'string' ? v.trim() : '';
const relative = file => path.relative(project, file).split(path.sep).join('/');

// 不从本机时区、读取时间或文件时间猜测帖子所属的小时窗口。
function instant(value) {
  if (value instanceof Date || typeof value === 'number') {
    const d = new Date(value);
    return Number.isFinite(+d) ? d.toISOString() : null;
  }
  const match = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(Z| UTC|[+-]\d\d:\d\d)?$/i.exec(text(value));
  if (!match || !match[3]) return null;
  const [, day, clock, zone] = match;
  const midnight = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== day || +clock.slice(0, 2) > 23) return null;
  const d = new Date(day + 'T' + clock + zone.replace(/ UTC/i, 'Z'));
  return Number.isFinite(+d) ? d.toISOString() : null;
}

function postWindow(start, end) {
  const from = instant(start), to = instant(end);
  if (!from || !to || Date.parse(to) - Date.parse(from) !== 86400000) {
    throw Error('作品窗口必须为连续 24 小时，请传入带时区的 from 和 to，如 2026-12-19T13:00:00+08:00。');
  }
  return { start_utc: from, end_utc: to };
}

// 旧 monitor 用 id 关联逐号回报。禁止两个不同入口共用同一个 id。
function coverage(accounts, workers) {
  if (!Array.isArray(accounts) || accounts.length !== 180) throw Error('专业库 V1 需要完整的 180 个入口。');
  if (workers !== undefined && (!Number.isSafeInteger(workers) || workers < 1 || workers > 180)) {
    throw Error('分组数 workers 须为 1 至 180 的整数，包含主任务。');
  }
  const seen = new Set();
  const rows = accounts.map((a, i) => {
    const id = text(a?.id), name = text(a?.name);
    const country = text(a?.country || a?.market), url = text(a?.url || a?.profile).replace(/\/$/, '');
    const platform = a?.platform === 'TikTok' ? 'tt' : a?.platform === '小红书' ? 'xh' : a?.platform;
    if (!/^[\w.-]+$/.test(id) || !name || !markets.includes(country) || !['tt', 'xh'].includes(platform)) {
      throw Error('第 ' + (i + 1) + ' 个入口缺少有效的 id、name、country 或 platform。');
    }
    if (seen.has(id.toLowerCase())) throw Error('入口 id 重复，无法匹配逐号回报 · ' + id);
    seen.add(id.toLowerCase());
    const home = platform === 'tt' ? 'https://www.tiktok.com/@' : 'https://www.xiaohongshu.com/user/profile/';
    if (url !== home + id) throw Error('主页与平台或入口 id 不符 · ' + id);
    const worker = workers === undefined ? a.worker : i % workers + 1;
    if (!Number.isSafeInteger(worker) || worker < 1 || worker > 180) throw Error('分组号无效 · ' + id);
    return { id, name, country, market: country, platform, url, tier: text(a.tier), worker, status: 'pending' };
  });
  if (markets.some(m => rows.filter(a => a.market === m).length !== 60)) throw Error('专业库 V1 要求中日韩各 60 个入口。');
  const pool = new Map(loadPool().accounts.map(a => [a.id, a]));
  for (const row of rows) {
    const original = pool.get(row.id);
    if (!original || ['country', 'name', 'platform', 'url'].some(key => row[key] !== original[key])
        || (row.tier && row.tier !== original.tier)) {
      throw Error('与专业库 V1 固定名单不符 · ' + row.id);
    }
    row.tier = original.tier;
  }
  return rows;
}

function create(dir, options) {
  if (!options || typeof options !== 'object') throw Error('请提供 accounts、workers、from 和 to。');
  const plan = coverage(options.accounts, options.workers === undefined ? 1 : options.workers);
  const post_window = postWindow(options.from, options.to);
  const defaults = JSON.parse(fs.readFileSync(path.join(project, 'config/comment-search-defaults.json'), 'utf8').replace(/^\uFEFF/, ''));
  const paths = {
    qa: path.join(project, 'AGENTS.md'),
    market: path.join(project, poolFile),
    search_module: path.join(project, 'README.md'),
    test_card: path.join(project, 'CHARACTER_BIBLE.md'),
    coverage: path.join(dir, 'coverage.json'),
    ledger: path.join(dir, 'ledger.json'),
    continuation: path.join(dir, 'continuation.md'),
    library: path.join(dir, 'comment-core-library.json'),
    active_session: path.join(dir, 'session.json')
  };
  // 作品发布时间范围不授权浏览。preflight 单独读取执行时限 window。
  const common = {
    pool_version: 'V1', post_window, window: { start_utc: null, end_utc: null },
    instruction_revision: 'pro-v1-180-24h', search_module_version: defaults.search_module_version,
    created_at_utc: new Date().toISOString()
  };
  const rules = [
    '仅查专业库 V1 的 180 个入口，每日一次，作品发布时间在 post_window 起点之后、终点及以前，排除置顶。记录发布时间、读取时间和可见计数的原始口径。',
    '主任务先验证真实页面可读，按实际能独立操作的页面分工。按 README 第零项先静音看首秒，再听原声。逐帖核相对表现、可复用瞬间、主看点和观众回报，分榜后比较综合榜内核。'
  ];
  const config = {
    ...defaults, ...common, phase: 'paused_not_started', project_root: project, paths,
    root: { name: poolFile, status: 'full_pool' },
    gates: { ...defaults.gates, days: 1, hours: 24, markets, platform_order: ['TikTok', '小红书'] },
    latest_user_rules: rules, skill_path: path.join(project, '.agents/skills/zaizai-comment-core-search/SKILL.md'),
    external_action_authorization: {
      follow_suitable_accounts: false, like_suitable_stored_posts: false,
      like_selected_relevant_evidence_comments: false, preserve_already_liked: true,
      verify_and_log_state: true, comment_follow_message_repost_upload_spend: false
    },
    owned_browser: null, pending: ['尚未启动。请先核验本轮授权、执行时限和可独立操作的页面。']
  };
  const session = {
    ...common, state: config.phase, actual_completed: false, active_test: null,
    latest_completed_test: null, latest_notified_test: null
  };
  const handoff = [
    '# 专业库 V1 · 建档时已分组，尚未启动',
    '作品窗口（UTC）为 (' + post_window.start_utc + ', ' + post_window.end_utc + ']。',
    ...rules, '第 1 组为主任务。主任务查询平台后登记 agents.ndjson。运行中超过 90 秒未核验会转为状态未知。',
    '各组逐号提交完整记录到 w组号.json。读取时间、发布时间和边界时间请注明时区。已核须记录主页、读取时间、依据和 24 小时边界。截断或受阻分别登记。请保留同组的提交凭据。',
    '从项目目录运行 `node studio/bridge/record.cjs --help` 查看登记方法。各组统一使用该命令，避免同时手工改写。'
  ].join('\n\n') + '\n';
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!stat) fs.mkdirSync(dir);
  else if (!stat.isDirectory() || fs.readdirSync(dir).length) throw Error('请使用空目录，已保留原有记录。');
  const put = (p, value) => fs.writeFileSync(p, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  put(paths.coverage, plan);
  put(paths.ledger, { cycles: [], sources: {}, boundary: '本轮尚无观察记录。' });
  put(paths.library, { schema_version: 'zaizai-comment-core-library-v1', posts: [], cores: [], boundary: '本轮尚无作品和内核。' });
  put(paths.continuation, handoff);
  put(paths.active_session, session);
  // 最后发布配置，读取端不会将未写完的分工表识别为完整新轮。
  put(path.join(dir, 'search-current.json'), config);
}

module.exports = { text, relative, instant, postWindow, coverage, create };
