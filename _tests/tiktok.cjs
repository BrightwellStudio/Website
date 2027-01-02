// This fixture intercepts every request. It cannot submit forms or emit real ad events.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium, webkit} = require('playwright-core');

const root = path.resolve(__dirname,'..');
const site = 'https://brightwell.studio';
const preview = 'http://localhost:8080';
const landing = '/?ttclid=E.C.P.mock-ad_123';
const paid = '?utm_source=tiktok&utm_medium=paid_social&utm_campaign=123';
const sdk = 'https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=DCPTB63C77U8HS87UMQ0&lib=ttq';
const key = 'brightwell.tiktok.v1';

async function run(engine, width) {
  const browser = await engine.launch(engine === chromium && process.env.CHROME_PATH ?
    {executablePath:process.env.CHROME_PATH, chromiumSandbox:true} : {});
  const context = await browser.newContext({viewport:{width,height:850}, serviceWorkers:'block'});
  const external = [], errors = [];
  let blockSDK = false;
  context.on('weberror', event => errors.push(event.error().message));
  context.setDefaultTimeout(6000);
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && [site,preview].includes(url.origin)) {
      const file = path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
      if (file.startsWith(root+path.sep) && fs.existsSync(file)) return route.fulfill({path:file});
    }
    external.push(request.url());
    if (request.url() !== sdk || blockSDK) return route.abort();
    return route.fulfill({contentType:'application/javascript', body:
      "window.ttq.revokeConsent = () => sessionStorage.setItem('revoked','yes'); window.stubLoaded = true;"});
  });
  const page = await context.newPage();
  const panel = page.locator('#ad-choices');
  const settings = page.getByRole('button',{name:'Ad choices',exact:true});
  const allow = page.locator('#ad-allow');
  const decline = page.locator('#ad-decline');
  const go = route => page.goto(site+route);
  const off = async (p = page) => assert.equal(await p.evaluate(()=>typeof window.ttq), 'undefined',p.url());
  const screenshot = async name => {
    if (!process.env.TIKTOK_SCREENSHOTS) return;
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(process.env.TIKTOK_SCREENSHOTS, engine.name()+'-'+width+'-'+name+'.png')});
  };
  try {
    for (const route of ['/','/?utm_source=tiktok','/?utm_source=tiktok&utm_medium=social',
        '/?utm_source=ig&utm_medium=organic', landing+'&email=private%40example.com',
        landing+'&ttclid=second','/privacy/'+paid,'/terms/'+paid]) {
      await go(route);
      assert.equal(await panel.isVisible(),false,route);
      await off();
    }
    await page.goto(site+landing,{referer:'https://example.org/?contact=private'});
    assert.equal(await panel.isVisible(),false);
    await off();
    await go(landing);
    assert.ok(await panel.isVisible());
    assert.equal(await page.evaluate(()=>document.activeElement===document.body),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await page.locator('.choice.lifenook .card-join').getAttribute('href'),'/signup/?form=lifenook');
    assert.equal(await page.locator('.choice.business .card-join').getAttribute('href'),'/signup/?form=business');
    assert.ok(await panel.evaluate(el => !el.matches(':modal') && getComputedStyle(el).position === 'static'));
    assert.ok(await panel.evaluate(el => el.offsetHeight <= (innerWidth <= 800 ? 155 : 75)), 'compact notice');
    assert.deepEqual(await panel.locator('button:visible').allTextContents(), ['Decline','Allow']);
    assert.ok(await panel.evaluate(el => [...el.querySelectorAll('button')].filter(b=>b.getClientRects().length).every(b=>b.offsetHeight >= 44)));
    assert.equal(await panel.locator('a:visible').getAttribute('href'), '/privacy/#tiktok');
    await screenshot('arrival');
    await page.locator('.palette').click();
    await screenshot('midnight');
    await page.locator('.palette').click();
    await decline.press('Enter');
    await page.reload();
    assert.equal(await panel.isVisible(),false);
    await off();
    assert.deepEqual(external,[]);
    await settings.click();
    await screenshot('settings');
    await page.keyboard.press('Escape');
    assert.equal(await panel.isVisible(),false);
    await settings.click();
    await allow.press('Enter');
    await page.waitForFunction(()=>window.stubLoaded);
    assert.deepEqual(await page.evaluate(()=>window.ttq.slice()),[['page']]);
    await settings.click();
    await allow.click();
    assert.deepEqual(external.splice(0),[sdk],'only one loader on repeat consent');
    for (const route of ['/development/','/development/lifenook/','/development/business/',
        '/blog/','/blog/features-implementation-and-the-learning-curve/','/blog/market-day-costs/','/blog/candle-pricing/','/blog/when-stock-sells-out/','/blog/goals-for-2027/','/blog/wrapping-up-2026/',
        '/blog/building-practical-software-for-small-businesses-and-everyday-life/']) {
      await go(route);
      assert.deepEqual(await page.evaluate(()=>window.ttq.slice()),[['page']], route);
      assert.deepEqual(external.splice(0),[sdk]);
    }
    for (const route of ['/privacy/', '/terms/', '/signup/', landing+'&name=private',
        '/?utm_source=fb&utm_medium=paid_social', '/#private%40example.com']) {
      await go(route);
      await off();
    }
    await page.goto(site+landing,{referer:'https://example.org/?contact=private'});
    await off();
    await page.goto(preview+landing);
    await allow.click();
    await off();
    assert.deepEqual(external,[]);
    await go('/');
    await page.waitForFunction(()=>window.stubLoaded);
    const other = await context.newPage();
    await other.goto(site+'/privacy/');
    await other.locator('#ad-settings').click();
    await Promise.all([page.waitForEvent('load'),other.locator('#ad-decline').click()]);
    await off();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('revoked')),'yes');
    await other.close();
    assert.deepEqual(external.splice(0),[sdk]);
    // A read-only preference store must not restore a withdrawn permission on reload.
    await page.evaluate(k=>localStorage.setItem(k,'allow'),key);
    await go('/');
    await page.waitForFunction(()=>window.stubLoaded);
    assert.deepEqual(external.splice(0),[sdk]);
    await settings.click();
    const blockPreferenceWrites=()=>page.evaluate(key=>{
      for (const method of ['setItem','removeItem']) {
        const original=Storage.prototype[method];
        Storage.prototype[method]=function(name,...rest) {
          if (this===localStorage && name===key) throw new DOMException('Read-only store');
          return original.call(this,name,...rest);
        };
      }
    },key);
    await page.evaluate(()=>sessionStorage.removeItem('revoked'));
    await blockPreferenceWrites();
    await decline.click();
    assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),key),'deny');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('revoked')),'yes');
    await page.reload();
    await off();
    assert.deepEqual(external,[]);
    // A failed re-approval must leave the previous tab-only decline intact.
    await settings.click();
    await blockPreferenceWrites();
    await allow.click();
    assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),key),'deny');
    await page.reload();
    await off();
    assert.deepEqual(external,[]);
    await page.evaluate(k=>sessionStorage.removeItem(k),key);
    await page.evaluate(k=>localStorage.removeItem(k),key);
    await go('/development/lifenook/'+paid);
    assert.ok(await panel.isVisible());
    blockSDK = true;
    await Promise.all([page.waitForEvent('requestfailed', req => req.url()===sdk),allow.click()]);
    assert.deepEqual(external.splice(0),[sdk]);
    assert.ok(await page.locator('main a.button[data-join=life]').isVisible());
    await settings.click();
    await Promise.all([page.waitForEvent('load'),decline.click()]);
    await off();
    await page.close();
    for (const route of ['signup','privacy','terms']) {
      const html = fs.readFileSync(path.join(root,route,'index.html'),'utf8');
      assert.doesNotMatch(html,/DCPTB63C77U8HS87UMQ0|analytics\.tiktok\.com|ttq\.load\(/,route);
    }
    for (const signal of ['globalPrivacyControl','doNotTrack','localStorage','quota']) {
      const test = await context.newPage();
      await test.addInitScript(({key,signal})=>{
        if (signal === 'quota') {
          localStorage.removeItem(key);
          Storage.prototype.setItem = () => {throw new DOMException('Quota exceeded');};
          return;
        }
        localStorage.setItem(key,'allow');
        if (signal==='localStorage') {
          Object.defineProperty(window,signal,{get(){throw new DOMException('Blocked');}});
        } else Object.defineProperty(navigator,signal,{value:signal==='doNotTrack'?'1':true});
      },{key,signal});
      await test.goto(site+landing);
      if (signal==='quota') await test.locator('#ad-allow').click();
      else await test.locator('#ad-settings').click();
      assert.ok(await test.locator('#ad-allow').isDisabled(),signal);
      await off(test);
      await test.close();
    }
    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),width,'TikTok ad arrivals, privacy, withdrawal, blocked storage and SDK, eligible pages, protected routes and offline preview');
  } finally { await browser.close(); }
}
(async()=>{
  await run(chromium,1280);
  await run(chromium,360);
  await run(webkit,390);
})().catch(error=>{ console.error(error); process.exitCode = 1; });
