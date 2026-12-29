const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r\n','\n').trim();
const build = file => '(() => {\n' + read('campaign.js') + '\n  document.addEventListener(\'DOMContentLoaded\', () => {\n' + '    ' + read(file) + '\n  });\n})();\n';
// Keep the base snippet out of the legal pages. Both versions share the same controls.
const head = tracking => [
  '', read('theme.js'), read('ad-choices.js'),
  tracking ? 'configureAdChoices(() => {\n' + read('tiktok-base.js') + '\n});' : 'configureAdChoices(null);',
  build('campaign-links.js')
].join('\n');
module.exports = {
  signup: '\n' + build('signup.js'),
  head: head(true),
  legalHead: head(false),
  notice: read('ad-choices.html.inc')
};
