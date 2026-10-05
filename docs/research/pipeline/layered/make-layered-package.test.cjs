'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const P = require('./make-layered-package.cjs');
const { crc32 } = require('../zip-single.cjs');
const site = fs.existsSync(path.resolve(__dirname, '../../site')) ? path.resolve(__dirname, '../../site') : path.resolve(__dirname, '../../explorer');
const hash = x => crypto.createHash('sha256').update(x).digest('hex');
const result = P.compose(site), inventory = JSON.parse(fs.readFileSync(path.join(site, 'layered-native-chunks.json')));
assert.equal(result.inventory.sha256, inventory.sha256);
assert.throws(() => P.validateChunks({ files: ['layered-native-data.js', '../escape.js', 'layered-native-data-final.js'], chunkCount: 1 }), /Unsafe/);
const reversed = structuredClone(inventory); [reversed.files[1], reversed.files[2]] = [reversed.files[2], reversed.files[1]]; assert.throws(() => P.validateChunks(reversed), /order/);
assert.throws(() => P.uploadBytes(Buffer.alloc(1000), 100), /exceeds/);
const escaped = P.inlineScript('globalThis.test = "</ScRiPt><b>not markup</b>";');
assert.equal(/<\/script/i.test(escaped), false); const escapeContext = {}; vm.runInNewContext(escaped, escapeContext); assert.equal(escapeContext.test, '</ScRiPt><b>not markup</b>');
assert.equal(/<\/style/i.test(P.inlineStyle('body::after{content:"</StYlE>"}')), false);
assert.equal(/<script\s+[^>]*src=/i.test(result.html), false);
assert.equal(/window\.RESEARCH_DATA\s*=/.test(result.html), false);
assert.equal(/window\.RESEARCH_PRESENCE_DATA\s*=/.test(result.html), false);
const oldFiles = ['standalone.zip', 'presence-standalone.zip'].filter(f => fs.existsSync(path.join(site, f)));
const oldHashes = Object.fromEntries(oldFiles.map(f => [f, hash(fs.readFileSync(path.join(site, f)))]));
const report = P.writeLayeredPackage(site);
oldFiles.forEach(f => assert.equal(hash(fs.readFileSync(path.join(site, f))), oldHashes[f]));
const zip = fs.readFileSync(path.join(site, 'layered-standalone.zip'));
assert.equal(zip.readUInt32LE(0), 0x04034b50);
const nameLength = zip.readUInt16LE(26), compressedSize = zip.readUInt32LE(18), payloadStart = 30 + nameLength;
assert.equal(zip.subarray(30, payloadStart).toString(), 'layered-standalone.html');
const htmlBytes = zlib.inflateRawSync(zip.subarray(payloadStart, payloadStart + compressedSize));
assert.equal(crc32(htmlBytes), zip.readUInt32LE(14));
assert.equal(htmlBytes.length, zip.readUInt32LE(22));
assert.equal(htmlBytes.toString(), result.html);
assert.equal(hash(htmlBytes), report.outputs.html.sha256);
assert.ok(report.outputs.zip.base64ToolPayloadBytes < 1000000);

class E {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.listeners = {}; this.attributes = {}; this.value = ''; this._text = ''; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => typeof c === 'string' ? c : c.textContent).join(''); }
  get childNodes() { return this.children; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this._text = ''; this.children = []; this.append(...children); }
  setAttribute(k, v) { this.attributes[k] = v; }
  addEventListener(k, fn) { this.listeners[k] = fn; }
  click() { this.listeners.click?.({ target: this }); }
  scrollIntoView() { this.scrolled = true; } focus() {} remove() {} after() {}
}
const ids = new Map(['micro-search', 'micro-content', 'micro-meta'].map(s => [s, new E('div')]));
function all(e) { return [e, ...e.children.filter(c => c instanceof E).flatMap(all)]; }
const win = { document: { createElement: tag => new E(tag), getElementById: id => ids.get(id), querySelector: s => all(ids.get('micro-content')).find(e => (e.className || '').split(' ').includes(s.slice(1))) }, requestAnimationFrame: fn => fn(), TextEncoder, URL, Blob, setTimeout: () => 0 };
win.window = win; vm.createContext(win);
const bodies = [...result.html.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map(m => m[1]);
assert.equal(bodies.length, result.sources.length + 1);
bodies.forEach(code => vm.runInContext(code, win));
assert.equal(JSON.stringify(win.RESEARCH_LAYERED_NATIVE_DATA), JSON.stringify(result.data));
assert.equal(win.RESEARCH_DATA, undefined);
assert.equal(win.RESEARCH_PRESENCE_DATA, undefined);
assert.equal(win.ResearchLayeredNativeCore.stats(win.RESEARCH_LAYERED_NATIVE_DATA).summariesPublished, 48);
const beforeIdentities = result.data.observations.map(o => [o.targetPublicId, o.sourceHash]);
assert.equal(JSON.stringify(Array.from(win.RESEARCH_LAYERED_NATIVE_DATA.observations, o => [o.targetPublicId, o.sourceHash])), JSON.stringify(beforeIdentities));
ids.get('micro-search').value = result.data.observations[0].targetPublicId; ids.get('micro-search').listeners.input();
assert.match(ids.get('micro-content').textContent, /显示 1 \/ 62/);
const nameButton = all(ids.get('micro-content')).find(e => e.className === 'micro-account-name'); nameButton.click();
assert.ok(win.document.querySelector('.micro-account-detail').scrolled);
for (const label of ['覆盖矩阵', '供应商入口池', '同事件对照', '旧48历史参考', '冻结槽与阅读']) all(ids.get('micro-content')).find(e => e.tagName === 'BUTTON' && e.textContent === label).click();
const docs = all(ids.get('micro-content')).filter(e => e.tagName === 'A' && e.href?.startsWith(P.DOCUMENT_BASE));
assert.equal(docs.length, 2);
assert.equal(report.methodDocumentsEmbedded, false);
report.sourceFiles.forEach(s => assert.equal(hash(fs.readFileSync(path.join(site, s.file))), s.sha256));
const testReport = { checkedAt: new Date().toISOString(), status: 'PASS', chunkCount: inventory.chunkCount, dataAndIdentityUnchanged: true, summaryCount: 48, zipCRCAndRoundtrip: true, oldArchivesUnchanged: oldFiles.length, runtimeSourceFilesUnchanged: report.sourceFiles.length, inMemoryDOMSearchAndFiveSections: true, zipBytes: zip.length, payloadBytes: report.outputs.zip.base64ToolPayloadBytes, browserVisualQA: 'not performed' };
fs.writeFileSync(path.join(__dirname, 'package-test-report.json'), JSON.stringify(testReport, null, 2) + '\n');
console.log(JSON.stringify(testReport));
