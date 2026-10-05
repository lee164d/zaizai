'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {scriptNames,bundleHTML,standaloneHTML}=require('./make-standalone.cjs');
const site=require('./paths.cjs').site;
const html=fs.readFileSync(path.join(site,'standalone.html'),'utf8');
const inline=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let passed=0;const test=(name,run)=>{run();passed++;console.log('PASS '+name);};
test('single file embeds all runtime resources and scripts execute after markup',()=>{
 assert.equal(inline.length,scriptNames.length);assert.ok(!/<script\b[^>]*\bsrc=/i.test(html));
 assert.ok(!/<link\b[^>]*stylesheet/i.test(html));
 assert.ok(html.indexOf('<script>')>html.indexOf('id="account-dialog"'));
 assert.equal(standaloneHTML(site),html);
});
test('all inline code parses and embedded data exactly matches snapshot',()=>{
 inline.forEach(script=>new vm.Script(script));const ctx={window:{}};
 vm.runInNewContext(inline[0],ctx);
 assert.equal(JSON.stringify(ctx.window.RESEARCH_DATA),JSON.stringify(JSON.parse(fs.readFileSync(path.join(site,'snapshot.json'),'utf8'))));
 const presenceContext={window:{}};inline.filter(s=>s.includes('/* bundled presence-data')).forEach(s=>vm.runInNewContext(s,presenceContext));
 assert.equal(JSON.stringify(presenceContext.window.RESEARCH_PRESENCE_DATA),JSON.stringify(JSON.parse(fs.readFileSync(path.join(site,'presence-snapshot.json'),'utf8'))));
});
test('HTML closing sequences and replacement-dollar patterns cannot break or alter data strings',()=>{
 const raw='<script>bad()</script> $& $` $\' <!-- SYNTHETIC';
 const template=fs.readFileSync(path.join(site,'index.html'),'utf8');
 const packed=bundleHTML(template,'body{color:black}', scriptNames.map((_,i)=>i===0?'window.RESEARCH_DATA='+JSON.stringify({raw})+';':'void 0;'));
 const scripts=[...packed.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.length,scriptNames.length);const ctx={window:{}};vm.runInNewContext(scripts[0],ctx);
 assert.equal(ctx.window.RESEARCH_DATA.raw,raw);
});
test('missing resource markers fail rather than quietly create a broken download',()=>{
 assert.throws(()=>bundleHTML('<body></body>','',scriptNames.map(()=>'')),/marker missing/);
});
console.log(passed+' standalone packaging checks passed; no browser or network.');
