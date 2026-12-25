// Run with Node and playwright-core with Chromium installed.
// Pass a saved HTML response as the first argument to check a deployed copy.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const source = process.argv[2] || path.join(__dirname, '..', 'index.html');
const home = 'https://brightwell.studio/';
const forms = [
  ['interest', '5HnhtAlyw', {name:'Test Person', business:'Test Store', email:'demo@example.com', location:'Example, MS'}],
  ['waitlist', '0HOfEXgFt', {email:'demo@example.com', name:'Test Person'}]
];

async function check(browser, width) {
  const page = await browser.newPage({viewport:{width, height:844}, reducedMotion:'reduce'});
  page.setDefaultTimeout(4000);
  const posts = [];
  let outcome;
  // No request can reach the website or Formspark.
  await page.route('**/*', route => {
    const request = route.request();
    if (request.url().split('#')[0] === home && request.method() === 'GET')
      return route.fulfill({path:source, contentType:'text/html; charset=utf-8'});
    if (request.url().startsWith('https://submit-form.com/') && request.method() === 'POST') {
      const data = Object.fromEntries(new URLSearchParams(request.postData()));
      posts.push([request.url(), data]);
      return route.fulfill({status:200, contentType:'text/html', body:'<p>Mock Formspark response</p>'});
    }
    return route.abort();
  });
  for (const [id, endpoint, values] of forms) {
    await page.goto('about:blank');
    await page.goto(home);
    assert.equal(await page.locator('form').count(), 2);
    const target = 'https://submit-form.com/' + endpoint;
    const form = page.locator('form[action="' + target + '"]');
    const submit = form.locator('button');
    const alert = form.locator('.submission-error');
    assert.equal(await form.locator('input:not([type=hidden])').count(), Object.keys(values).length);
    assert.equal(await alert.isVisible(), false);
    const start = posts.length;
    const fill = async () => {
      for (const [name, value] of Object.entries(values))
        await form.locator('input[name=' + name + ']').fill(value);
    };
    await fill();
    for (const [name,value] of Object.entries(values)) {
      const input = form.locator('input[name=' + name + ']');
      assert.ok(await input.evaluate(el => el.required));
      for (const bad of ['', name === 'email' ? 'bad-address' : '   ']) {
        await input.fill(bad);
        await submit.click();
        assert.equal(posts.length, start);
        assert.ok(await input.evaluate(el => document.activeElement === el && !el.validity.valid), id+' '+name);
        assert.ok(await form.locator('input[name=' + name + '] + .field-error').isVisible());
        assert.ok(await alert.isVisible());
        await input.fill(value);
        assert.equal(await alert.isVisible(), false);
      }
    }
    for (outcome of ['_error','_redirect']) {
      await fill();
      const expected = {...values, _redirect:home+'#'+id+'-sent', _error:home+'#'+id+'-error', _append:'false'};
      await submit.click();
      await page.goto(posts.at(-1)[1][outcome]);
      await page.locator('#'+id+(outcome==='_error'?'-error':'-sent')).waitFor();
      assert.deepEqual(posts.at(-1), [target,expected]);
      assert.equal(await form.isVisible(), outcome==='_error');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.equal(posts.length, start+2);
    await page.locator('#'+id+'-sent a').click();
    assert.ok(await form.isVisible());
    console.log('PASS',width,id,'invalid inputs, error, retry, success and reset');
  }
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try { await Promise.all([390, 1440].map(width => check(browser,width))); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
