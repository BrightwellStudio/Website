// Offline accessibility regression. CSS zoom exercises reflow, not native OS text scaling.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require('playwright-core');
const root = path.resolve(__dirname, '..');
const origin = 'https://brightwell.studio';
const pages = ['/', '/development/', '/blog/', '/blog/building-practical-software-for-small-businesses-and-everyday-life/',
  '/blog/features-implementation-and-the-learning-curve/','/blog/goals-for-2027/','/blog/wrapping-up-2026/', '/privacy/', '/terms/', '/development/lifenook/', '/development/business/'];

async function checkHeader(page, compact, open, zoom) {
  const geometry = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('header a, header button, header summary')].flatMap(e => {
      const {left, right, top, bottom, height, width} = e.getBoundingClientRect();
      if (!width || !height || getComputedStyle(e).visibility !== 'visible') return [];
      const label = e.matches('.look>summary')?'Look':e.matches('.follow>summary')?'Follow':e.classList.contains('brand') ? 'Brand' : e.getAttribute('aria-label') || e.innerText.trim();
      return [{label, left, right, top, bottom, height, clipped: e.scrollWidth > e.clientWidth + 1}];
    });
    const collisions = rects.flatMap((a, i) => rects.slice(i + 1).filter(b =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(b => [a.label, b.label]));
    return {viewport: innerWidth, scroll: document.documentElement.scrollWidth, rects, collisions};
  });
  const expected = ['Brand', 'Dark mode'];
  if (compact) expected.push('Look','Menu'); else expected.push('Follow');
  if (!compact || open) {
    expected.push('Products', 'Updates', 'Blog', 'About', 'FAQ', 'Get in touch');
  }
  if(open){
    for (const network of ['Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'X']) expected.push('Brightwell Studio on ' + network);
  }
  assert.deepEqual(geometry.rects.map(r => r.label).sort(), expected.sort(), 'Visible header actions');
  const invalid = geometry.rects.filter(r => r.left < -1 || r.right > geometry.viewport + 1 || r.height < 44 || r.clipped);
  assert.deepEqual(invalid, [], 'Header targets must fit and be at least 44px high');
  assert.deepEqual(geometry.collisions, [], 'Overlapping header actions');
  if (zoom === 1) assert.ok(geometry.scroll <= geometry.viewport, 'Ordinary narrow page reflow: ' + geometry.scroll);
}

async function checkRoute(context, route, zoom) {
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async r => {
    const request = r.request(), url = new URL(request.url());
    const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (url.origin !== origin || request.method() !== 'GET' || !file.startsWith(root + path.sep) ||
        !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      errors.push('Unexpected request ' + url.origin + url.pathname);
      return r.abort();
    }
    return r.fulfill({path: file});
  });
  try {
    assert.ok((await page.goto(origin + route)).ok());
    await page.evaluate(async z => {
      document.body.style.zoom = String(z);
      await document.fonts.ready;
    }, zoom);
    const compact = !['/privacy/', '/terms/'].includes(route);
    const menu = page.locator('#menu-button');
    await checkHeader(page, compact, false, zoom);
    if (compact) {
      await menu.click();
      assert.equal(await menu.getAttribute('aria-expanded'), 'true');
      assert.ok(await page.locator('#menu > a:first-child').evaluate(e => document.activeElement === e), 'Menu takes focus');
      await checkHeader(page, compact, true, zoom);
      await page.keyboard.press('Escape');
      assert.equal(await menu.getAttribute('aria-expanded'), 'false');
      assert.ok(await menu.evaluate(e => document.activeElement === e), 'Escape returns focus');
      assert.ok(await page.locator('#menu').isHidden());
    }
    if (!compact) {
      const follow=page.locator('.follow>summary');
      await follow.click();
      await checkHeader(page,false,true,zoom);
      await follow.click();
    } else {
      const look=page.locator('.look>summary');
      await look.click();
      for(const id of ['#lighting','#motion']){
        const bounds=await page.locator(id).boundingBox();
        assert.ok(bounds && bounds.x>=0 && bounds.x+bounds.width<=page.viewportSize().width+1 && bounds.height>=44,id+' usable');
      }
      await look.click();
    }
    const control = page.getByRole('switch', {name: 'Dark mode', exact: true});
    await control.click();
    assert.equal(await control.getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'midnight');
    await control.press('Space');
    assert.equal(await control.getAttribute('aria-checked'), 'false');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  const failures = [];
  const engines = [chromium, webkit].filter(e => !process.env.BROWSER || process.env.BROWSER === e.name());
  assert.ok(engines.length, 'Expected chromium or webkit');
  for (const engine of engines) {
    const browser = await engine.launch(engine === chromium && process.env.CHROME_PATH ?
      {executablePath: process.env.CHROME_PATH, chromiumSandbox: true} : {});
    try {
      for (const [width, zoom] of [[260, 1], [390, 2]]) {
        const context = await browser.newContext({viewport: {width, height: 844}, reducedMotion: 'reduce', serviceWorkers: 'block'});
        const desc = engine.name() + ' ' + width + 'px at ' + zoom + 'x';
        const start = failures.length;
        try {
          for (const route of pages) {
            try { await checkRoute(context, route, zoom); }
            catch (error) { failures.push(desc + ' ' + route + ' ' + error.message); }
          }
        } finally { await context.close(); }
        if (start === failures.length) console.log('PASS', desc, 'eleven routes, menu, target sizes and theme controls');
      }
    } finally { await browser.close(); }
  }
  if (failures.length) throw Error(failures.join('\n'));
})().catch(error => { console.error(error); process.exitCode = 1; });
