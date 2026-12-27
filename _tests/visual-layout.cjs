// Run with playwright-core and installed Chromium/WebKit. Default: fully isolated. --live: same-origin GET/HEAD only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const origin = 'https://brightwell.studio/';
const pages = ['', 'development/', 'blog/', 'blog/building-practical-software-for-small-businesses-and-everyday-life/', 'blog/features-implementation-and-the-learning-curve/', 'privacy/', 'terms/'];
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const styles = new Set();
const sourceCss = fs.readFileSync(path.join(root,'assets/site.css'));
for (const page of pages) {
  const html = fs.readFileSync(path.join(root,page,'index.html'),'utf8');
  const match = html.match(/<link rel="stylesheet" href="([^"]+)">/);
  assert.ok(match, page+' stylesheet link');
  const url = new URL(match[1],origin+page);
  assert.equal(url.origin, new URL(origin).origin);
  assert.match(url.pathname,/^\/assets\/site\.[0-9a-f]{12}\.css$/);
  const file = path.join(root,url.pathname);
  const versionedCss = fs.readFileSync(file);
  assert.deepEqual(versionedCss,sourceCss,page+' versioned CSS matches the editable source');
  const hash = crypto.createHash('sha256').update(versionedCss).digest('hex').slice(0,12);
  assert.equal(url.pathname,'/assets/site.'+hash+'.css',page+' CSS cache fingerprint');
  styles.add(url.pathname);
}
assert.equal(styles.size,1,'All public pages reference the same immutable stylesheet');
console.log('PASS: seven public pages reference a matching fingerprinted stylesheet');
for(const code of [401,403,429]) {
  assert.throws(()=>assertPublicResponse({status:()=>code},origin,'Mock public response'),e=>e.message.includes('access denied (HTTP '+code+')'));
}
console.log('PASS: access denials are blocking failures');
if (process.argv.includes('--static-only')) process.exit(0);
const { chromium, webkit } = require('playwright-core');
const stylesheet = [...styles][0];
const live = process.argv.includes('--live');
const evidence = process.env.QA_SCREENSHOT_DIR;
if (evidence) fs.mkdirSync(evidence, {recursive:true});
const routeName = route => route ? route.replace(/\/$/,'').replaceAll('/','--') : 'home';
async function settleImages(page) {
  for (const img of await page.locator('main img').all()) await img.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>[...document.querySelectorAll('main img')].every(i=>i.complete&&i.naturalWidth>0));
  await page.evaluate(async()=>{
    await Promise.all([...document.querySelectorAll('main img')].map(img=>img.decode()));
    window.scrollTo(0,0);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
}
const shouldCapture = (browser,width) => evidence && ((browser.browserType().name()==='webkit' && width===390) || (browser.browserType().name()==='chromium' && width===1440));
async function capture(page,browser,width,route) {
  if(!shouldCapture(browser,width)) return;
  const prefix = path.join(evidence,browser.browserType().name()+'-'+width+'-'+routeName(route));
  // Force lazy images to load by putting each into the viewport, then return to the top.
  await settleImages(page);
  await page.screenshot({path:prefix+'.png',fullPage:true,animations:'disabled'});
}
async function guardLive(page) {
  // Do not permit requests to any lead endpoint, any third party, or any write method.
  await page.route('**/*', async route => {
    const req=route.request();
    if(!['GET','HEAD'].includes(req.method()) || new URL(req.url()).origin!==new URL(origin).origin) return route.abort();
    return route.continue();
  });
}
function verifySitemapContents(xml) {
  assert.match(xml,/http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9/);
  const found = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m=>m[1]).sort();
  assert.deepEqual(found,pages.map(route=>origin+route).sort(),'Sitemap contains exactly the expected public URLs');
}
function assertPublicResponse(response, url, stage) {
  assert.ok(response,stage+': no browser response for '+url);
  const code=response.status();
  if ([401,403,429].includes(code)) {
    throw new Error(stage+': access denied (HTTP '+code+') for '+url+'; stopping live verification. No retry or access-control workaround.');
  }
  assert.equal(code,200,stage+': HTTP '+code+' for '+url);
}
async function waitForDeployment(browser) {
  // A release check belongs in the ordinary browser used by the visual QA,
  // not an independent HTTP client. Wait only for deployment propagation.
  // Never retry an access denial.
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const deadline=Date.now()+3*60*1000;
  try {
    await guardLive(page);
    do {
      const r=await page.goto(origin,{timeout:20000});
      assert.ok(r,'No browser response from the homepage');
      const code=r.status();
      if ([401,403,429].includes(code)) assertPublicResponse(r,origin,'Deployment readiness');
      if (code===200) {
        assert.equal(page.url(),origin,'Deployment readiness: homepage URL');
        const link=page.locator('link[rel="stylesheet"]');
        const css=await link.count()===1?await link.getAttribute('href'):null;
        if (css && new URL(css,origin).href===new URL(stylesheet,origin).href) {
          console.log('PASS: browser reached the released homepage and stylesheet fingerprint');
          return;
        }
        console.log('Waiting for Pages propagation: homepage still references an earlier stylesheet');
      } else if ([404,502,503,504].includes(code)) {
        console.log('Waiting for Pages propagation: HTTP '+code);
      } else assertPublicResponse(r,origin,'Deployment readiness');
      if (Date.now()+15000>deadline) break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    } while(Date.now()<deadline);
    throw new Error('Pages did not serve the expected stylesheet fingerprint within three minutes');
  } finally { await page.close(); }
}
async function verifyDeniedDeploymentStops() {
  let requests=0, closed=false;
  const mockBrowser={newPage:async()=>({
    route:async()=>{},
    goto:async()=>{requests++;return {status:()=>403};},
    close:async()=>{closed=true;}
  })};
  await assert.rejects(()=>waitForDeployment(mockBrowser),/access denied \(HTTP 403\)/);
  assert.equal(requests,1,'Access denial must not be retried');
  assert.ok(closed,'Denied browser page must be closed');
  console.log('PASS: mocked deployment 403 stopped after one navigation');
}
async function verifyPublicAssets(page) {
  // Browser navigations use the same read-only route guard as the HTML checks.
  // Use the browser's actual response, not an independent API request.
  for(const file of ['sitemap.xml','robots.txt']) {
    const url=origin+file;
    const r=await page.goto(url);
    assertPublicResponse(r,url,'Public SEO file');
    assert.equal(page.url(),url,'Exact public SEO file URL');
    if(file==='sitemap.xml') verifySitemapContents(await r.text());
    else assert.deepEqual(await r.body(),fs.readFileSync(path.join(root,file)),file+' exact deployed bytes');
  }
  console.log('PASS:',live?'LIVE':'LOCAL','browser delivered the expected sitemap URL set and robots bytes');
}
async function serveLocal(page) {
  await page.route('**/*', async route => {
    if (route.request().method() !== 'GET') return route.abort();
    const url = new URL(route.request().url());
    if (url.origin !== new URL(origin).origin) return route.abort();
    const file = path.resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
    if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
    return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
  });
}

async function assertPage(page, route) {
  // Observe the actual stylesheet response during navigation; do not fetch it a
  // second time with page.request or Node. Browser context routing disables cache.
  let cssResponse;
  const cssURL=new URL(stylesheet,origin).href;
  const onResponse=response=>{ if(response.url()===cssURL) cssResponse=response; };
  page.on('response',onResponse);
  try {
    const response=await page.goto(origin+route);
    assertPublicResponse(response,origin+route,'Public page');
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    assertPublicResponse(cssResponse,cssURL,'Stylesheet for '+(route||'home'));
    assert.deepEqual(await cssResponse.body(),sourceCss,route+': actual browser stylesheet bytes match the release');
  } finally { page.off('response',onResponse); }
  assert.equal(new URL(page.url()).href,origin+route,route+' canonical navigation');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),origin+route);
  assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),origin+route);
  const source=fs.readFileSync(path.join(root,route,'index.html'),'utf8');
  const dom=await page.evaluate(({source,base})=>{
    const expected=new DOMParser().parseFromString(source,'text/html');
    const serialize=node=>{
      if(node.nodeType===3) return node.textContent.replace(/\s+/g,' ').trim()||null;
      if(node.nodeType!==1) return null;
      const attributes=[...node.attributes].map(a=>[
        a.name, ['href','src','action'].includes(a.name)?new URL(a.value,base).href:a.value
      ]).sort((a,b)=>a[0].localeCompare(b[0]));
      return [node.tagName,attributes,[...node.childNodes].map(serialize).filter(x=>x!==null)];
    };
    const sections=['header','main','footer'];
    return sections.map(selector=>{
      const a=expected.querySelector(selector), b=document.querySelector(selector);
      return {selector,match:!!a&&!!b&&JSON.stringify(serialize(a))===JSON.stringify(serialize(b))};
    });
  },{source,base:origin+route});
  assert.ok(dom.every(x=>x.match),route+': rendered header, content and footer match source: '+JSON.stringify(dom));
  await settleImages(page);
  const metrics=await page.evaluate(({stylesheet})=>{
    const r=(s)=>document.querySelector(s)?.getBoundingClientRect();
    return {width:innerWidth,scroll:document.documentElement.scrollWidth,
      css:[...document.styleSheets].some(sheet=>new URL(sheet.href).pathname===stylesheet && [...sheet.cssRules].some(rule=>rule.selectorText==='.hero-path')),
      nav:[...document.querySelectorAll('.nav-links a')].map(a=>({x:a.getBoundingClientRect().left,right:a.getBoundingClientRect().right,height:a.getBoundingClientRect().height})),
      footer:[...document.querySelectorAll('.footer-grid > p:nth-child(2) a')].map(a=>a.getBoundingClientRect().height),
      header:getComputedStyle(document.querySelector('.site-header')).position,
      headerBottom:r('.site-header').bottom, headingTop:r('h1').top};
  },{stylesheet});
  assert.ok(metrics.css,route+': stylesheet loaded with actual component rules');
  assert.ok(metrics.scroll<=metrics.width,route+': no horizontal overflow');
  assert.ok(metrics.nav.every(n=>n.x>=0 && n.right<=metrics.width+1),route+': nav stays on screen');
  if(metrics.width<=720) assert.ok(metrics.nav.every(n=>n.height>=44),route+': 44px touch targets');
  if(metrics.width<=720) assert.ok(metrics.footer.every(h=>h>=44),route+': footer touch targets');
  if(metrics.width<=1000) assert.equal(metrics.header,'static');
  assert.ok(metrics.headingTop>=metrics.headerBottom,route+': first heading not obscured');
}
async function checkAnchor(page, href) {
  await page.locator('a[href="'+href+'"]').first().click();
  const id=new URL(page.url()).hash.slice(1);
  assert.ok(id,href+' anchor present');
  const metrics=await page.evaluate(id=>{
    const target=document.getElementById(id), header=document.querySelector('.site-header');
    const headerBottom=getComputedStyle(header).position==='sticky'?header.getBoundingClientRect().bottom:0;
    const focus=target.querySelector('h1,h2,h3')||target;
    return {top:focus.getBoundingClientRect().top,headerBottom,height:innerHeight};
  },id);
  assert.ok(metrics.top>=metrics.headerBottom-1 && metrics.top<metrics.height,href+': target heading visible instead of under header');
}
async function check(browser, width) {
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce',hasTouch:width<=720,isMobile:width<=720});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  try {
    if(live) await guardLive(page); else await serveLocal(page);
    if(width===390) await verifyPublicAssets(page);
    await assertPage(page,'');
    await capture(page,browser,width,'');
    assert.equal(await page.locator('#lifenook #waitlist form').getAttribute('action'),'https://submit-form.com/0HOfEXgFt');
    assert.equal(await page.locator('#business #business-interest form').getAttribute('action'),'https://submit-form.com/5HnhtAlyw');
    assert.equal(await page.locator('#contact form').count(),0);
    assert.equal(await page.locator('nav a.button').count(),1);
    const data=await page.evaluate(()=>{
      const css=(selector)=>getComputedStyle(document.querySelector(selector));
      const rect=(el)=>el.getBoundingClientRect();
      const cards=[...document.querySelectorAll('.hero-path, .latest-link')];
      const jumps=[...document.querySelectorAll('.product-jumps a')];
      return {
        grid:css('.hero-paths').display,
        card:css('.hero-path').display,
        cardDecoration:css('.hero-path').textDecorationLine,
        title:css('.hero-path strong').display,
        desc:css('.hero-path div > span:not(.path-category)').display,
        cardGap:rect(cards[1]).top-rect(cards[0]).bottom,
        updateGap:rect(cards[2]).top-rect(cards[1]).bottom,
        jumpDisplay:css('.product-jumps').display,
        jumps:jumps.map(e=>({height:rect(e).height,x:rect(e).left,right:rect(e).right,top:rect(e).top,bottom:rect(e).bottom,decoration:getComputedStyle(e).textDecorationLine})),
        sectionGap:rect(document.querySelector('#lifenook .eyebrow')).top-rect(document.querySelector('.product-jumps')).bottom
      };
    });
    assert.equal(data.grid,'grid');
    assert.equal(data.card,'grid');
    assert.equal(data.cardDecoration,'none');
    assert.equal(data.title,'block');
    assert.equal(data.desc,'block');
    assert.ok(data.cardGap>=10 && data.updateGap>=10,'Cards separated');
    assert.ok(['grid','flex'].includes(data.jumpDisplay));
    assert.ok(data.jumps.every(j=>j.height>=44&&j.decoration==='none'),'Distinct touch targets');
    if(width<=720) {
      assert.ok(data.jumps[1].top-data.jumps[0].bottom>=8,'Mobile product links are separated');
      assert.ok(data.sectionGap<=100,'No excessive gap before product section');
    }
    await checkAnchor(page,'#products');
    await checkAnchor(page,'#lifenook');
    await checkAnchor(page,'#business');
    await page.goto(origin);
    await checkAnchor(page,'#contact');
    await assertPage(page,'development/');
    await capture(page,browser,width,'development/');
    assert.equal(await page.locator('.android-gallery').evaluate(e=>getComputedStyle(e).display),'grid');
    assert.equal(await page.locator('.business-gallery').evaluate(e=>getComputedStyle(e).display),'grid');
    await checkAnchor(page,'#lifenook-updates');
    await checkAnchor(page,'#business-updates');
    await page.locator('#lifenook-updates a.button').click();
    assert.equal(new URL(page.url()).hash,'#waitlist');
    assert.ok(await page.locator('#waitlist form').count());
    await assertPage(page,'development/');
    await page.locator('#business-updates a.button').click();
    assert.equal(new URL(page.url()).hash,'#business-interest');
    assert.ok(await page.locator('#business-interest form').count());
    for(const route of pages.slice(2)) { await assertPage(page,route); await capture(page,browser,width,route); }
    assert.deepEqual(errors,[],'No page runtime errors');
    console.log('PASS:',live?'LIVE':'LOCAL',browser.browserType().name(),width,'all public routes, actual CSS, touch targets, cards, gallery and anchor clearance');
  } finally { await page.close(); }
}
(async()=>{
  if(!live) await verifyDeniedDeploymentStops();
  let waitForRelease=live && process.argv.includes('--wait-for-deployment');
  for(const type of (process.env.BROWSER==='chromium'?[chromium]:process.env.BROWSER==='webkit'?[webkit]:[chromium,webkit])){
    const browser=await type.launch(type===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
    try {
      if(waitForRelease) { await waitForDeployment(browser); waitForRelease=false; }
      for(const width of [320,375,390,430,768,1024,1440]) await check(browser,width);
    }
    finally { await browser.close(); }
  }
})().catch(e=>{console.error(e);process.exitCode=1});
