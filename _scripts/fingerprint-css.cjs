// Keep studio and policy styles independently versioned. Retain previous versions for cached pages.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
function publishCss(family) {
 const css = fs.readFileSync(path.join(root,'assets',family+'.css'));
 const hash = crypto.createHash('sha256').update(css).digest('hex').slice(0,12);
 const name = family + '.' + hash + '.css';
 const dest = path.join(root, 'assets', name);
 if (fs.existsSync(dest) && !fs.readFileSync(dest).equals(css)) throw new Error('CSS fingerprint collision');
 fs.writeFileSync(dest, css);
 return name;
}
const studioCss=publishCss('space'), legalCss=publishCss('prism');
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>https:\/\/brightwell\.studio\/([^<]*)<\/loc>/g)].map(m => m[1]);
routes.push('development/', 'development/lifenook/', 'development/business/');
if (!routes.includes('')) throw new Error('Expected homepage in sitemap');
// Pin exact scripts for the main site and the isolated signup page.
const {head,legalHead,notice,signup,confirmation} = require('./campaign-source.cjs');
const page = path.join(root,'signup/index.html');
const digest = crypto.createHash('sha256').update(signup).digest('base64');
fs.writeFileSync(page,fs.readFileSync(page,'utf8').replace(/<script id="campaign">[\s\S]*?<\/script>/, () => '<script id="campaign">'+signup+'</script>').replace(/script-src 'sha256-[a-zA-Z0-9+/=]+'/, "script-src 'sha256-"+digest+"'"));
const pixelHost = 'https://analytics.tiktok.com';
function policy(script, tracking) {
  const hash = crypto.createHash('sha256').update(script).digest('base64');
  const loader = tracking ? ' ' + pixelHost + '/i18n/pixel/ https://connect.facebook.net/en_US/ https://connect.facebook.net/signals/' : '';
  const network = tracking ? ' ' + pixelHost + ' https://www.facebook.com/tr/; connect-src https://www.facebook.com/tr/ https://connect.facebook.net ' + pixelHost + "; worker-src 'none'" : '';
  return "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'sha256-" + hash + "'" + loader +
    "; object-src 'none'; frame-src 'none'; form-action 'none'; img-src 'self'" + network + "; font-src 'self'; base-uri 'none'";
}
const receipt = path.join(root,'confirmed/index.html');
const receiptPage = fs.readFileSync(receipt,'utf8');
if (!receiptPage.includes('<script id="confirmation">') || !receiptPage.includes('http-equiv="Content-Security-Policy"'))
  throw new Error('Missing confirmation script or policy');
fs.writeFileSync(receipt,receiptPage
  .replace(/<script id="confirmation">[\s\S]*?<\/script>/, () => '<script id="confirmation">'+confirmation+'</script>')
  .replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]+(">)/,
    (_, start, end) => start + policy(confirmation,true) + end));
for (const route of routes) {
  if (!/^(?:[a-z0-9-]+\/)*$/.test(route)) throw new Error('Unexpected public route');
  const file = path.join(root, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const link = /(<link rel="stylesheet" href="(?:\.\.\/)*assets\/)(?:site|sage|prism|space)(?:\.[a-f0-9]{12})?\.css(?:\?v=[0-9a-f]+)?(">)/g;
  if ([...html.matchAll(link)].length !== 1) throw new Error(route + ': expected precisely one stylesheet');
  const script = /<script id="theme">[\s\S]*?<\/script>/g;
  const directive = /(<meta http-equiv="Content-Security-Policy" content=")[^"]+(">)/g;
  if (html.match(script)?.length !== 1 || html.match(directive)?.length !== 1) {
    throw new Error(route + ': expected a single site script and policy');
  }
  const tracking = route === '' || /^(?:development|blog)\//.test(route);
  const theme = tracking ? head : legalHead;
  const name=tracking?studioCss:legalCss;
  // Discover the main typeface and stylesheet before parsing the inline site script.
  const font = '<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/fonts/dm-sans-latin.woff2">';
  const prepared = tracking ? html
    .replace(font + '\n','')
    .replace(/<link rel="preload" as="style" href="\/assets\/space\.[a-f0-9]{12}\.css">\n/g,'')
    .replace('<script id="theme">', font + '\n<link rel="preload" as="style" href="/assets/' + name + '">\n<script id="theme">') : html;
  const markup = prepared
    .replace(script, () => '<script id="theme">' + theme + '</script>')
    .replace(directive, (_, start, end) => start + policy(theme, tracking) + end)
    .replace(/\n<dialog id="ad-choices"[\s\S]*?<\/dialog>\n?/,'\n')
    .replace(tracking ? /<header class="nav-shell">/ : /<\/header>/, tag => tracking ? notice+'\n'+tag : tag+'\n'+notice)
    .replace(link, (_, prefix, suffix) => prefix + name + suffix);
  for (const id of ['ad-choices','ad-settings']) {
    if (markup.split('id="' + id + '"').length !== 2) throw Error(route + ': missing or duplicate ' + id);
  }
  fs.writeFileSync(file, markup);
}
console.log(routes.length + ' pages updated with ' + studioCss + ' and ' + legalCss);
