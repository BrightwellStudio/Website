/* Run with the loopback preview server active. Intercept the collector before delivery.
   A visible Chrome window is intentional: the Meta SDK suppresses events in headless Chrome. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const site = 'http://127.0.0.1:48731';
(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:false});
  try {
    const page = await browser.newPage();
    const leads = [];
    await page.route('https://www.facebook.com/tr/**', async route => {
      const request = route.request();
      const params = new URL(request.url()).searchParams;
      for (const [key,value] of new URLSearchParams(request.postData() || '')) params.set(key,value);
      if (params.get('ev') === 'Lead') leads.push([params.get('id'),params.get('cd[content_name]')]);
      await route.fulfill({status:200,contentType:'text/plain',body:''});
    });
    await page.route('https://tally.so/embed/**',route => route.fulfill({contentType:'text/html',body:'<title>Test waitlist</title>'}));
    await page.goto(site+'/?utm_source=facebook&utm_medium=paid_social');
    await page.getByRole('button',{name:'Allow Meta'}).click();
    for (const [key,id] of [['lifenook','9NOGxX'],['business','WJP9QR']]) {
      await page.goto(site+'/?utm_source=facebook&utm_medium=paid_social');
      await page.locator('a[href="/signup/?form='+key+'&via=meta"]').first().click();
      await page.locator('#share-lead').check();
      await page.frameLocator('#signup-frame').locator('title').waitFor({state:'attached'});
      const frame = page.frames().find(item=>item.url().startsWith('https://tally.so/embed/'));
      const received = page.waitForRequest(req=>req.url().startsWith('https://www.facebook.com/tr/') && (req.url()+' '+req.postData()).includes('Lead'));
      await frame.evaluate(({id,site})=>{
        const event={event:'Tally.FormSubmitted',payload:{formId:id,id:'fixture'}};
        parent.postMessage(event,site);
        parent.postMessage(event,site);
      },{id,site});
      await received;
      await page.reload();
    }
    assert.deepEqual(leads,[['1722507386248235','lifenook_waitlist'],['1722507386248235','business_waitlist']]);
    console.log('PASS Real Meta SDK produced exactly two intercepted Lead requests, one per waitlist.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
