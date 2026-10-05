'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),zlib=require('node:zlib');
const {chunksFor}=require('./presence-chunks.cjs'),{presenceHTML}=require('./make-presence-package.cjs'),{singleZip,crc32}=require('./zip-single.cjs');
const site=require('./paths.cjs').site,data=JSON.parse(fs.readFileSync(path.join(site,'presence-snapshot.json'),'utf8'));
let passed=0;function test(name,fn){fn();console.log('PASS '+name);passed++;}
test('transport chunks reconstruct every observation, original raw source and audited summary exactly',()=>{
 const files=chunksFor(data),context={window:{}};for(const f of files){vm.runInNewContext(f.code,context);assert.ok(Buffer.byteLength(JSON.stringify({repository_full_name:'lee164d/zaizai',content:f.code,encoding:'utf-8'}))<900000);}assert.equal(JSON.stringify(context.window.RESEARCH_PRESENCE_DATA),JSON.stringify(data));assert.ok(!('RESEARCH_PRESENCE_JSON_CHUNKS' in context.window));
});
test('chunk boundaries and HTML delimiter escapes preserve Unicode and hostile source text',()=>{
 const fixture={test:'数据🐈'.repeat(70000)+'</script><!--\u2028\u2029"\\',nested:['$&',"$'",'$`']};const files=chunksFor(fixture),ctx={window:{}};assert.ok(files.length>3);files.forEach(f=>{assert.ok(!f.code.includes('</script>'));vm.runInNewContext(f.code,ctx);});assert.equal(JSON.stringify(ctx.window.RESEARCH_PRESENCE_DATA),JSON.stringify(fixture));
});
test('only-presence offline HTML declares scope and embeds no old research snapshot or external resource',()=>{
 const html=presenceHTML(site);assert.match(html,/仅含本轮首屏/);assert.doesNotMatch(html,/window\.RESEARCH_DATA\s*=|<script[^>]*src=|<link[^>]*stylesheet/);assert.match(html,/isolated:true/);
 const scripts=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)].map(m=>m[1]);scripts.forEach(s=>new vm.Script(s));const ctx={window:{}};scripts.filter(s=>s.includes('/* bundled presence-data')).forEach(s=>vm.runInNewContext(s,ctx));assert.equal(JSON.stringify(ctx.window.RESEARCH_PRESENCE_DATA),JSON.stringify(data));
});
test('small offline ZIP is deterministic, CRC-valid, lossless and below actual Base64 request bound',()=>{
 const original=Buffer.from(presenceHTML(site)),zip=singleZip('presence-standalone.html',original),nameBytes=zip.readUInt16LE(26),extra=zip.readUInt16LE(28),size=zip.readUInt32LE(18),offset=30+nameBytes+extra;
 assert.equal(zip.readUInt32LE(0),0x04034b50);assert.equal(zip.readUInt32LE(14),crc32(original));assert.ok(zlib.inflateRawSync(zip.subarray(offset,offset+size)).equals(original));assert.ok(singleZip('presence-standalone.html',original).equals(zip));assert.ok(Buffer.byteLength(JSON.stringify({repository_full_name:'lee164d/zaizai',content:zip.toString('base64'),encoding:'base64'}))<1000000);assert.throws(()=>singleZip('../bad.html',original),/Unsafe/);
});
console.log(passed+' presence transport/package checks passed; no browser or network.');
