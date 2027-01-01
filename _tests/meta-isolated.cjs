// Fully intercepted independent Meta/TikTok test, no real trackers, SDKs, forms, or data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright-core');
const root=process.argv[2]||path.resolve(__dirname,'..'),site='https://brightwell.studio',metaPaid='/?utm_source=facebook&utm_medium=paid_social',tikPaid='/?utm_source=tiktok&utm_medium=paid_social&utm_campaign=123&ttclid=E.fixture';
const metaLoader='https://connect.facebook.net/en_US/fbevents.js',tikLoader='https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=DCPTB63C77U8HS87UMQ0&lib=ttq';
const waitlists={lifenook:'9NOGxX',business:'WJP9QR'},forms={...waitlists,'lifenook-beta':'BEZ461','business-pilot':'kb5agZ'};
async function run(engine,width) {
 const browser=await engine.launch(engine===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH,chromiumSandbox:true}:{});
 const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
 context.setDefaultTimeout(6000);
 const events=[],errors=[],blocked=[],loaderRequests=[],embeds=[];
 context.on('weberror',e=>errors.push({path:e.page()?new URL(e.page().url()).pathname:null,message:e.error().message,location:e.error().stack?.split("\n")[1]?.replace(/\?[^: )]+/g,"")}));
 try {
  await context.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(r.method()==='GET'&&u.origin===site){const f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});}
   if(r.method()==='GET'&&r.url()===metaLoader){loaderRequests.push('meta');return route.fulfill({contentType:'application/javascript',body:"for(const a of fbq.queue){if(a[0]==='track')console.log('META_FIXTURE '+JSON.stringify(Array.from(a)));}window.metaStubLoaded=true;"});}
   if(r.method()==='GET'&&r.url()===tikLoader){loaderRequests.push('tiktok');return route.fulfill({contentType:'application/javascript',body:"window.ttq.revokeConsent=()=>{};window.tiktokStubLoaded=true;"});}
   if(r.method()==='GET'&&u.origin==='https://tally.so'&&u.pathname.startsWith('/embed/')){embeds.push([u.href,r.headers().referer]);return route.fulfill({contentType:'text/html',body:'<!doctype html><html><title>Offline Tally fixture</title><body><input aria-label="Offline draft"></body></html>'});}
   blocked.push([r.method(),u.origin,u.pathname]);return route.abort();
  });
  const page=await context.newPage();
  page.on('console',m=>{if(m.text().startsWith('META_FIXTURE '))events.push(JSON.parse(m.text().slice(13)));});
  const go=route=>page.goto(site+route);
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  const off=async()=>assert.deepEqual(await page.evaluate(()=>[typeof window.fbq,typeof window.ttq]),['undefined','undefined']);
  const metaOff=async()=>assert.equal(await page.evaluate(()=>typeof window.fbq),'undefined');
  const tikOff=async()=>assert.equal(await page.evaluate(()=>typeof window.ttq),'undefined');
  const organicLinks=async()=>assert.deepEqual(await page.locator('.quick-link,.pill.cta,.card-join').evaluateAll(ls=>ls.map(a=>a.href)),Array(3).fill(Object.keys(waitlists).map(form=>site+'/signup/?form='+form)).flat());
  const paidMetaLinks=async()=>assert.deepEqual(await page.locator('.quick-link,.pill.cta,.card-join').evaluateAll(ls=>ls.map(a=>a.href)),Array(3).fill(Object.keys(waitlists).map(form=>site+'/signup/?form='+form+'&utm_source=facebook&utm_medium=paid_social')).flat());
  const leadCount=()=>events.filter(x=>x[1]==='Lead').length;
  const geometry=async()=>{const m=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(m.scroll<=m.width,JSON.stringify(m));};
  async function checkReceiptZoom(){
    await page.evaluate(()=>{document.body.style.zoom='2'});
    await settle();
    await geometry();
    const toggle=await page.locator('#appearance').boundingBox();
    assert.ok(toggle && toggle.x>=0 && toggle.x+toggle.width<=width,'Receipt switch fits at 200% zoom');
    await page.evaluate(()=>{document.body.style.zoom=''});
  }
  async function checkBanner(channel){
    const panel=page.locator('#ad-choices');
    assert.ok(await panel.isVisible());
    assert.equal(await panel.getAttribute('data-channel'),channel);
    assert.equal(await panel.evaluate(el=>el.matches(':modal')),false);
    assert.ok(await page.evaluate(()=>[document.body,document.documentElement].every(el=>
      !['hidden','clip'].includes(getComputedStyle(el).overflowY))));
    await page.mouse.move(width/2,740);
    await page.mouse.wheel(0,310);
    await page.waitForFunction(()=>scrollY>30);
    await page.evaluate(()=>scrollTo(0,0));
    await off();
    await geometry();
  }
  await go('/');await off();await organicLinks();
  assert.equal(embeds.length,0,'No Tally contact on the homepage');
  for (const [form,id] of Object.entries(waitlists)) {
    await go('/');
    await page.locator('#tour>summary').click();await page.locator('[data-product-choice='+(form==='business'?'shop':'life')+']').click();
    await page.locator('.card-join:visible').click();
    await page.frameLocator('#signup-frame').locator('title').waitFor({state:'attached'});
    assert.equal(page.url(),site+'/signup/?form='+form);
    assert.deepEqual(embeds.at(-1),['https://tally.so/embed/'+id+'?alignLeft=1',undefined]);
    assert.equal(await page.locator('#direct').getAttribute('href'),'https://tally.so/r/'+id);
    assert.equal(await page.locator('#choice:visible,#lead-choice:visible').count(),0);
    await off();await geometry();
    const draft=page.frameLocator('#signup-frame').getByLabel('Offline draft');
    await draft.fill('keep my place');
    const toggle=page.getByRole('switch',{name:'Dark mode'});
    const checkTheme=async dark=>{
      assert.equal(await toggle.getAttribute('aria-checked'),String(dark));
      const filter=await page.locator('#signup-frame').evaluate(frame=>getComputedStyle(frame).filter);
      if(dark)assert.equal(filter,'none');
      else assert.match(filter,/invert/);
      assert.equal(await draft.inputValue(),'keep my place','Switching themes must not reload Tally');
    };
    // Each succeeding page inherits the previous choice, including the homepage.
    const dark=form==='business';
    await checkTheme(dark);
    await toggle.press('Space');
    await checkTheme(!dark);
    assert.equal(await page.evaluate(()=>localStorage.getItem('brightwell.theme')),dark?'light':'midnight');
    await off();await geometry();
    await send(id);
    await page.locator('#analytics:disabled').waitFor({state:'attached'});
    assert.equal(page.url(),site+'/signup/?form='+form);
    assert.equal(leadCount(),0);
  }
  assert.equal(embeds.length,2);
  await go('/signup/?form=lifenook&form=business');
  assert.equal(await page.locator('#alternatives').isVisible(),true);
  assert.equal(await page.locator('#signup:visible,#signup-frame:visible,#direct:visible').count(),0);
  assert.deepEqual(await page.locator('#alternatives a').evaluateAll(ls=>ls.map(a=>a.href)),Object.keys(waitlists).map(form=>site+'/signup/?form='+form));
  assert.equal(embeds.length,2,'Ambiguous form choice must load neither form');
  await page.route('https://tally.so/embed/**',route=>route.abort());
  const failed=page.waitForEvent('requestfailed',r=>r.url().startsWith('https://tally.so/embed/'));
  await page.locator('#alternatives [data-form=business]').click();
  await failed;
  assert.ok(await page.locator('#direct').isVisible());
  assert.equal(await page.locator('#direct').getAttribute('href'),'https://tally.so/r/'+waitlists.business);
  assert.equal(page.url(),site+'/signup/?form=business');
  await page.unroute('https://tally.so/embed/**');
  assert.equal(loaderRequests.length,0);
  await go(metaPaid);await checkBanner('meta');await paidMetaLinks();
  assert.deepEqual(await page.locator('#ad-choices button:visible').allTextContents(),['Decline Meta','Allow Meta']);
  await page.locator('#meta-decline').click();await go(metaPaid);await off();await paidMetaLinks();
  // Failure to read a tab override must not turn a stored decline into a grant.
  await go('/privacy/');
  await page.locator('#ad-settings').click();
  await page.evaluate(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Disabled','SecurityError')}}));
  await page.locator('#meta-allow').click();
  assert.match(await page.locator('#meta-status').innerText(),/could not save/);
  await go(metaPaid);await off();
  assert.equal(loaderRequests.length,0);
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('brightwell.meta.v1'),localStorage.getItem('brightwell.tiktok.v1')]),['deny',null]);
  await go(tikPaid);await checkBanner('tiktok');await page.locator('#ad-allow').click();await page.waitForFunction(()=>window.tiktokStubLoaded);await metaOff();
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('brightwell.meta.v1'),localStorage.getItem('brightwell.tiktok.v1')]),['deny','allow']);
  assert.deepEqual(await page.locator('.card-join').evaluateAll(ls=>ls.map(a=>a.getAttribute('href'))),['/signup/?form=lifenook&via=tiktok','/signup/?form=business&via=tiktok']);
  await page.getByRole('button',{name:'Ad choices'}).click();await page.locator('#ad-decline').click();
  await go(metaPaid);await off();await page.getByRole('button',{name:'Ad choices'}).click();await page.locator('#meta-allow').click();await page.waitForFunction(()=>window.metaStubLoaded);await tikOff();
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('brightwell.meta.v1'),localStorage.getItem('brightwell.tiktok.v1')]),['allow','deny']);
  assert.deepEqual(await page.locator('.card-join').evaluateAll(ls=>ls.map(a=>a.getAttribute('href'))),['/signup/?form=lifenook&via=meta','/signup/?form=business&via=meta']);
  assert.equal(await page.locator('#partnership').getAttribute('href'),'mailto:hello@brightwell.studio?subject=Brightwell%20Studio%20partnership');
  async function open(form,id){
   await go(metaPaid);await page.locator('#tour>summary').click();await page.locator('[data-product-choice='+(form==='business'?'shop':'life')+']').click();await page.locator('a[href="/signup/?form='+form+'&via=meta"]').first().click();
   await page.frameLocator('#signup-frame').locator('title').waitFor({state:'attached'});
   assert.equal(page.url(),site+'/signup/?form='+form);
   assert.equal(await page.locator('#direct').getAttribute('href'),'https://tally.so/r/'+id);
   assert.deepEqual(embeds.at(-1),['https://tally.so/embed/'+id+'?alignLeft=1',undefined]);
   assert.equal(await page.locator('#share-lead').isChecked(),false);await off();await geometry();
  }
  async function send(id,repeat=false){
   const frame=page.frames().find(f=>f.url().startsWith('https://tally.so/embed/'));assert.ok(frame);
   await frame.evaluate(({id,repeat})=>{const message={event:'Tally.FormSubmitted',payload:{formId:id,id:'fixture-no-person',fields:['synthetic-answer-not-analytics']}};parent.postMessage(message,'https://brightwell.studio');if(repeat)parent.postMessage(message,'https://brightwell.studio');},{id,repeat});
  }
  for(const [form,id] of Object.entries(waitlists)){
   await go(metaPaid);
   const productURL=site+'/development/'+form+metaPaid;
   await page.locator('#tour>summary').click();
   const product=page.locator('a[href="'+productURL+'"]').first();
   assert.ok(await product.evaluate(a=>a.relList.contains('noreferrer')));
   await Promise.all([page.waitForURL(productURL),product.click()]);
   assert.equal(await page.evaluate(()=>document.referrer),'');
   assert.equal(await page.locator('a[data-join]').getAttribute('href'),'/signup/?form='+form+'&via=meta');
   const count=leadCount();
   await open(form,id);await send(id);await page.locator('#share-lead:disabled').waitFor({state:'attached'});assert.equal(leadCount(),count);assert.equal(page.url(),site+'/signup/?form='+form);
   await open(form,id);await page.locator('#share-lead').check();await send('wrong-id',true);await settle();assert.equal(leadCount(),count);await go('/confirmed/');await off();await geometry();
   await open(form,id);
   const theme=form==='lifenook'?'midnight':'light';
   await page.locator('#appearance').click();
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   await page.locator('#share-lead').check();await Promise.all([page.waitForURL(site+'/confirmed/'),send(id,true)]);await page.waitForFunction(()=>window.metaStubLoaded);await tikOff();await geometry();
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   assert.equal(await page.locator('body').evaluate(b=>getComputedStyle(b).backgroundColor),theme==='midnight'?'rgb(15, 23, 42)':'rgb(241, 245, 249)');
   await checkReceiptZoom();
   assert.deepEqual(events.filter(x=>x[1]==='Lead').slice(count),[['track','Lead',{content_name:form+'_waitlist'}]]);
   assert.equal(await page.locator('a[href="/privacy/#meta"]').count(),1);
   await page.reload();await off();assert.equal(leadCount(),count+1);
  }
  for(const blockRemoval of [false,true]){
    await go(metaPaid);
    await page.waitForFunction(()=>window.metaStubLoaded);
    await page.locator('#ad-settings').click();
    await page.evaluate(blockRemoval=>{
      const original=window.fbq;
      window.fbq=(...args)=>{
        if(args[0]==='consent'&&args[1]==='revoke')sessionStorage.setItem('fixture-revoked','yes');
        original(...args);
      };
      sessionStorage.removeItem('fixture-revoked');
      for(const method of blockRemoval?['setItem','removeItem']:['setItem']){
        const saved=Storage.prototype[method];
        Storage.prototype[method]=function(key,...args){
          if(this===localStorage && key==='brightwell.meta.v1')throw new DOMException('Blocked','QuotaExceededError');
          return saved.call(this,key,...args);
        };
      }
    },blockRemoval);
    const start=loaderRequests.length;
    if(blockRemoval){
      await page.locator('#meta-decline').click();
      assert.match(await page.locator('#meta-status').innerText(),/could not save/);
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('brightwell.meta.v1')),'deny');
      await page.reload();
    }else{
      await Promise.all([page.waitForEvent('load'),page.locator('#meta-decline').click()]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('brightwell.meta.v1')),null);
    }
    await off();
    // Reload can retain a paid referrer, so verify the withdrawal on a fresh eligible visit too.
    await go(metaPaid);
    await off();
    assert.equal(loaderRequests.length,start);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('fixture-revoked')),'yes');
    await page.locator('#ad-settings').click();
    await page.locator('#meta-allow').click();
    await page.waitForFunction(()=>window.metaStubLoaded);
  }
  await go(metaPaid);await page.getByRole('button',{name:'Ad choices'}).click();await page.locator('#meta-decline').click();await go(metaPaid);await off();await paidMetaLinks();
  for(const [form,id] of Object.entries(forms)){await go('/signup/?form='+form);await page.frameLocator('#signup-frame').locator('title').waitFor({state:'attached'});assert.equal(await page.locator('#direct').getAttribute('href'),'https://tally.so/r/'+id);assert.equal(await page.locator('#share-lead').isVisible(),false);await off();await geometry();}
  await go('/confirmed/');await off();await geometry();assert.equal(leadCount(),2);
  await checkReceiptZoom();
  assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),width,'independent consent, no-consent denial, four mock form destinations, saved themes and draft retention, invalid/duplicate completion, exactly two isolated Meta Lead labels and refresh');
 } finally {await context.close();await browser.close();}
}
(async()=>{await run(chromium,360);await run(webkit,390);})().catch(e=>{console.error(e);process.exitCode=1});
