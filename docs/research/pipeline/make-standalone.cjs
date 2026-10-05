'use strict';
const fs = require('node:fs');
const path = require('node:path');
function runtimeScriptNames(template){
  const names=[...template.matchAll(/<script defer src="\.\/([a-z0-9-]+\.js)"><\/script>/g)].map(m=>m[1]);
  if(names[0]!=='data.js'||names[1]!=='core.js'||names.at(-1)!=='app.js'||!names.includes('presence-data.js')||!names.includes('presence-core.js')||!names.includes('presence-view.js'))throw new Error('Standalone build: expected runtime resource marker missing or order invalid');
  if(new Set(names).size!==names.length)throw new Error('Standalone build: duplicate runtime resource');
  return names;
}
const scriptNames=runtimeScriptNames(fs.readFileSync(path.join(require('./paths.cjs').site,'index.html'),'utf8'));
function bundleHTML(template, css, scripts) {
  let html = template;
  const names=runtimeScriptNames(template),required=['styles.css',...names];
  if (!Array.isArray(scripts) || scripts.length !== names.length) throw new Error('Standalone build: expected all '+names.length+' runtime scripts');
  // Inline classic scripts run after the full body exists. Escape HTML closing delimiters.
  for (const name of required) {
    const marker = name === 'styles.css' ? '<link rel="stylesheet" href="./styles.css">' : '<script defer src="./' + name + '"></script>';
    if (!html.includes(marker)) throw new Error('Standalone build: expected resource marker missing for ' + name);
    html = html.replace(marker, () => name === 'styles.css' ? '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>' : '');
  }
  const inline = scripts.map((script, i) => '<script>\n/* bundled ' + required[i + 1] + ' */\n' + script.replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n');
  if (!html.includes('</body>')) throw new Error('Standalone build: missing body end');
  return html.replace('</body>', () => inline + '\n</body>');
}
function standaloneHTML(siteDir) {
  const html = fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(siteDir, 'styles.css'), 'utf8');
  const scripts = runtimeScriptNames(html).map(name => fs.readFileSync(path.join(siteDir, name), 'utf8'));
  return bundleHTML(html, css, scripts);
}
function writeStandalone(siteDir = require('./paths.cjs').site) {
  const html = standaloneHTML(siteDir);
  fs.writeFileSync(path.join(siteDir, 'standalone.html'), html, 'utf8');
  return Buffer.byteLength(html);
}
if (require.main === module) console.log('standalone.html generated: ' + writeStandalone() + ' bytes; no server required.');
module.exports = { scriptNames, runtimeScriptNames, bundleHTML, standaloneHTML, writeStandalone };
