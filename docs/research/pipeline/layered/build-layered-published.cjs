'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Package = require('./make-layered-package.cjs');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const DEFAULT_SOURCE = fs.existsSync(path.resolve(__dirname, '../../site')) ? path.resolve(__dirname, '../../site') : path.resolve(__dirname, '../../explorer');
const DEFAULT_MANIFEST = path.join(__dirname, 'published-runtime-manifest.json');
function inputFiles(sourceDir) {
  const inventory = JSON.parse(fs.readFileSync(path.join(sourceDir, 'layered-native-chunks.json')));
  const chunks = Package.validateChunks(inventory);
  return { inventory, files: ['core.js', 'layered-native.module.css', 'layered-native-chunks.json', ...chunks, 'layered-native-core.js', 'layered-native-view.js'] };
}
function writePublishedManifest(sourceDir = DEFAULT_SOURCE, manifestFile = DEFAULT_MANIFEST) {
  const { inventory, files } = inputFiles(sourceDir);
  const composed = Package.compose(sourceDir);
  const manifest = { schemaVersion: 1, kind: 'reviewed_published_runtime_reproduction', preparedAt: new Date().toISOString(), sourceBuildAt: composed.data.builtAt,
    dataSha256: inventory.sha256, frozenManifestHash: composed.data.manifestHash,
    scope: 'Reproduction of an already-reviewed publication projection only; this file is an integrity inventory, not a semantic publication approval.',
    entries: files.map(file => ({ file, bytes: fs.statSync(path.join(sourceDir, file)).size, sha256: sha(fs.readFileSync(path.join(sourceDir, file))) })) };
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}
function validateInputs(sourceDir, manifestFile) {
  const manifest = JSON.parse(fs.readFileSync(manifestFile));
  if (manifest.schemaVersion !== 1 || manifest.kind !== 'reviewed_published_runtime_reproduction' || !Array.isArray(manifest.entries)) throw new Error('Unrecognized published reproduction manifest');
  const { inventory, files } = inputFiles(sourceDir);
  if (manifest.dataSha256 !== inventory.sha256) throw new Error('Published data hash changed');
  if (manifest.entries.length !== files.length || new Set(manifest.entries.map(e => e.file)).size !== files.length) throw new Error('Duplicate or missing manifest files');
  for (const e of manifest.entries) {
    if (path.basename(e.file) !== e.file || !files.includes(e.file)) throw new Error('Unexpected publication file');
    const bytes = fs.readFileSync(path.join(sourceDir, e.file));
    if (bytes.length !== e.bytes || sha(bytes) !== e.sha256) throw new Error('Published source hash mismatch: ' + e.file);
  }
  const composed = Package.compose(sourceDir);
  if (composed.data.manifestHash !== manifest.frozenManifestHash) throw new Error('Frozen identity frame changed');
  return { manifest, files, data: composed.data };
}
function rebuild({ sourceDir = DEFAULT_SOURCE, manifestFile = DEFAULT_MANIFEST, outputDir = path.resolve('layered-published-output') } = {}) {
  sourceDir = path.resolve(sourceDir); outputDir = path.resolve(outputDir);
  if (outputDir === sourceDir || outputDir.startsWith(sourceDir + path.sep)) throw new Error('Refusing to overwrite or write inside source runtime directory');
  if (fs.existsSync(outputDir)) throw new Error('Output directory already exists; choose a new versioned directory');
  const checked = validateInputs(sourceDir, manifestFile);
  fs.mkdirSync(outputDir, { recursive: true });
  checked.files.forEach(f => fs.copyFileSync(path.join(sourceDir, f), path.join(outputDir, f)));
  const packageReport = Package.writeLayeredPackage(outputDir, path.join(outputDir, 'layered-package-report.json'));
  // The small loader preserves the runtime directory as a package alongside the offline page.
  fs.writeFileSync(path.join(outputDir, 'index.html'), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>本轮 KOC / KOL 发布资料</title><meta http-equiv="refresh" content="0;url=layered-standalone.html"><p><a href="layered-standalone.html">打开本轮离线研究页面</a></p><p>这只是已审发布资料的复建，不是原站采集复跑。</p></html>\n');
  const report = { schemaVersion: 1, rebuiltAt: new Date().toISOString(), kind: 'published_reproduction_only', sourceManifestSha256: sha(fs.readFileSync(manifestFile)), dataSha256: checked.manifest.dataSha256,
    sourceBuildAt: checked.manifest.sourceBuildAt, copiedFiles: checked.files.length, generated: ['index.html', 'layered-standalone.html', 'layered-standalone.zip', 'layered-package-report.json'],
    outputs: packageReport.outputs, rawNativeSourcesRequired: false, semanticApprovalPerformed: false, newObservationClaimed: false,
    limitations: ['仅复建已批准发布投影，不能复跑原站取证或验证未上传原件。', '源/输出SHA证明完整性，不是来源真实性或语义批准。', '新增采集、总结或事件文字仍须本地原始证据绑定和真实字段审阅；不能靠生成此清单跳过批准。', '未接受任意JSON输入为已审记录。新版本应先走原本地审阅与最小化投影，再从已发布runtime建立新清单。'] };
  fs.writeFileSync(path.join(outputDir, 'build-report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (require.main === module) {
  const args = process.argv.slice(2), option = key => { const i = args.indexOf(key); return i < 0 ? undefined : path.resolve(args[i + 1]); };
  if (args.includes('--record-current-published-manifest')) console.log(JSON.stringify(writePublishedManifest(option('--source-dir'), option('--manifest')), null, 2));
  else console.log(JSON.stringify(rebuild({ sourceDir: option('--source-dir'), manifestFile: option('--manifest'), outputDir: option('--output-dir') }), null, 2));
}
module.exports = { writePublishedManifest, validateInputs, rebuild };
