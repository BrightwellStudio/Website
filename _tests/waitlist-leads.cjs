// Offline browser fixtures only. All requests intercepted, no Tally records or TikTok events.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium, webkit} = require('playwright-core');
const root = path.resolve(__dirname,'..');
const site = 'https://brightwell.studio';
const paid = '/?utm_source=tiktok&utm_medium=paid_social&utm_campaign=123&ttclid=E.private-click-id';
const loader = 'https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=DCPTB63C77U8HS87UMQ0&lib=ttq';
const setting = 'brightwell.tiktok.v1';
const receiptKey = 'brightwell.pendingLead';
const waitlists = {lifenook:'9NOGxX', business:'WJP9QR'};
async function run(engine, width) {
  const browser = await engine.launch(engine === chromium && process.env.CHROME_PATH ?
    {executablePath:process.env.CHROME_PATH,chromiumSandbox:true} : {});
  try {
    const context = await browser.newContext({viewport:{width,height:846},serviceWorkers:'block'});
    context.setDefaultTimeout(6000);
    const errors=[],other=[],requests=[],embeds=[];
    let block=false;
    context.on('weberror',e=>errors.push(e.error().message));
    await context.route('**/*',route=>{
      const r=route.request(), url=new URL(r.url());
      if(r.method()==='GET' && url.origin===site) {
        const file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
        if(file.startsWith(root+path.sep) && fs.existsSync(file)) return route.fulfill({path:file});
      }
      if(url.origin==='https://tally.so' && r.method()==='GET') {
        embeds.push([r.url(),r.headers().referer]);
        return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Offline form</title><body>Tally test fixture</body></html>'});
      }
      if(r.url()===loader && r.method()==='GET') {
        requests.push([r.frame().url(),r.headers().referer]);
        if(block) return route.abort();
        return route.fulfill({contentType:'application/javascript',body:'window.stubLoaded=true;'});
      }
      other.push(r.url());
      return route.abort();
    });
    const page=await context.newPage();
    const go=p=>page.goto(site+p);
    const wait=page.locator('#share-lead');
    const click=s=>page.locator(s).click();
    const off=async()=>assert.equal(await page.evaluate(()=>typeof window.ttq),'undefined');
    const snap=async name=>{
      if (!process.env.LEAD_EVIDENCE) return;
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:path.join(process.env.LEAD_EVIDENCE,engine.name()+'-'+width+'-'+name+'.png')});
    };
    const clean=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const setPref=value=>page.evaluate(([k,v])=>{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);},[setting,value]);
    const wrap=async key=>{
      const id=waitlists[key];
      await go('/signup/?form='+key+'&via=tiktok');
      assert.equal(page.url(),site+'/signup/?form='+key);
      assert.equal(await page.locator('#direct').getAttribute('href'),'https://tally.so/r/'+id);
      assert.deepEqual(embeds.at(-1),['https://tally.so/embed/'+id+'?alignLeft=1',undefined]);
      assert.equal(await page.locator('#choice').isVisible(),false);
      assert.equal(await wait.isChecked(),false);
      await off();
    };
    // Send browser-delivered postMessage events from the expected embedded frame.
    const payload=(formId,id='private-response')=>({formId,id,respondentId:'private-person',fields:[{value:'private@example.com'}]});
    async function send(formId,options={}) {
      const frame=page.frames().find(f=>f.url().startsWith('https://tally.so/embed/'));
      assert.ok(frame);
      const message={event:options.event||'Tally.FormSubmitted',payload:payload(formId,options.id)};
      await frame.evaluate(({message,twice,object,malformed})=>{
        const data=malformed?'bad json':object?message:JSON.stringify(message);
        parent.postMessage(data,'https://brightwell.studio');
        if(twice)parent.postMessage(data,'https://brightwell.studio');
      },{message,...options});
    }
    const submit=async(id,opts={})=>{
      await Promise.all([page.waitForURL(site+'/confirmed/',{waitUntil:'load'}),send(id,opts)]);
      assert.equal(page.url(),site+'/confirmed/');
      assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),receiptKey),null);
    };
    const unchanged=async()=>{
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
      await off();
      assert.equal(requests.length,0);
    };
    const marker='tt_test_id=DCPTB63C77U8HS87UMQ0_1798560000';
    const testLink='/?utm_source=tiktok&utm_medium=paid_social&'+marker;
    await go(testLink);
    assert.ok(await page.locator('#ad-choices').isVisible());
    await off();
    await click('#ad-decline');
    await go(testLink);
    await unchanged();
    await setPref('allow');
    for(const bad of ['/?'+marker, testLink+'&'+marker, testLink+'&extra=1', testLink+'x',
        testLink.replace('DCPT','ZZZZ'), testLink.replace('1798560000','123'), testLink+'&utm_campaign=42']) {
      await go(bad);
      await unchanged();
      assert.equal(await page.locator('.choice.business .card-join').getAttribute('href'),'/signup/?form=business');
    }
    await go(testLink);
    assert.equal(await page.locator('.choice.lifenook .card-join').getAttribute('href'),'/signup/?form=lifenook&via=tiktok');
    assert.equal(await page.locator('.choice.business .card-join').getAttribute('href'),'/signup/?form=business&via=tiktok');
    assert.equal(requests.length,1);
    assert.deepEqual(await page.evaluate(()=>window.ttq.slice()),[['page']]);
    assert.equal(await page.locator('a[href*="tt_test_id"]').count(),0);
    requests.length=0;
    await setPref(null);
    await go(paid);
    assert.equal(await page.locator('.choice.lifenook .card-join').getAttribute('href'),'/signup/?form=lifenook');
    await click('#ad-decline');
    await wrap('business');
    assert.equal(await wait.isVisible(),false);
    await send(waitlists.business);
    await unchanged();
    await setPref(null);
    await go(paid);
    // A visitor may choose a product before responding to the measurement prompt.
    await click('#tour > summary');
    await click('[data-product-choice=shop]');
    assert.equal(page.url(),site+paid);
    assert.equal(await page.locator('.choice.business .card-join').getAttribute('href'),'/signup/?form=business');
    await click('#ad-allow');
    assert.equal(await page.locator('.choice.business .card-join').getAttribute('href'),'/signup/?form=business&via=tiktok');
    await click('[data-product-choice=life]');
    assert.equal(page.url(),site+paid);
    for(const [key,id] of Object.entries(waitlists)){
      const links=page.locator('a[href="/signup/?form='+key+'&via=tiktok"]');
      assert.ok(await links.count()>=2,key);
      assert.equal(await page.locator('a[href="https://tally.so/r/'+id+'"]').count(),0);
    }
    assert.deepEqual(await page.evaluate(()=>window.ttq.slice()),[['page']]);
    await click('.choice.lifenook .card-join');
    // The signup page strips the campaign flag during initialization.
    await page.waitForURL(site+'/signup/?form=lifenook',{waitUntil:'load',timeout:5000});
    assert.equal(page.url(),site+'/signup/?form=lifenook');
    assert.equal(await wait.isVisible(),true);
    assert.equal(await wait.isChecked(),false);
    await clean();
    await snap('optional');
    requests.length=0;
    await send('9NOGxX'); // opted in to visits only
    await unchanged();
    assert.ok(await wait.isDisabled());
    await go('/');
    assert.equal(await page.locator('.choice.business .card-join').getAttribute('href'),'/signup/?form=business');
    await go('/development/?utm_source=tiktok&utm_medium=paid_social');
    assert.deepEqual(await page.locator('.update-actions a.button').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),['/signup/?form=business&via=tiktok','/signup/?form=lifenook&via=tiktok']);
    await go('/development/lifenook/?ttclid=Ad_1');
    assert.ok(await page.locator('a[href="/signup/?form=lifenook&via=tiktok"]').count());
    await go(paid+'&name=private');
    assert.equal(await page.locator('.choice.lifenook .card-join').getAttribute('href'),'/signup/?form=lifenook');
    requests.length=0;
    for (const key of Object.keys(waitlists)){
      const id=waitlists[key];
      await wrap(key);
      await wait.check();
      await page.evaluate(data=>window.dispatchEvent(new MessageEvent('message',{
        data,origin:'https://tally.so',source:document.querySelector('#signup-frame').contentWindow
      })),{event:'Tally.FormSubmitted',payload:payload(id)});
      await send(id,{event:'Tally.FormLoaded'});
      await send(id,{event:'Tally.FormPageView'});
      await send(id,{event:'Tally.FormSubmitFailed'});
      await send(id,{malformed:true});
      await send(id,{id:'  '});
      await send(id,{id:17});
      await send(id,{id:null});
      await send('different-form');
      await page.evaluate(data=>window.postMessage(data,location.origin),{event:'Tally.FormSubmitted',payload:payload(id)});
      await unchanged();
      assert.ok(await wait.isEnabled());
      await submit(id,{twice:true,object:key==='business'});
      assert.equal(await page.locator('h1').innerText(),'Thanks for joining the waitlist.');
      assert.equal(await page.locator('a[href="/privacy/#tiktok"]').count(),1);
      assert.deepEqual(requests.splice(0),[[site+'/confirmed/',undefined]]);
      const hits=await page.evaluate(()=>window.ttq.slice());
      assert.deepEqual(hits,[['track','Lead',{content_name:key+'_waitlist'}]]);
      assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([window.ttq,localStorage,sessionStorage,history.state,location.href,document.referrer])),/private|@|ttclid|utm_|9NOGxX|WJP9QR|respondent|fields/);
      await clean();
      await snap('receipt');
      await page.reload();
      await unchanged();
      await page.goBack();
      await page.goForward();
      await off();
      assert.equal(requests.filter(([url])=>url.includes('/confirmed/')).length,0);
      requests.length=0;
    }

    const nonce='22222222-2222-4222-8222-222222222222';
    for(const [suffix,age,form,channel='tiktok'] of [
      ['',0,'lifenook'],['#'+nonce,31000,'business'],['#'+nonce,-50000,'business'],
      ['#'+nonce,0,'lifenook-beta'],['?contact=private#'+nonce,0,'business'],['#bad',0,'lifenook'],
      ['#'+nonce,0,'business','unknown'],['#'+nonce,0,'lifenook',null]
    ]){
      await go('/signup/');
      await page.evaluate(({nonce,age,form,channel,k})=>sessionStorage.setItem(k,JSON.stringify({nonce,form,channel:channel??undefined,at:Date.now()-age})),{nonce,age,form,channel,k:receiptKey});
      await go('/confirmed/'+suffix);
      await unchanged();
      assert.doesNotMatch(await page.locator('h1').innerText(),/Thanks for joining/);
      assert.equal(await page.locator('a[href="/privacy/#information-we-collect"]').count(),1);
      assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),receiptKey),null);
    }
    await go('/signup/');
    await go('/confirmed/#'+nonce);
    await unchanged();
    for(const q of ['form=lifenook-beta&via=tiktok','form=business-pilot&via=tiktok','form=lifenook&via=tiktok&foo=1','form=lifenook&via=tiktok&via=tiktok','form=lifenook&via=tiktok&form=business','form=business']){
      await go('/signup/?'+q);
      assert.equal(await wait.isVisible(),false,q);
    }
    await wrap('lifenook');
    await wait.check();
    await page.reload(); // abandoned
    assert.equal(await wait.isVisible(),false);
    await send('9NOGxX');
    await unchanged();
    await wrap('lifenook');
    await wait.check();
    await setPref('deny');
    await send('9NOGxX');
    await unchanged();
    await setPref('allow');
    await wrap('business');
    await wait.check();
    const otherTab=await context.newPage();
    await otherTab.goto(site+'/privacy/');
    await otherTab.locator('#ad-settings').click();
    await otherTab.locator('#ad-decline').click();
    await wait.waitFor({state:'hidden'});
    await send('WJP9QR');
    await unchanged();
    await otherTab.close();
    await setPref('allow');
    for(const signal of ['globalPrivacyControl','doNotTrack','localStorage','sessionStorage']){
      await wrap('lifenook');
      await wait.check();
      await page.evaluate(s=>{
        if(s.endsWith('Storage'))Object.defineProperty(window,s,{get(){throw Error('denied')}});
        else Object.defineProperty(navigator,s,{value:s==='doNotTrack'?'1':true});
      },signal);
      await send('9NOGxX');
      await unchanged();
      assert.equal(page.url(),site+'/signup/?form=lifenook');
    }
    block=true;
    await wrap('business');
    await wait.check();
    await submit('WJP9QR');
    assert.equal(await page.locator('h1').innerText(),'Thanks for joining the waitlist.');
    assert.equal(requests.length,1);
    assert.deepEqual(other,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),width,'both opt-in Lead labels, two separate permissions, form isolation, denial, invalid messages, replay, expiry, blocked storage/SDK, direct links and refresh');
  }finally{await browser.close();}
}
(async()=>{
  await run(chromium,360);
  await run(webkit,390);
})().catch(e=>{console.error(e);process.exitCode=1;});
