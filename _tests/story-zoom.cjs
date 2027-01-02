// Offline product and pricing checks. CSS zoom exercises reflow, not native OS text scaling.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require('playwright-core');
const root = path.resolve(__dirname, '..');
const evidence = process.argv[2];
const origin = 'https://brightwell.studio';

// A clipped button inside an overflow-hidden hero may not increase the page scroll width.
async function layout(page, stage) {
  const result = await page.evaluate(() => {
    const offenders = [];
    const controls = document.querySelectorAll('main :is(a, button, summary), footer :is(a, button), #viewer[open] button');
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility !== 'visible') continue;
      const label = el.id || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 40);
      let left = 0, right = innerWidth;
      for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement) {
        if (!['hidden', 'clip'].includes(getComputedStyle(ancestor).overflowX)) continue;
        const bounds = ancestor.getBoundingClientRect();
        left = Math.max(left, bounds.left);
        right = Math.min(right, bounds.right);
      }
      // Check the real image, since its decorative frame extends beyond the link.
      const img = el.querySelector('img')?.getBoundingClientRect();
      const overflows = img ? img.left < left - 1 || img.right > right + 1 :
        el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
      if (r.left < left - 1 || r.right > right + 1 || overflows) offenders.push({
        label, left: Math.round(r.left), right: Math.round(r.right), overflows
      });
    }
    const viewer = document.querySelector('#viewer[open]');
    if (viewer) {
      const bounds = viewer.getBoundingClientRect();
      const image = viewer.querySelector('.scroll-image').getBoundingClientRect();
      if (image.bottom > bounds.bottom + 1 || image.height < 1) offenders.push({label: 'Screenshot scroller', bottom: image.bottom, limit: bounds.bottom});
    }
    return {width: innerWidth, scroll: document.documentElement.scrollWidth, offenders};
  });
  assert.ok(result.scroll <= result.width && !result.offenders.length, stage + ' reflow ' + JSON.stringify(result));
  return result;
}

async function checkProduct(page, product, screen, form, zoom) {
  const button = page.locator('[data-product-choice=' + product + ']');
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  const join = page.locator('.card-join:visible');
  assert.ok(await page.locator('[data-copy]:visible').evaluate(el => {
    const css = getComputedStyle(el);
    return css.paddingTop === '0px' && css.paddingBottom === '0px' && css.backgroundImage === 'none';
  }), product + ' hero should not inherit a lower section’s padding or background');
  assert.equal(await join.getAttribute('href'), '/signup/?form=' + form);
  await page.evaluate(() => window.scrollTo(0, 0));
  const primary=page.locator('#'+form+'-interest');
  assert.equal(await primary.getAttribute('href'),'/signup/?form='+form);
  assert.ok((await join.boundingBox()).height>=44);
  const bounds = await primary.boundingBox();
  assert.ok(bounds.height >= 44, product + ' waitlist target height');
  if (zoom === 1) {
    const viewport = page.viewportSize();
    const jump=page.locator('.jump a[href="#order"]');
    if(product==='shop' && await jump.isVisible()){
      const j=await jump.boundingBox();
      assert.ok(j.y>=0 && j.y+j.height<=viewport.height && j.height>=44,'Business shortcut is visible and tappable');
      await jump.click();
      await page.waitForFunction(()=>document.getElementById('business-interest').getBoundingClientRect().bottom<=innerHeight,null,{timeout:4000});
      const b=await primary.boundingBox();
      assert.ok(b.y>=0 && b.y+b.height<=viewport.height,'Business waitlist reachable from first screen');
    }else assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height, product + ' waitlist in first screen');
  }
  const shot = page.locator('.shot:visible');
  assert.equal(await shot.getAttribute('data-shot'), screen);
  // WebKit may keep a lazy screenshot unloaded until it enters the magnified viewport.
  await shot.scrollIntoViewIfNeeded();
  await page.waitForFunction(name => {
    const image = document.querySelector('[data-shot="' + name + '"] img');
    return image.complete && image.naturalWidth > 0;
  }, screen);
}

async function viewerSource(page) {
  await page.waitForFunction(() => {
    const image = document.querySelector('#viewer[open] img');
    return image?.complete && image.naturalWidth > 0;
  });
  return page.locator('#viewer img').evaluate(img => img.src);
}

async function checkGuide(page, name) {
  const panel = page.locator('#' + name + '-pricing');
  await panel.locator('summary').click();
  assert.ok(await panel.locator('table').isVisible(), name + ' price table');
  assert.equal(await panel.locator('tbody tr').count(), 3);
  await panel.locator('.sheet-link').click();
  const viewer = page.locator('#viewer');
  assert.ok(await viewer.isVisible(), name + ' plan viewer');
  const source = await viewerSource(page);
  assert.ok(source.endsWith('/' + name + '-plans.webp'), name + ' plan image');
  await layout(page, name + ' guide');
  await page.keyboard.press('Escape');
  assert.ok(await viewer.isHidden(), name + ' guide must close');
}

async function check(browser, width, zoom, theme) {
  const page = await browser.newPage({viewport: {width, height: 844}, reducedMotion: 'reduce', serviceWorkers: 'block'});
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
    assert.ok((await page.goto(origin + '/')).ok());
    await page.evaluate(async z => {
      document.body.style.zoom = String(z);
      await document.fonts.ready;
    }, zoom);
    if (theme === 'midnight') await page.getByRole('switch', {name: 'Dark mode', exact: true}).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    const initial = await layout(page, 'Initial');
    await page.locator('#tour > summary').click();
    await checkProduct(page, 'life', 'home', 'lifenook', zoom);
    await page.locator('[data-view=planner]').click();
    await checkProduct(page, 'life', 'planner', 'lifenook', zoom);
    await page.locator('#enlarge').press('Enter');
    assert.equal(await viewerSource(page),
      origin + '/assets/forest-mist/planner.webp');
    await page.keyboard.press('Escape');
    await page.locator('[data-product-choice=shop]').click();
    await checkProduct(page, 'shop', 'inventory', 'business', zoom);
    await layout(page, 'Business');
    await page.locator('#more').click();
    assert.equal(await page.locator('#number').evaluate(e=>e.value), '11');
    assert.equal(await page.locator('#result strong').innerText(), '11 candles · $55 in materials');
    assert.equal(await page.locator('#result span').innerText(), '1 more jar needed.');
    await page.locator('#more').click();
    assert.equal(await page.locator('#result strong').innerText(),'12 candles · $60 in materials');
    await page.locator('#more').click();
    assert.equal(await page.locator('#result strong').innerText(),'12 candles · $60 in materials');
    await page.locator('#less').click();
    assert.equal(await page.locator('#number').evaluate(e=>e.value),'12');
    const task=page.locator('#day input[type=checkbox]').first();
    const before=await page.locator('#done').evaluate(e=>e.value);
    await task.evaluate(e=>e.click());
    assert.notEqual(await page.locator('#done').evaluate(e=>e.value),before);
    await task.evaluate(e=>e.click());
    assert.equal(await page.locator('#done').evaluate(e=>e.value),before);
    await page.locator('[data-example=higher-costs]').click();
    assert.equal(await page.locator('[data-price-cost]').innerText(), '$8.30');
    assert.equal(await page.locator('[data-price-total]').innerText(), '$11.86');
    assert.ok(await page.locator('[data-record=higher-costs] img').isVisible());
    for (const product of ['lifenook', 'business']) await checkGuide(page, product);
    const expanded = await layout(page, 'Expanded');
    assert.deepEqual(errors, []);
    const engine = browser.browserType().name();
    if (evidence && width === 390 && zoom === 2 && theme === 'light') {
      await page.screenshot({path: path.join(evidence, 'story-expanded-' + engine + '.png')});
    }
    return {engine, width, zoom, theme, initial, expanded};
  } finally { await page.close(); }
}

(async () => {
  const rows = [], failures = [];
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium && process.env.CHROME_PATH ?
      {executablePath: process.env.CHROME_PATH, chromiumSandbox: true} : {});
    try {
      for (const [width, zoom] of [[320, 1], [390, 1], [390, 2], [1440, 1]]) {
        for (const theme of ['light', 'midnight']) {
          const desc = engine.name() + ' ' + width + 'px at ' + zoom + 'x ' + theme;
          try {
            rows.push(await check(browser, width, zoom, theme));
            console.log('PASS', desc, 'product navigation, planner, quantities, pricing and reflow');
          } catch (error) { failures.push(desc + ' ' + error.message); }
        }
      }
    } finally { await browser.close(); }
  }
  if (failures.length) throw Error(failures.join('\n'));
  if (evidence) fs.writeFileSync(path.join(evidence, 'story-reflow-results.json'), JSON.stringify(rows, null, 2));
  console.log('PASS', rows.length, 'product story checks');
})().catch(error => { console.error(error); process.exitCode = 1; });
