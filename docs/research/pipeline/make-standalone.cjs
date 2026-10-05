'use strict';
const fs = require('node:fs');
const path = require('node:path');
const required = ['styles.css', 'data.js', 'core.js', 'app.js'];
function bundleHTML(template, css, scripts) {
  let html = template;
  if (!Array.isArray(scripts) || scripts.length !== 3) throw new Error('Standalone build: expected data/core/app scripts');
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
  const scripts = ['data.js', 'core.js', 'app.js'].map(name => fs.readFileSync(path.join(siteDir, name), 'utf8'));
  return bundleHTML(html, css, scripts);
}
function writeStandalone(siteDir = require('./paths.cjs').site) {
  const html = standaloneHTML(siteDir);
  fs.writeFileSync(path.join(siteDir, 'standalone.html'), html, 'utf8');
  return Buffer.byteLength(html);
}
if (require.main === module) console.log('standalone.html generated: ' + writeStandalone() + ' bytes; no server required.');
module.exports = { bundleHTML, standaloneHTML, writeStandalone };
