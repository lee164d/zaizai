'use strict';
const fs=require('node:fs'),path=require('node:path');
const {singleZip}=require('./zip-single.cjs');
function presenceHTML(siteDir=require('./paths.cjs').site){
  const read=n=>fs.readFileSync(path.join(siteDir,n),'utf8');
  const chunks=JSON.parse(read('presence-chunks.json')).files;
  if(!chunks.length||chunks[0]!=='presence-data.js'||chunks.at(-1)!=='presence-data-final.js'||chunks.some(n=>!/^presence-data(?:-\d+|-final)?\.js$/.test(n)))throw Error('Invalid presence chunks manifest');
  const names=['core.js',...chunks,'presence-core.js','presence-view.js'];
  const scripts=names.map(name=>'<script>\n/* bundled '+name+' */\n'+read(name).replace(/<\/script/gi,'<\\/script')+'\n</script>').join('\n');
  const boot=`(function(){'use strict';const search=document.getElementById('presence-search'),content=document.getElementById('presence-content'),meta=document.getElementById('presence-meta');function render(){content.replaceChildren(window.ResearchPresenceView.render({query:search.value,rerender:render,isolated:true}));const m=window.ResearchPresenceView.metadata();meta.textContent=m.status+' · '+window.ResearchCore.timeLabel(m.observedAt)+' · '+m.origin;}search.addEventListener('input',render);render();})();`;
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>在在研究 · 本轮账号感知</title><style>\n'+read('styles.css').replace(/<\/style/gi,'<\\/style')+'\n.presence-standalone-shell{max-width:1500px;margin:auto}.presence-standalone-shell #main{padding:24px;min-width:0}.presence-standalone-shell h1{margin:0 0 12px}.presence-standalone-shell input{width:100%;padding:12px;border:1px solid var(--line,#ddd);border-radius:8px;margin:12px 0}\n</style></head><body><div class="presence-standalone-shell"><main id="main"><div class="eyebrow">ZAIZAI / ACCOUNT PRESENCE</div><h1>账号感知 · 固定48槽</h1><p>此离线包仅含本轮首屏与默认评论窗口。完整研究工作台及历史资料仍在仓库 docs/research/explorer/；本包不合并旧353账号池、282卡、176评论。</p><p id="presence-meta" class="quiet"></p><label for="presence-search">搜索本轮账号、标题与独立一句话</label><input id="presence-search" type="search" placeholder="输入关键词；清空可恢复48个固定入口"><div id="presence-content"></div><noscript>此离线交互页需要JavaScript；不会自动请求外网。</noscript></main></div>\n'+scripts+'\n<script>\n'+boot+'\n</script>\n</body></html>\n';
}
function writePresencePackage(siteDir=require('./paths.cjs').site){
  const html=Buffer.from(presenceHTML(siteDir));const zip=singleZip('presence-standalone.html',html);
  fs.writeFileSync(path.join(siteDir,'presence-standalone.html'),html);fs.writeFileSync(path.join(siteDir,'presence-standalone.zip'),zip);
  const payloadBytes=Buffer.byteLength(JSON.stringify({repository_full_name:'lee164d/zaizai',content:zip.toString('base64'),encoding:'base64'}));
  if(payloadBytes>=1000000)throw Error('Presence ZIP upload JSON exceeds 1,000,000 bytes: '+payloadBytes);
  return {htmlBytes:html.length,zipBytes:zip.length,base64ToolPayloadBytes:payloadBytes,scope:'account_presence_only'};
}
if(require.main===module)console.log(JSON.stringify(writePresencePackage(),null,2));
module.exports={presenceHTML,writePresencePackage};
