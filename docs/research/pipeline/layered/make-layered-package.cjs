'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { singleZip } = require('../zip-single.cjs');
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const DEFAULT_SITE = fs.existsSync(path.resolve(__dirname, '../../site')) ? path.resolve(__dirname, '../../site') : path.resolve(__dirname, '../../explorer');
const DOCUMENT_BASE = 'https://github.com/lee164d/zaizai/blob/main/docs/research/data/xhs-layered-2026-10-06/';
function validateChunks(inventory) {
  if (!Array.isArray(inventory.files) || inventory.files.length < 3) throw new Error('Missing layered chunk inventory');
  const expected = ['layered-native-data.js', ...Array.from({ length: inventory.files.length - 2 }, (_, i) => 'layered-native-data-' + String(i + 1).padStart(3, '0') + '.js'), 'layered-native-data-final.js'];
  if (inventory.chunkCount !== expected.length - 2 || inventory.files.some((f, i) => f !== expected[i])) throw new Error('Unsafe or non-contiguous layered chunk order');
  return inventory.files;
}
function inlineScript(code) { return code.replace(/<\/script/gi, match => match.replace('/', '\\/')); }
function inlineStyle(css) { return css.replace(/<\/style/gi, match => match.replace('/', '\\/')); }
function uploadBytes(zip, maximum = 1000000) {
  const bytes = Buffer.byteLength(JSON.stringify({ repository_full_name: 'lee164d/zaizai', content: zip.toString('base64'), encoding: 'base64' }));
  if (bytes >= maximum) throw new Error('Layered ZIP upload JSON exceeds limit: ' + bytes);
  return bytes;
}
function compose(siteDir = DEFAULT_SITE) {
  const read = f => fs.readFileSync(path.join(siteDir, f), 'utf8');
  const inventory = JSON.parse(read('layered-native-chunks.json'));
  const chunks = validateChunks(inventory);
  const names = ['core.js', ...chunks, 'layered-native-core.js', 'layered-native-view.js'];
  const sources = names.map(file => ({ file, bytes: fs.statSync(path.join(siteDir, file)).size, sha256: sha(fs.readFileSync(path.join(siteDir, file))) }));
  const context = { window: {} }; vm.createContext(context);
  chunks.forEach(f => vm.runInContext(read(f), context, { filename: f }));
  const data = context.window.RESEARCH_LAYERED_NATIVE_DATA;
  const serialized = JSON.stringify(data);
  if (sha(serialized) !== inventory.sha256) throw new Error('Layered chunk data hash mismatch');
  const scripts = names.map(name => {
    let code = read(name);
    if (name === 'layered-native-view.js') {
      const prefix = "'../data/xhs-layered-2026-10-06/'";
      if (code.split(prefix).length !== 2) throw new Error('Method-link adapter expected one reviewed relative prefix');
      code = code.replace(prefix, JSON.stringify(DOCUMENT_BASE));
    }
    return '<script>\n/* bundled ' + name + ' */\n' + inlineScript(code) + '\n</script>';
  }).join('\n');
  const boot = `(function(){'use strict';const search=document.getElementById('micro-search'),content=document.getElementById('micro-content'),meta=document.getElementById('micro-meta');function render(){content.replaceChildren(window.ResearchLayeredNativeView.render({query:search.value,rerender:render}));const m=window.ResearchLayeredNativeView.metadata();meta.textContent=m.status+' · '+window.ResearchCore.timeLabel(m.observedAt)+' · '+m.origin;}search.addEventListener('input',render);render();})();`;
  const css = read('layered-native.module.css');
  const shellCSS = 'body{margin:0;background:#f7f5ef;color:#282923;font:15px/1.65 system-ui,-apple-system,"Microsoft YaHei",sans-serif}.layered-standalone-shell{max-width:1240px;margin:auto;padding:24px 30px;box-sizing:border-box}.layered-standalone-shell h1{font-size:30px;line-height:1.3;margin:0 0 12px}.layered-package-scope{color:#696a61;font-size:13px}.layered-package-search{display:block;margin:20px 0}.layered-package-search input{display:block;width:100%;box-sizing:border-box;margin-top:7px;padding:11px;border:1px solid #deded4;border-radius:7px;font:inherit}.layered-skip{position:absolute;left:-9999px}.layered-skip:focus{left:12px;top:12px;background:white;padding:10px}@media(max-width:650px){.layered-standalone-shell{padding:16px}}';
  const html = '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>在在研究 · 本轮 KOC / KOL 对照</title><style>\n' + inlineStyle(css + '\n' + shellCSS) + '\n</style></head><body><a class="layered-skip" href="#micro-content">跳至研究内容</a><main class="layered-standalone-shell"><header><h1>本轮 KOC / KOL 对照</h1><p class="layered-package-scope">本包仅加载本轮分层快照与其中的旧48账号最小历史索引，不包含旧353账号主研究、旧账号感知完整记录或本地原始材料。页面可离线搜索、筛选和查看详情，不会自动抓取或同步数据。</p><p class="layered-package-scope">本轮方法与两项有限事件核验文稿未打入本包：页面文档链接指向 GitHub，需联网及该私有仓库访问权限；原平台链接也可能需要登录。完整仓库目录另提供方法文件。本轮核心统计不并入补充核验的评论位置。</p><p id="micro-meta" class="layered-package-scope"></p></header><label class="layered-package-search" for="micro-search">搜索本轮账号、公开号、类目和已审一句话<input type="search" id="micro-search" placeholder="输入关键词；清空恢复全部计划槽" autocomplete="off"></label><div id="micro-content" tabindex="-1"></div><noscript>交互筛选需要 JavaScript；本包不自动请求外网。</noscript></main>\n' + scripts + '\n<script>\n' + boot + '\n</script>\n</body></html>\n';
  return { html, data, sources, inventory, methodLinkMode: 'github_private_repository_online_required' };
}
function writeLayeredPackage(siteDir = DEFAULT_SITE, reportFile = path.join(__dirname, 'package-report.json')) {
  const historicalNames = ['standalone.zip', 'presence-standalone.zip'];
  const historical = historicalNames.filter(f => fs.existsSync(path.join(siteDir, f))).map(file => ({ file, sha256: sha(fs.readFileSync(path.join(siteDir, file))) }));
  const result = compose(siteDir), html = Buffer.from(result.html), zip = singleZip('layered-standalone.html', html);
  const payload = uploadBytes(zip); // Gate before writing either output.
  fs.writeFileSync(path.join(siteDir, 'layered-standalone.html'), html);
  fs.writeFileSync(path.join(siteDir, 'layered-standalone.zip'), zip);
  historical.forEach(e => { if (e.sha256 !== sha(fs.readFileSync(path.join(siteDir, e.file)))) throw new Error('Historical archive unexpectedly changed'); });
  const C = require(path.join(siteDir, 'layered-native-core.js'));
  const report = { schemaVersion: 1, packagedAt: new Date().toISOString(), sourceBuildAt: result.data.builtAt, observedThrough: result.data.observedThrough, manifestHash: result.data.manifestHash, dataSha256: result.inventory.sha256,
    scope: 'current_layered_snapshot_with_minimal_historical_index_only', sourceDirectories: { runtime: 'docs/research/explorer (or the explicit --site-dir local directory)' },
    outputs: { html: { file: 'layered-standalone.html', bytes: html.length, sha256: sha(html), uploadToGitHub: false }, zip: { file: 'layered-standalone.zip', bytes: zip.length, sha256: sha(zip), uploadToGitHub: true, base64ToolPayloadBytes: payload } },
    sourceFiles: result.sources, chunkCount: result.inventory.chunkCount, dataStatistics: C.stats(result.data), oldResearchDataLoaded: false, originalSourceDataEmbedded: false,
    browserVisualQA: 'pending_root_CUA', methodLinkMode: result.methodLinkMode, methodDocumentsEmbedded: false, externalLinksRequireNetworkAndPossiblyLogin: true, historicalArchivesUnchanged: historical };
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (require.main === module) { const args = process.argv.slice(2), arg = key => { const i = args.indexOf(key); return i < 0 ? undefined : path.resolve(args[i + 1]); }; console.log(JSON.stringify(writeLayeredPackage(arg('--site-dir'), arg('--report')), null, 2)); }
module.exports = { compose, validateChunks, inlineScript, inlineStyle, uploadBytes, writeLayeredPackage, DOCUMENT_BASE };
