// Run with playwright-core and installed Chromium/WebKit. Default: fully isolated. --live: same-origin GET/HEAD only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const origin = 'https://brightwell.studio/';
const pages = ['', 'development/', 'blog/', 'blog/building-practical-software-for-small-businesses-and-everyday-life/', 'blog/features-implementation-and-the-learning-curve/','blog/market-day-costs/','blog/candle-pricing/','blog/when-stock-sells-out/','blog/goals-for-2027/','blog/wrapping-up-2026/', 'privacy/', 'terms/'];
const sharePages = ['development/lifenook/', 'development/business/'];
const mime = {'.webp':'image/webp','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2'};
const theme = require('./theme.cjs');
const sourceCss = fs.readFileSync(path.join(root,'assets/space.css'));
const legacy=fs.readFileSync(path.join(root,'assets/prism.css'));
const legacyStyles='/assets/prism.'+crypto.createHash('sha256').update(legacy).digest('hex').slice(0,12)+'.css';
assert.deepEqual(fs.readFileSync(path.join(root,legacyStyles)),legacy);
const sheetFor=()=>stylesheet;
const hash = crypto.createHash('sha256').update(sourceCss).digest('hex').slice(0,12);
const stylesheet = '/assets/space.'+hash+'.css';
assert.deepEqual(fs.readFileSync(path.join(root,stylesheet)),sourceCss,'Versioned CSS matches the editable source');
for (const page of [...pages, ...sharePages]) {
  const html = fs.readFileSync(path.join(root,page,'index.html'),'utf8');
  theme.checkSource(html, page);
  const matches = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)];
  assert.equal(matches.length,1,page+' has exactly one stylesheet');
  if (sheetFor(page)===stylesheet) {
    const hint = '<link rel="preload" as="style" href="'+stylesheet+'">';
    assert.ok(html.includes(hint) && html.indexOf(hint)<html.indexOf('<script id="theme">'),page+' preloads its matching stylesheet before the script');
  }
  assert.equal(new URL(matches[0][1],origin+page).href,origin+sheetFor(page).slice(1),page+' Prism cache fingerprint');
  assert.ok(html.includes('<meta name="color-scheme" content="light">') && html.includes('<meta name="theme-color" content="#DFE5EC">'),page+' Prism browser colors');
}
console.log('PASS: ' + pages.length + ' site pages and two product pages reference a matching fingerprinted stylesheet');
const homeSource=fs.readFileSync(path.join(root,'index.html'),'utf8');
const homeFiles=new Set([...homeSource.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map(m=>m[1]).concat([...sourceCss.toString().matchAll(/url\("([^"]+\.woff2)"\)/g)].map(m=>'assets/'+m[1]), [stylesheet.slice(1),'assets/desoto-fields.webp','index.html']));
assert.ok([...homeFiles].every(f=>!f.includes('://')&&!f.startsWith('/')),'Homepage assets are same-origin relative paths');
const transferBudget=[...homeFiles].reduce((sum,f)=>sum+fs.statSync(path.join(root,f)).size,0);
assert.ok(transferBudget<=1100000,'Homepage source asset budget: '+transferBudget);
console.log('PASS: homepage static resource budget '+transferBudget+' bytes (not a load-time measure).');
if (process.argv.includes('--static-only')) process.exit(0);
const { chromium, webkit } = require('playwright-core');

const live = process.argv.includes('--live');
const evidence = process.env.QA_SCREENSHOT_DIR;
if (evidence) fs.mkdirSync(evidence, {recursive:true});
const routeName = route => route ? route.replace(/\/$/,'').replaceAll('/','--') : 'home';
async function settleImages(page) {
  await page.locator('main img').evaluateAll(images=>images.forEach(img=>{img.loading='eager'}));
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
  assert.deepEqual(found,pages.filter(route=>route!=='development/').map(route=>origin+route).sort(),'Sitemap contains exactly the expected public URLs');
}
async function waitForDeployment() {
  // Check that the live routes point at the new immutable stylesheet. HTML delivery
  // may alter serialization without changing the DOM; assert the actual rendered DOM below.
  // Finite retries; public, same-origin GETs, never a submission endpoint.
  // A premature asset request can cache a 404 at the CDN. Wait for HTML first.
  const urls = [...pages, ...sharePages, 'sitemap.xml', 'robots.txt'];
  const deadline = Date.now()+3*60*1000;
  do {
    const checkRoute=async route=>{
      try {
        const r=await fetch(origin+route,{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000)});
        if(!r.ok) return (route||'home')+': HTTP '+r.status;
        const raw=Buffer.from(await r.arrayBuffer());
        if(route===''||route.endsWith('/')) {
          if (!raw.toString('utf8').includes(sheetFor(route).split('/').pop())) return (route||'home')+': stylesheet fingerprint not present';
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
  const menu=page.locator('#menu-button');
  const compact=await menu.isVisible();
  if(compact)await menu.click();
  const follow=page.locator('header details.follow>summary');
  if(!compact)await follow.click();
  const socials=page.locator(compact?'#menu .mobile-social a':'header details.follow a');
  assert.equal(await socials.count(),5,route+' five social links in accessible navigation');
  const linkedIn=socials.and(page.getByRole('link',{name:'Brightwell Studio on LinkedIn',exact:true}));
  assert.equal(await linkedIn.getAttribute('href'),'https://www.linkedin.com/company/brightwell-studio-llc/',route+' LinkedIn company page');
  assert.equal(await linkedIn.getAttribute('target'),'_blank');
  const footerSocial=page.locator('footer .social-end a');
  assert.equal(await footerSocial.count(),5);
  const urls=nodes=>nodes.map(n=>n.href).sort();
  assert.deepEqual(await footerSocial.evaluateAll(urls),await socials.evaluateAll(urls));
  for(const group of [socials,footerSocial])
  assert.ok(await group.evaluateAll(links=>links.every(link=>{
    const b=link.getBoundingClientRect();
    return b.height>=44 && b.width>=32 && b.left>=0 && b.right<=innerWidth+1 &&
      link.getAttribute('aria-label') && link.relList.contains('noopener') && link.relList.contains('noreferrer');
  })),route+' usable social links');
  if(compact)await menu.click();else await follow.click();
  const source=fs.readFileSync(path.join(root,route,'index.html'),'utf8');
  const dom=await page.evaluate(({source,base})=>{
    const expected=new DOMParser().parseFromString(source,'text/html');
    // Compare page content, excluding runtime-only motion, loading and switch state.
    const normalize=container=>{
      for(const el of container.querySelectorAll('.nook-stars'))el.replaceChildren();
      for(const el of container.querySelectorAll('[class]'))el.classList.remove('seen','in-frame');
      for(const el of container.querySelectorAll('[style]'))el.removeAttribute('style');
      for(const el of container.querySelectorAll('img'))el.removeAttribute('loading');
      for(const el of container.querySelectorAll('#appearance,#motion,#enlarge,.palette'))for(const name of ['title','aria-label','aria-checked','data-off','disabled'])el.removeAttribute(name);
      for(const el of container.querySelectorAll('[data-preset]'))el.removeAttribute('aria-pressed');
      for(const el of container.querySelectorAll('canvas')){el.removeAttribute('width');el.removeAttribute('height')}
      for(const el of container.querySelectorAll('[class=""]'))el.removeAttribute('class');
      return container;
    };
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
      const source=JSON.stringify(serialize(normalize(a))), live=JSON.stringify(serialize(normalize(b.cloneNode(true))));
      let i=0;while(i<source.length&&source[i]===live[i])i++;
      return {selector,match:source===live,expected:source.slice(i-40,i+70),actual:live.slice(i-40,i+70)};
    });
  },{source,base:origin+route});
  assert.ok(dom.every(x=>x.match),route+': rendered header, content and footer match source: '+JSON.stringify(dom));
  await settleImages(page);
  // Targeted accessible color pairs. This is not a complete WCAG audit.
  const contrast=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const ctx=canvas.getContext('2d');
    const color=x=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=x;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});};
    const lum=x=>color(x).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const bg=e=>{while(e){const c=getComputedStyle(e).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c;e=e.parentElement;}return 'rgb(15,23,42)'};
    return [...document.querySelectorAll('header nav a, main .btn, main .card-join, main h1, main p, footer a')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>{
      const a=lum(getComputedStyle(e).color),b=lum(bg(e));return {tag:e.tagName,text:(e.textContent||e.getAttribute('aria-label')||'field').trim().slice(0,35),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    });
  });
  assert.ok(contrast.every(c=>c.ratio>=4.5),route+' contrast below 4.5:1: '+JSON.stringify(contrast.filter(c=>c.ratio<4.5)));
  assert.equal(await page.locator('script[src]').count(),0,route+' no external scripts');
  const sheet=sheetFor(route);
  const cssOK=await page.evaluate(file=>[...document.styleSheets].some(s=>s.href===new URL(file,location.href).href && s.cssRules.length>30),sheet);
  assert(cssOK,route+' current release CSS');
  const studio=sheet===stylesheet;
  if(compact) await menu.click();
  const metrics=await page.evaluate(studio=>{
    const items=selector=>[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length);
    const header=document.querySelector('header').getBoundingClientRect();
    return {scroll:document.documentElement.scrollWidth,width:innerWidth,
      nav:items(studio?'#menu a':'.nav-links a').map(a=>[a.href,a.getBoundingClientRect().height]),
      footer:items(studio?'footer a':'footer .end a').map(a=>[a.href,a.getBoundingClientRect().height]),
      overflow:items('header a,header button,footer a').filter(el=>{const r=el.getBoundingClientRect();return r.right>innerWidth+1||r.x<0}).map(el=>el.textContent),
      top:document.querySelector('h1').getBoundingClientRect().top+scrollY,
      bottom:header.bottom+scrollY};
  },studio);
  assert(metrics.scroll<=metrics.width,route+' no horizontal overflow');
  assert.deepEqual(metrics.overflow,[],route+' links stay on screen');
  assert(metrics.top>=metrics.bottom-1,route+' heading clears header');
  for(const dest of ['#products','development/','blog/','#about','#faq'])assert(metrics.nav.some(([url])=>url===origin+dest),route+' navigation '+dest);
  for(const dest of ['development/','blog/','privacy/','terms/',route+'#top'])assert(metrics.footer.some(([url])=>url===origin+dest),route+' footer '+dest);
  if(metrics.width<=720)assert([...metrics.nav,...metrics.footer].every(([,h])=>h>=44),route+' touch target height');
  if(compact)await menu.click();
  await theme.checkControl(page);
}
async function checkAnchor(page, href) {
  if(href==='#business')await page.locator('[data-product-choice=shop]').click();
  const link=page.locator('a[href="'+href+'"]:visible').first();
  if(!(await link.isVisible()))await page.locator('#menu-button').click();
  await link.click();
  await page.waitForURL(url=>url.hash===href);
  const id=new URL(page.url()).hash.slice(1);
  assert.ok(id,href+' anchor present');
  const metrics=await page.evaluate(id=>{
    const target=document.getElementById(id), header=document.querySelector('header');
    const headerBottom=getComputedStyle(header).position==='sticky'?header.getBoundingClientRect().bottom:0;
    const focus=target.querySelector('h1,h2,h3')||target;
    return {top:focus.getBoundingClientRect().top,headerBottom,height:innerHeight};
  },id);
  assert.ok(metrics.top>=metrics.headerBottom-1 && metrics.top<metrics.height,href+': target heading visible instead of under header');
}
async function verifyNavigation(browser) {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(5500);
  await serveLocal(page);
  try {
    for (const [entry,product,anchor,form] of [
      ['#business-interest','shop','#business','business'],
      ['?product=business#lifenook-interest','life','#lifenook','lifenook']
    ]) {
      await page.goto(origin+entry);
      const join=page.locator('#'+form+'-interest');
      const expected='/signup/?form='+form;
      assert.equal(await join.getAttribute('href'),expected);
      if(!await page.locator('#tour').evaluate(e=>e.open))await page.locator('#tour>summary').click();
      await page.locator('.actions:visible a[href="'+anchor+'"]').click();
      assert.equal(await page.locator('html').getAttribute('data-product'),product);
      assert.equal(await join.getAttribute('href'),expected,'Following Explore must keep the selected waitlist');
    }
    const campaign=origin+'?utm_source=profile';
    await page.goto(campaign);
    await page.locator('#tour>summary').click();
    await page.locator('[data-product-choice=shop]').click();
    await page.reload();
    if(!await page.locator('#tour').evaluate(e=>e.open))await page.locator('#tour>summary').click();
    assert.equal(page.url(),campaign);
    assert.equal(await page.locator('.shot:visible').getAttribute('data-shot'),'inventory');
    const preload=page.locator('link[rel=preload][as=image]');
    assert.equal(await preload.evaluate(el=>el.href),await page.locator('.shot:visible img').evaluate(el=>el.src));
    for (const route of ['', 'privacy/']) {
      await page.goto(origin+route);
      await page.evaluate(()=>{document.body.style.zoom='2'});
      await page.locator('#ad-settings').click();
      const panel=page.locator('#ad-choices');
      assert.ok(await panel.evaluate(el=>{
        const box=el.getBoundingClientRect();
        return box.top>=-1 && box.bottom<=innerHeight+1 && box.left>=-1 && box.right<=innerWidth+1;
      }),'Ad choices should fit the screen at 200% zoom');
      if (!route) assert.equal(await panel.evaluate(el=>getComputedStyle(el.querySelector('a')).color),'rgb(23, 71, 188)','Light mode privacy links use the dark blue accent');
      await page.getByRole('button',{name:'Close without changes'}).click();
      assert.ok(await page.locator('#ad-choices').isHidden());
      assert.deepEqual(await page.evaluate(()=>['meta','tiktok'].map(k=>localStorage.getItem('brightwell.'+k+'.v1'))),[null,null]);
    }
  } finally { await page.close(); }
  const basic=await browser.newPage({viewport:{width:390,height:844},javaScriptEnabled:false});
  try {
    await serveLocal(basic);
    await basic.goto(origin);
    assert.equal(await basic.locator('#menu > a:visible').count(),6);
    assert.equal(await basic.locator('#menu .mobile-social a:visible').count(),5);
    assert.equal(await basic.locator('#lifenook-interest:visible,#business-interest:visible').count(),2);
    assert.equal(await basic.locator('.switch:visible,.screen-bar:visible,.record-options:visible,.quantity:visible').count(),0);
  } finally { await basic.close(); }
  console.log('PASS',browser.browserType().name(),'old waitlist links, campaign reload, close without consent and script-free navigation');
}
async function verifyMotion(browser,width) {
  const page=await browser.newPage({viewport:{width,height:860},reducedMotion:'no-preference'});
  try {
    await (live?guardLive:serveLocal)(page);
    requireOK(await page.goto(origin),'Motion');
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const show=async selector=>{
      await page.locator(selector).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForFunction(s=>document.querySelector(s).classList.contains('in-frame'),selector,{timeout:6500});
    };
    await page.locator('#tour>summary').click();
    await page.locator('.hero').evaluate(e=>e.scrollIntoView({behavior:'instant'}));
    await page.waitForFunction(()=>document.getElementById('rays').hasAttribute('width'));
    if (!live) {
      await page.evaluate(()=>{
        const ctx=document.getElementById('rays').getContext('2d');
        const clear=ctx.clearRect.bind(ctx);
        window.rayPaints=0;
        ctx.clearRect=(...args)=>{ window.rayPaints++; clear(...args); };
      });
      const moving=async()=>page.waitForFunction(before=>getComputedStyle(document.getElementById('rays')).opacity!==before,await page.locator('#rays').evaluate(el=>getComputedStyle(el).opacity),{timeout:5000});
      await moving();
      await page.locator('#enlarge').click();
      const paints=await page.evaluate(()=>window.rayPaints);
      await page.waitForFunction(t=>performance.now()-t>300,await page.evaluate(()=>performance.now()));
      assert.equal(await page.evaluate(()=>window.rayPaints),paints,'Do not redraw behind the screenshot viewer');
      await page.keyboard.press('Escape');
      await moving();
    }
    assert.equal(await page.locator('#spot').getAttribute('width'),null,'Do not size a full-width footer canvas on first paint');
    await show('.nook-stars');
    const lit=page.locator('.nook-stars i').first();
    assert.equal(await lit.evaluate(el=>getComputedStyle(el).animationIterationCount),'infinite');
    const opacity=await lit.evaluate(el=>getComputedStyle(el).opacity);
    await page.waitForFunction(value=>getComputedStyle(document.querySelector('.nook-stars i')).opacity!==value,opacity,{timeout:6000});
    await show('.diagram');
    const values=()=>page.locator('.diagram .pulse').evaluateAll(nodes=>nodes.map(el=>{
      const style=getComputedStyle(el);
      return [style.animationIterationCount,style.animationPlayState,style.opacity];
    }));
    // Previous version stopped after 4.2 seconds plus a 460 ms stagger.
    await page.waitForTimeout(6700);
    const first=await values();
    assert.equal(first.length,2);
    for(const [count,state] of first)assert.deepEqual([count,state],['infinite','running']);
    await page.waitForFunction(previous=>[...document.querySelectorAll('.diagram .pulse')].every((e,i)=>
      getComputedStyle(e).opacity!==previous[i][2]),first,{timeout:3500});
    await page.locator('#order').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForFunction(()=>!document.querySelector('.diagram').classList.contains('in-frame'),null,{timeout:4000});
    assert((await values()).every(v=>v[1]==='paused'));
    await show('.diagram');
    assert((await values()).every(v=>v[1]==='running'));
    await page.locator('#motion').evaluate(el=>el.click());
    assert((await values()).every(v=>v[0]!=='infinite'));
    await page.locator('#motion').evaluate(el=>el.click());
    assert((await values()).every(v=>v[0]==='infinite'));
    assert.equal(await page.locator('#planner').evaluate(e=>getComputedStyle(e).opacity),'1','Play must not fade the planner again');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>document.getElementById('motion').disabled);
    assert((await values()).every(v=>v[0]!=='infinite'));
    console.log('PASS',live?'LIVE':'LOCAL',browser.browserType().name(),width,'star twinkle, both paths moving beyond 6.7s, pause, resume and reduced motion');
  }finally{await page.close()}
}
async function check(browser, width) {
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce',hasTouch:width<=720,isMobile:width<=720});
  page.setDefaultTimeout(6500);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  try {
    if(live) await guardLive(page); else await serveLocal(page);
    if(live && width===390) await verifyLiveAssets(page);
    // Check initial keyboard navigation before scrolling lazy images into view.
    // WebKit on touch/mobile uses platform link-tab preferences; desktop verifies
    // actual Tab traversal, while touch validates explicit focus and activation.
    requireOK(await page.goto(origin),'Homepage keyboard entry');
    await page.bringToFront();
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    if (browser.browserType().name()==='webkit' && width<=720) await page.locator('.skip').focus();
    else await page.keyboard.press('Tab');
    await page.waitForFunction(()=>{const e=document.querySelector('.skip');return document.activeElement===e && e.getBoundingClientRect().top>=0;},{},{timeout:4000}).catch(async err=>{
      const diagnostic=await page.locator('.skip').evaluate(e=>({
        active:document.activeElement===e, focus:e.matches(':focus'), top:e.getBoundingClientRect().top,
        transform:getComputedStyle(e).transform, documentFocused:document.hasFocus()
      }));
      throw Error(browser.browserType().name()+' '+width+' skip link did not appear. '+JSON.stringify(diagnostic)+' '+err.message);
    });
    const skip=await page.locator('.skip').evaluate(e=>({
      focused:document.activeElement===e, active:document.activeElement?.tagName+' '+document.activeElement?.className,
      top:e.getBoundingClientRect().top, bottom:e.getBoundingClientRect().bottom, viewport:innerHeight
    }));
    assert.ok(skip.focused && skip.top>=0 && skip.bottom<=skip.viewport,'Keyboard skip link visible: '+JSON.stringify(skip));
    // The browser can report the same-page URL just after Enter returns.
    await Promise.all([
      page.waitForURL(origin+'#main', {waitUntil:'commit', timeout:4000}),
      page.keyboard.press('Enter')
    ]);
    assert.equal(new URL(page.url()).hash,'#main','Skip link activates main content');
    await assertPage(page,'');
    await capture(page,browser,width,'');
    assert.equal(await page.locator('form,iframe,#waitlist,#preferences').count(),0);
    assert.equal(await page.locator('#copy-email').innerText(),'hello@brightwell.studio');
    assert.equal(await page.locator('#contact a.primary').getAttribute('href'),'mailto:hello@brightwell.studio');
    assert.equal(await page.locator('#partnership').count(),1);
    const targets=['/signup/?form=lifenook','/signup/?form=business'];
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    for(const [i,form] of ['lifenook','business'].entries()){
      const primary=page.locator('#products #'+form+'-interest');
      assert.equal(await primary.getAttribute('href'),targets[i]);
      assert.equal(await primary.getAttribute('rel'),'noreferrer');
      const b=await primary.boundingBox();
      assert(b && b.height>=44,form+' accessible waitlist target');
      const jump=page.locator('.jump a[href="#order"]');
      if(i && await jump.isVisible()){
        const j=await jump.boundingBox();
        assert(j.y>=0 && j.y+j.height<=844,'Business shortcut visible on first screen');
        await jump.click();
        await page.waitForFunction(()=>document.getElementById('business-interest').getBoundingClientRect().bottom<=innerHeight);
        assert((await primary.boundingBox()).y>=0,'Business waitlist visible after shortcut');
      }else assert(b.y>=0 && b.y+b.height<=844,form+' waitlist within first screen '+JSON.stringify(b));
    }
    await page.locator('#tour>summary').click();
    for(const [i,product] of ['life','shop'].entries()){
      await page.locator('[data-product-choice='+product+']').click();
      const link=page.locator('#tour .card-join:visible');
      assert.equal(await link.getAttribute('href'),targets[i]);
      assert.equal(await link.getAttribute('rel'),'noreferrer');
      const box=await link.boundingBox();
      assert(box.height>=44,product+' accessible tour waitlist');
      const shot=page.locator('.shot:visible img');
      await shot.evaluate(img=>img.decode());
      await page.locator('#enlarge').press('Enter');
      assert(await page.locator('#viewer').isVisible());
      assert.equal(await page.locator('#viewer img').evaluate(e=>e.src),await shot.evaluate(e=>e.src));
      await page.keyboard.press('Escape');
      assert(await page.locator('#viewer').isHidden());
    }
    await page.locator('[data-product-choice=life]').click();
    await page.locator('#more').click();
    assert.equal(await page.locator('#result strong').textContent(),'11 candles · $55 in materials');
    await page.locator('[data-example=higher-costs]').click();
    assert.equal(await page.locator('[data-price-total]').innerText(),'$11.86');
    for(const href of ['#lifenook','#business','#faq','#about','#contact','#products'])await checkAnchor(page,href);
    for(const route of ['development/',...sharePages,...pages.slice(2)]){
      await assertPage(page,route);
      const links=await page.locator('a[href^="/signup/?form="]').evaluateAll(ls=>ls.map(a=>a.getAttribute('href')));
      if(route==='development/')assert.deepEqual(links,[targets[1],targets[0]]);
      if(sharePages.includes(route)){
        assert.deepEqual(links,[targets[sharePages.indexOf(route)]]);
        assert(await page.locator('.open-image').count()>=3);
      }
      await capture(page,browser,width,route);
    }
    if (width===390) {
      for (const product of ['lifenook','business']) {
        const fragment = '#'+product+'-updates';
        await page.goto(origin+fragment,{waitUntil:'commit'});
        await page.waitForURL(origin+'development/'+product+'/'+fragment,{timeout:7500});
        assert.equal(await page.locator(fragment).count(),1,'Previous homepage bookmark reaches its update');
      }
    }
    assert.deepEqual(errors,[],'No page runtime errors');
    console.log('PASS:',live?'LIVE':'LOCAL',browser.browserType().name(),width,'all public routes, contrast, CSS, keyboard, touch targets, cards, gallery and anchor clearance');
  } finally { await page.close(); }
}
(async()=>{
  if(live && process.argv.includes('--wait-for-deployment')) await waitForDeployment();
  for(const type of (process.env.BROWSER==='chromium'?[chromium]:process.env.BROWSER==='webkit'?[webkit]:[chromium,webkit])){
    const browser=await type.launch(type===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH,chromiumSandbox:true}:{});
    try {
      if(!process.argv.includes('--motion-only'))await theme.checkVisits(browser, origin, live ? guardLive : serveLocal, !live);
      if(!live && !process.argv.includes('--motion-only'))await verifyNavigation(browser);
      if(!process.argv.includes('--motion-only'))for(const width of [768,1024,1440,320,375,390,430])await check(browser,width);
      await verifyMotion(browser,type===chromium?1366:390);
    }
    finally { await browser.close(); }
  }
})().catch(e=>{console.error(e);process.exitCode=1});
