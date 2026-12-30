// Default is a loopback-only rehearsal. --live is a read-only release check.
// No posting, external preview validators, credentials, browser or packages needed.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {pages} = require('../_scripts/link-previews.cjs');
const root = path.join(__dirname,'..');
const site = 'https://brightwell.studio/';
const read = file=>fs.readFileSync(path.join(root,file));
const live = process.argv.includes('--live');
const readText = file=>read(file).toString('utf8').replaceAll('\r\n','\n');
const productRoutes = ['development/lifenook/','development/business/'];
const sitemap = [...readText('sitemap.xml').matchAll(/<loc>https:\/\/brightwell\.studio\/([^<]*)<\/loc>/g)].map(m=>m[1]);
assert.deepEqual(pages.map(row=>row[0]).sort(),[...sitemap,...productRoutes].sort());
const files = new Map([['/robots.txt','robots.txt']]);
for(const [route,key,title,desc] of pages) {
  files.set('/'+route,route+'index.html');
  if(productRoutes.includes(route)){
    const source=readText(route+'index.html');
    const form=key==='lifenook'?'9NOGxX':'WJP9QR';
    assert.ok(source.includes('href="https://tally.so/r/'+form+'"'),route+' correct product waitlist');
    assert.ok(source.includes(key==='lifenook'?'assets/forest-mist/':'assets/business/dec30/'),route+' current product gallery');
    assert.match(source,/<meta name="robots" content="noindex,nofollow">/);
  }
}
for(const file of fs.readdirSync(path.join(root,'assets/social'))) {
  if(/^[a-z]+\.[a-f0-9]{12}\.png$/.test(file)) files.set('/assets/social/'+file,'assets/social/'+file);
}
function parse(html,[route,key,title,description,alt]){
  const head=html.match(/<head>([\s\S]*?)<\/head>/i)?.[1];
  assert.ok(head,route+' missing initial head');
  const get=k=>{
    const attr=k.startsWith('twitter:')?'name':'property';
    const found=[...head.matchAll(new RegExp('<meta\\s+'+attr+'="'+k+'"\\s+content="([^"]+)"\\s*/?>','gi'))];
    assert.equal(found.length,1,route+' needs one '+k);
    return found[0][1].replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&amp;','&');
  };
  assert.ok(head.includes('<link rel="canonical" href="'+site+route+'"'));
  assert.equal(get('og:url'),site+route);
  assert.equal(get('twitter:card'),'summary_large_image');
  assert.equal(get('twitter:site'),'@BrightwellDev');
  const image=get('twitter:image');
  const match=image.match(/^https:\/\/brightwell\.studio\/assets\/social\/([a-z]+)\.([0-9a-f]{12})\.png$/);
  assert.equal(match?.[1],key,'Wrong or unversioned artwork for '+route);
  for(const [field,value] of Object.entries({title,description,image,'image:alt':alt})){
    for(const prefix of ['twitter','og'])assert.equal(get(prefix+':'+field),value);
  }
  assert.ok(title.length<=70 && description.length<=200 && alt.length<=420);
  assert.equal(get('og:image:width'),'1200');
  assert.equal(get('og:image:height'),'600');
  assert.equal(get('og:image:type'),'image/png');
  return {image,version:match[2],title:get('twitter:title'),description:get('twitter:description'),alt:get('twitter:image:alt')};
}
function verify(png,version){
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.ok(png.length<5000000,'PNG must be smaller than 5 MB');
  assert.equal(png.readUInt32BE(16),1200);
  assert.equal(png.readUInt32BE(20),600);
  assert.equal(createHash('sha256').update(png).digest('hex').slice(0,12),version,'Stale or changed card');
}
async function run(){
  const home=readText('index.html');
  assert.throws(()=>parse(home.replace('twitter:card','missing'),pages[0]),/needs one twitter:card/);
  assert.throws(()=>parse(home.replace(/https:\/\/brightwell\.studio\/assets\/social\//g,'/assets/social/'),pages[0]),/unversioned/);
  const server=http.createServer((req,res)=>{
    const file=files.get(req.url.split('?')[0]);
    if(!file||req.method!=='GET')return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':file.endsWith('.png')?'image/png':file.endsWith('.txt')?'text/plain':'text/html; charset=utf-8'});
    res.end(read(file));
  });
  if(!live)await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const base=live?site:'http://127.0.0.1:'+server.address().port+'/';
  const token=Date.now().toString(36), results=[];
  try{
    for(const ua of ['Mozilla/5.0','Twitterbot/1.0']){
      async function get(relative,mime){
        const res=await fetch(base+relative,{headers:{'user-agent':ua},redirect:'manual',signal:AbortSignal.timeout(20000)});
        assert.equal(res.status,200,relative+' HTTP '+res.status);
        assert.equal(res.headers.get('content-type')?.split(';')[0],mime,relative+' MIME');
        return res;
      }
      const rules=(await (await get('robots.txt','text/plain')).text()).replaceAll('\r','');
      assert.match(rules,/User-agent:\s*\*\s+Allow: \//i);
      assert.doesNotMatch(rules,/^Disallow:[ \t]*\S/im);
      for(const row of pages){
        const [route,key]=row;
        const draft=route+'?share='+token+'-'+key;
        const card=parse(await (await get(draft,'text/html')).text(),row);
        if(live)assert.deepEqual(parse(await (await get(route,'text/html')).text(),row),card);
        const png=Buffer.from(await (await get(card.image.slice(site.length),'image/png')).arrayBuffer());
        verify(png,card.version);
        if(ua.startsWith('Twitterbot'))results.push({key,url:site+draft,...card,bytes:png.length});
      }
      console.log('PASS',live?'LIVE':'LOOPBACK',ua,'robots.txt,',pages.length,'fresh URL drafts and PNGs with HTTP 200, type, bytes, dimensions, metadata and version checks.');
    }
    if(!live) assert.equal((await fetch(base+'assets/social/unavailable.png')).status,404);
    console.log('PASS missing card tag and relative URL rejected'+(!live?', absent image returns 404.':'.'));
    const idx=process.argv.indexOf('--report');
    if(idx>0)fs.writeFileSync(process.argv[idx+1],JSON.stringify({mode:live?'live':'loopback',results},null,2)+'\n');
  } finally {if(!live)server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
