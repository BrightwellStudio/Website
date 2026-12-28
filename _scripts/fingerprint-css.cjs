// Publish a single immutable Prism stylesheet. Retain previous versions for cached pages.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'assets/prism.css'));
const hash = crypto.createHash('sha256').update(css).digest('hex').slice(0,12);
const name = 'prism.' + hash + '.css';
const dest = path.join(root, 'assets', name);
if (fs.existsSync(dest) && !fs.readFileSync(dest).equals(css)) throw new Error('CSS fingerprint collision');
fs.writeFileSync(dest, css);
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>https:\/\/brightwell\.studio\/([^<]*)<\/loc>/g)].map(m => m[1]);
routes.push('development/lifenook/', 'development/business/');
if (!routes.includes('')) throw new Error('Expected homepage in sitemap');
for (const route of routes) {
  if (!/^(?:[a-z0-9-]+\/)*$/.test(route)) throw new Error('Unexpected public route');
  const file = path.join(root, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const link = /(<link rel="stylesheet" href="(?:\.\.\/)*assets\/)(?:site|sage|prism)(?:\.[a-f0-9]{12})?\.css(?:\?v=[0-9a-f]+)?(">)/g;
  if ([...html.matchAll(link)].length !== 1) throw new Error(route + ': expected precisely one stylesheet');
  fs.writeFileSync(file, html.replace(link, (_, prefix, suffix) => prefix + name + suffix));
}
console.log(routes.length + ' pages reference assets/' + name);
