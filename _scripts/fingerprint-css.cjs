// Run after editing assets/site.css. Keep older content-addressed files for cached HTML.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname,'..');
for (const stem of ['site','sage']) {
const css = fs.readFileSync(path.join(root,'assets',stem+'.css'));
const hash = crypto.createHash('sha256').update(css).digest('hex').slice(0,12);
const name = stem+'.'+hash+'.css';
const dest = path.join(root,'assets',name);
if (fs.existsSync(dest) && !fs.readFileSync(dest).equals(css)) throw new Error('CSS fingerprint collision');
fs.writeFileSync(dest,css);
for (const page of ['', 'development/', 'blog/', 'blog/building-practical-software-for-small-businesses-and-everyday-life/', 'blog/features-implementation-and-the-learning-curve/', 'privacy/', 'terms/']) {
  if ((page==='') !== (stem==='sage')) continue;
  const filename=path.join(root,page,'index.html');
  const text=fs.readFileSync(filename,'utf8');
  const pattern=/(<link rel="stylesheet" href="(?:\.\.\/)*assets\/)(?:site|sage)(?:\.[a-f0-9]{12})?\.css(">)/g;
  const matches=[...text.matchAll(pattern)];
  if(matches.length!==1) throw new Error(page+': expected precisely one site stylesheet');
  fs.writeFileSync(filename,text.replace(pattern,(_,a,b)=>a+name+b));
}
console.log('Updated references to assets/'+name);
}
