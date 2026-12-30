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
 context.on('weberror',e=>errors.push(e.error().message));
 try {
  await context.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(r.method()==='GET'&&u.origin===site){const f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});}
   if(r.method()==='GET'&&r.url()===metaLoader){loaderRequests.push('meta');return route.fulfill({contentType:'application/javascript',body:"for(const a of fbq.queue){if(a[0]==='track')console.log('META_FIXTURE '+JSON.stringify(Array.from(a)));}window.metaStubLoaded=true;"});}
   if(r.method()==='GET'&&r.url()===tikLoader){loaderRequests.push('tiktok');return route.fulfill({contentType:'application/javascript',body:"window.ttq.revokeConsent=()=>{};window.tiktokStubLoaded=true;"});}
   if(r.method()==='GET'&&u.origin==='https://tally.so'&&u.pathname.startsWith('/embed/')){embeds.push([u.href,r.headers().referer]);return route.fulfill({contentType:'text/html',body:'<!doctype html><html><title>Offline Tally fixture</title><body>Fake form only.</body></html>'});}
   blocked.push([r.method(),u.origin,u.pathname]);return route.abort();
  });
  const page=await context.newPage();
  page.on('console',m=>{if(m.text().startsWith('META_FIXTURE '))events.push(JSON.parse(m.text().slice(13)));});
  const go=route=>page.goto(site+route);
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  const off=async()=>assert.deepEqual(await page.evaluate(()=>[typeof window.fbq,typeof window.ttq]),['undefined','undefined']);
  const metaOff=async()=>assert.equal(await page.evaluate(()=>typeof window.fbq),'undefined');
  const tikOff=async()=>assert.equal(await page.evaluate(()=>typeof window.ttq),'undefined');
  const externalLinks=async()=>assert.deepEqual(await page.locator('.card-join').evaluateAll(ls=>ls.map(a=>a.href)),Object.values(waitlists).map(id=>'https://tally.so/r/'+id));
  const paidMetaLinks=async()=>assert.deepEqual(await page.locator('.card-join').evaluateAll(ls=>ls.map(a=>a.href)),Object.keys(waitlists).map(form=>site+'/signup/?form='+form+'&utm_source=facebook&utm_medium=paid_social'));
  const leadCount=()=>events.filter(x=>x[1]==='Lead').length;
  const geometry=async()=>{const m=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(m.scroll<=m.width,JSON.stringify(m));};
  await go('/');await off();await externalLinks();
  assert.equal(loaderRequests.length,0);
  await go(metaPaid);assert.ok(await page.locator('#ad-choices').isVisible());await off();await geometry();await paidMetaLinks();
  assert.deepEqual(await page.locator('#ad-choices button:visible').allTextContents(),['Decline Meta','Allow Meta']);
  await page.locator('#meta-decline').click();await go(metaPaid);await off();await paidMetaLinks();
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('brightwell.meta.v1'),localStorage.getItem('brightwell.tiktok.v1')]),['deny',null]);
  await go(tikPaid);assert.ok(await page.locator('#ad-choices').isVisible());await off();await page.locator('#ad-allow').click();await page.waitForFunction(()=>window.tiktokStubLoaded);await metaOff();
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('brightwell.meta.v1'),localStorage.getItem('brightwell.tiktok.v1')]),['deny','allow']);
  assert.deepEqual(await page.locator('.card-join').evaluateAll(ls=>ls.map(a=>a.getAttribute('href'))),['/signup/?form=lifenook&via=tiktok','/signup/?form=business&via=tiktok']);
  await page.getByRole('button',{name:'Ad choices'}).click();await page.locator('#ad-decline').click();
  await go(metaPaid);await off();await page.getByRole('button',{name:'Ad choices'}).click();await page.locator('#meta-allow').click();await page.waitForFunction(()=>window.metaStubLoaded);await tikOff();
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('brightwell.meta.v1'),localStorage.getItem('brightwell.tiktok.v1')]),['allow','deny']);
  assert.deepEqual(await page.locator('.card-join').evaluateAll(ls=>ls.map(a=>a.getAttribute('href'))),['/signup/?form=lifenook&via=meta','/signup/?form=business&via=meta']);
  assert.equal(await page.locator('#partnership').getAttribute('href'),'mailto:hello@brightwell.studio?subject=Brightwell%20Studio%20partnership');
  async function open(form,id){
   await go(metaPaid);await page.locator('[data-product-choice='+(form==='business'?'shop':'life')+']').click();await page.locator('a[href="/signup/?form='+form+'&via=meta"]').first().click();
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
   const count=leadCount();
   await open(form,id);await send(id);await page.locator('#share-lead:disabled').waitFor({state:'attached'});assert.equal(leadCount(),count);assert.equal(page.url(),site+'/signup/?form='+form);
   await open(form,id);await page.locator('#share-lead').check();await send('wrong-id',true);await settle();assert.equal(leadCount(),count);await go('/confirmed/');await off();await geometry();
   await open(form,id);await page.locator('#share-lead').check();await Promise.all([page.waitForURL(site+'/confirmed/'),send(id,true)]);await page.waitForFunction(()=>window.metaStubLoaded);await tikOff();await geometry();
   assert.deepEqual(events.filter(x=>x[1]==='Lead').slice(count),[['track','Lead',{content_name:form+'_waitlist'}]]);
   await page.reload();await off();assert.equal(leadCount(),count+1);
  }
  await go(metaPaid);await page.getByRole('button',{name:'Ad choices'}).click();await page.locator('#meta-decline').click();await go(metaPaid);await off();await paidMetaLinks();
  for(const [form,id] of Object.entries(forms)){await go('/signup/?form='+form);await page.frameLocator('#signup-frame').locator('title').waitFor({state:'attached'});assert.equal(await page.locator('#direct').getAttribute('href'),'https://tally.so/r/'+id);assert.equal(await page.locator('#share-lead').isVisible(),false);await off();await geometry();}
  await go('/confirmed/');await off();await geometry();assert.equal(leadCount(),2);
  assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),width,'independent consent, no-consent denial, four mock form destinations, invalid/duplicate completion, exactly two isolated Meta Lead labels and refresh');
 } finally {await context.close();await browser.close();}
}
(async()=>{await run(chromium,360);await run(webkit,390);})().catch(e=>{console.error(e);process.exitCode=1});