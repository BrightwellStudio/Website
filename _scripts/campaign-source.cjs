const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r\n','\n').trim();
const build = file => '(() => {\n' + read('campaign.js') + '\n  document.addEventListener(\'DOMContentLoaded\', () => {\n' + '    ' + read(file) + '\n  });\n})();\n';
module.exports = {
  signup: '\n' + build('signup.js'),
  head: '\n' + read('theme.js') + '\n' + build('campaign-links.js')
};
