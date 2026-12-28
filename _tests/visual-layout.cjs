// Run with playwright-core and installed Chromium/WebKit. Default: fully isolated. --live: same-origin GET/HEAD only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const origin = 'https://brightwell.studio/';
const pages = ['', 'development/', 'blog/', 'blog/building-practical-software-for-small-businesses-and-everyday-life/', 'blog/features-implementation-and-the-learning-curve/', 'privacy/', 'terms/'];
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2'};
const sourceCss = fs.readFileSync(path.join(root,'assets/sage.css'));
const hash = crypto.createHash('sha256').update(sourceCss).digest('hex').slice(0,12);
const stylesheet = '/assets/sage.'+hash+'.css';
assert.deepEqual(fs.readFileSync(path.join(root,stylesheet)),sourceCss,'Versioned CSS matches the editable source');
for (const page of pages) {
  const html = fs.readFileSync(path.join(root,page,'index.html'),'utf8');
  const matches = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)];
  assert.equal(matches.length,1,page+' has exactly one stylesheet');
  assert.equal(new URL(matches[0][1],origin+page).href,origin+stylesheet.slice(1),page+' Sage cache fingerprint');
  assert.ok(html.includes('<meta name="color-scheme" content="light">') && html.includes('<meta name="theme-color" content="#E9F0E9">'),page+' Sage browser colors');
}
console.log('PASS: seven public pages reference a matching fingerprinted stylesheet');
if (process.argv.includes('--static-only')) process.exit(0);
const { chromium, webkit } = require('playwright-core');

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
async function waitForDeployment() {
  // Check that the live routes point at the new immutable stylesheet. HTML delivery
  // may alter serialization without changing the DOM; assert the actual rendered DOM below.
  // Finite retries; public, same-origin GETs, never a submission endpoint.
  // A premature asset request can cache a 404 at the CDN. Wait for HTML first.
  const urls = [...pages, 'sitemap.xml', 'robots.txt'];
  const deadline = Date.now()+3*60*1000;
  do {
    const checkRoute=async route=>{
      try {
        const r=await fetch(origin+route,{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000)});
        if(!r.ok) return (route||'home')+': HTTP '+r.status;
        const raw=Buffer.from(await r.arrayBuffer());
        if(route===''||route.endsWith('/')) {
          if (!raw.toString('utf8').includes(stylesheet.split('/').pop())) return (route||'home')+': stylesheet fingerprint not present';
        } else if(route==='sitemap.xml') {
          try { verifySitemapContents(raw.toString('utf8')); } catch { return route+': unexpected URL list'; }
        } else if(!raw.equals(fs.readFileSync(path.join(root,route.split('?')[0])))) return route+': byte mismatch';
        return null;
      } catch(e) { return (route||'home')+': '+e.name; }
    };
    const results=await Promise.all(urls.map(checkRoute));
    if(results.every(result=>result===null)) {
      results.push(await checkRoute(stylesheet.slice(1)));
    }
    const pending=results.filter(r=>r!==null);
    if (pending.some(reason=>reason.endsWith('HTTP 403'))) {
      throw new Error('Public site denied this runner access (HTTP 403). Deployment unverified here. '+pending.join(', '));
    }
    if(!pending.length) { console.log('PASS: live pages reference the release stylesheet, sitemap URLs match, robots and CSS bytes match'); return; }
    console.log('Waiting for Pages to serve release:',pending.join(', '));
    await new Promise(resolve=>setTimeout(resolve,15000));
  } while(Date.now()<deadline);
  throw new Error('Pages did not serve the checked-out release within three minutes');
}
function requireOK(response, label) {
  if (response.status() === 403) {
    // Only expose a validated request ID and the challenge flag, never cookies or response bodies.
    const headers = response.headers();
    const ray = headers['cf-ray'];
    const id = /^[a-f0-9]{12,32}-[A-Z]{3}$/i.test(ray) ? ' CF-Ray ' + ray : '';
    const challenge = headers['cf-mitigated'] === 'challenge' ? ' Cloudflare challenge.' : '';
    throw new Error(label + ' HTTP 403. Live verification blocked.' + challenge + id);
  }
  assert.equal(response.status(),200,label+' live status');
}
async function verifyLiveAssets(page) {
  for(const file of ['sitemap.xml','robots.txt']) {
    const r=await page.request.get(origin+file,{maxRedirects:0});
    requireOK(r,file);
    if(file==='sitemap.xml') verifySitemapContents(await r.text());
    else assert.deepEqual(await r.body(),fs.readFileSync(path.join(root,file)),file+' exact deployed bytes');
  }
  const r=await page.request.get(origin+stylesheet.slice(1),{maxRedirects:0});
  requireOK(r,'Versioned CSS');
  assert.deepEqual(await r.body(),sourceCss,'Live stylesheet exact bytes');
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
  const response=await page.goto(origin+route);
  requireOK(response,route || 'Homepage');
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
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
      css:[...document.styleSheets].some(sheet=>sheet.href===new URL(stylesheet,location.href).href && [...sheet.cssRules].some(rule=>rule.selectorText==='.choice')),
      nav:[...document.querySelectorAll('.nav-links a')].map(a=>({x:a.getBoundingClientRect().left,right:a.getBoundingClientRect().right,height:a.getBoundingClientRect().height})),
      footer:[...document.querySelectorAll('.footer-grid > p:nth-child(2) a, .end a')].map(a=>a.getBoundingClientRect().height),
      navLinks:[...document.querySelectorAll('.nav-links a')].map(a=>[a.textContent,a.href]),
      footerLinks:[...document.querySelectorAll('.end a')].map(a=>a.href),
      paper:getComputedStyle(document.body).backgroundColor,
      footerColor:getComputedStyle(document.querySelector('footer')).backgroundColor,
      header:getComputedStyle(document.querySelector('.site-header')).position,
      headerBottom:r('.site-header').bottom, headingTop:r('h1').top};
  },{stylesheet});
  assert.equal(metrics.paper,'rgb(233, 240, 233)',route+' Sage background');
  assert.equal(metrics.footerColor,'rgb(24, 52, 43)',route+' Sage footer');
  assert.deepEqual(metrics.navLinks,[
    ['Products',origin+'#products'],['Updates',origin+'#updates'],['Blog',origin+'blog/'],
    ['FAQ',origin+'#faq'],['About',origin+'#about'],['Get in touch',origin+'#contact']
  ],route+' shared navigation');
  assert.deepEqual(metrics.footerLinks,[origin+'development/',origin+'blog/',origin+'privacy/',origin+'terms/',origin+route+'#top'],route+' shared footer');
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
    if(live && width===390) await verifyLiveAssets(page);
    await assertPage(page,'');
    await capture(page,browser,width,'');
    assert.equal(await page.locator('#waitlist form').getAttribute('action'),'https://submit-form.com/0HOfEXgFt');
    assert.equal(await page.locator('#business-interest form').getAttribute('action'),'https://submit-form.com/5HnhtAlyw');
    assert.equal(await page.locator('#contact form').count(),0);
    assert.equal(await page.locator('nav a.btn').count(),1);
    const data=await page.evaluate(()=>{
      const rect=el=>el.getBoundingClientRect();
      const cards=[...document.querySelectorAll('.choice')];
      const [a,b]=cards.map(rect);
      const amount=document.querySelector('.comparison .total');
      const range=document.createRange();
      range.selectNodeContents(amount);
      return {
        grid:getComputedStyle(document.querySelector('#products')).display,
        titles:cards.map(c=>c.querySelector('h2').textContent),
        cardGap:innerWidth>800?b.left-a.right:b.top-a.bottom,
        aligned:innerWidth<=800||a.top===b.top,
        paired:cards.every(c=>Math.abs(rect(c.querySelector('.choose')).bottom-rect(c.querySelector('.news')).top)<1),
        links:cards.flatMap(c=>[...c.querySelectorAll('a')].map(e=>[e.hash,rect(e).height,getComputedStyle(e).textDecorationLine])),
        sectionGap:rect(document.querySelector('#lifenook')).top-rect(document.querySelector('.hero')).bottom,
        amount:[amount.textContent,range.getClientRects().length,amount.clientWidth>=amount.scrollWidth],
        enabled:[...document.querySelectorAll('form button')].every(btn=>!btn.matches(':disabled')&&btn.type==='submit')
      };
    });
    assert.equal(data.grid,'grid');
    assert.deepEqual(data.titles,['Your LifeNook','Business management platform']);
    assert.ok(data.cardGap>=10 && data.aligned && data.paired,'Distinct product cards and attached updates');
    assert.deepEqual(data.links.map(l=>l[0]),['#lifenook','#lifenook-updates','#business','#business-updates']);
    assert.ok(data.links.every(([,h,d])=>h>=44&&d==='none'),'Distinct touch targets');
    assert.ok(data.sectionGap<=100 && data.sectionGap>=0,'Product section spacing');
    assert.deepEqual(data.amount,['$150.00',1,true],'Entire stock value remains readable');
    assert.ok(data.enabled,'Enabled waitlists');
    for(const hash of ['#lifenook-updates','#business-updates','#waitlist','#business-interest','#faq','#about']) await checkAnchor(page,hash);
    const contact=page.locator('#partnership summary');
    await contact.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.email strong').innerText(),'hello@brightwell.studio');
    assert.ok(await page.locator('.email strong').isVisible());
    assert.equal(await page.locator('.email a').getAttribute('href'),'mailto:hello@brightwell.studio');
    await page.locator('#wax2').click();
    assert.deepEqual(await page.locator('.state:visible .money b').allInnerTexts(),['$7.00','$7.00']);
    await page.locator('#day1').click();
    assert.ok(await page.locator('#lifenook .s1').isVisible());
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
  if(live && process.argv.includes('--wait-for-deployment')) await waitForDeployment();
  for(const type of (process.env.BROWSER==='chromium'?[chromium]:process.env.BROWSER==='webkit'?[webkit]:[chromium,webkit])){
    const browser=await type.launch(type===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
    try { for(const width of [320,375,390,430,768,1024,1440]) await check(browser,width); }
    finally { await browser.close(); }
  }
})().catch(e=>{console.error(e);process.exitCode=1});
