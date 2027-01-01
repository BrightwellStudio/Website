const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r\n','\n').trim();
const base = read('tiktok-base.js');
if (base.split('ttq.page();').length !== 2) throw Error('Expected one pixel page call');
const pixelId = base.match(/ttq\.load\('([A-Z0-9]+)'\)/)?.[1];
if (!pixelId) throw Error('Expected a public TikTok pixel ID');
const lead = base.replace('ttq.page();', "ttq.track('Lead', {content_name: waitlist});");
const meta = read('meta.js');
const permission = meta + '\n' + read('lead-permission.js');
const build = file => '(() => {\n' + (file === 'signup.js' ? permission + '\n' : '') + read('campaign.js') + '\n  document.addEventListener(\'DOMContentLoaded\', () => {\n' + '    ' + read(file) + '\n  });\n})();\n';
// Keep the base snippet out of the legal pages. Both versions share the same controls.
const head = tracking => [
  '', read('theme.js'), read('menus.js'), ...(tracking ? [read('studio.js')] : []), read('ad-choices.js'),
  tracking ? 'configureAdChoices(() => {\n' + base + `\n}, /^${pixelId}_[0-9]{10}$/);` : 'configureAdChoices(null);',
  meta, read('meta-choices.js'), build('campaign-links.js'), 'configureMetaChoices(' + tracking + ');'
].join('\n');
module.exports = {
  signup: '\n' + read('theme.js') + '\n' + build('signup.js'),
  confirmation: ['',read('theme.js'),'(() => {', permission, read('confirmation.js'), lead, '})();'].join('\n'),
  head: head(true),
  legalHead: head(false),
  notice: read('ad-choices.html.inc')
};
