const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const {head:code,legalHead} = require('../_scripts/campaign-source.cjs');
const hash = script => createHash('sha256').update(script).digest('base64');
const policy = "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'sha256-" + hash(code) + "' https://analytics.tiktok.com/i18n/pixel/ https://connect.facebook.net/en_US/ https://connect.facebook.net/signals/; object-src 'none'; frame-src 'none'; form-action 'none'; img-src 'self' https://analytics.tiktok.com https://www.facebook.com/tr/; connect-src https://www.facebook.com/tr/ https://connect.facebook.net https://analytics.tiktok.com; worker-src 'none'; font-src 'self'; base-uri 'none'";
const legalPolicy = "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'sha256-" + hash(legalHead) + "'; object-src 'none'; frame-src 'none'; form-action 'none'; img-src 'self'; font-src 'self'; base-uri 'none'";

function checkSource(html, route) {
  const legal = ['privacy/','terms/'].includes(route);
  if (legal) assert.match(html, /<html lang="en" data-theme="light">/, route+' requires a readable script-free theme');
  const expected = legal ? legalPolicy : policy;
  const script = legal ? legalHead : code;
  assert.equal(html.match(/<script\b/gi)?.length, 1, route+' only the authorized site script');
  assert.ok(html.includes('<script id="theme">' + script + '</script>'), route+' exact script');
  assert.ok(html.includes('<meta http-equiv="Content-Security-Policy" content="' + expected + '">'), route+' exact policy');
  const start = html.indexOf('<script id="theme">');
  assert.ok(html.indexOf(expected) < start && start < html.indexOf('<link rel="stylesheet"'), route+' restore before painting');
}

const control = page => page.getByRole('switch', {name:'Dark mode', exact:true});
async function checkMode(page, dark) {
  const state = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    tint: document.querySelector('meta[name="theme-color"]').content,
    scheme: getComputedStyle(document.documentElement).colorScheme,
    checked: document.querySelector('.palette').getAttribute('aria-checked'),
    paper: getComputedStyle(document.body).backgroundColor,
    footer: getComputedStyle(document.querySelector('footer')).backgroundColor
  }));
  const studio=await page.locator('.nav-shell').count();
  assert.equal(studio,1,'Shared navigation');
  assert.equal(await page.locator('.look,#lighting,#light-panel,[data-preset]').count(),0,'Prism only');
  const color=dark?'rgb(9, 21, 42)':'rgb(223, 229, 236)';
  assert.deepEqual(state, {
    theme: dark ? 'midnight' : 'light', tint: dark ? '#0F172A' : '#DFE5EC',
    scheme: dark ? 'dark' : 'light', checked: String(dark),
    paper: studio ? color : dark ? 'rgb(15, 23, 42)' : 'rgb(247, 249, 250)',
    footer: studio ? color : dark ? 'rgb(10, 17, 32)' : 'rgb(235, 243, 246)'
  }, page.url()+' theme');
}

async function checkControl(page) {
  const button = control(page);
  assert.equal(await button.count(), 1);
  const geometry=await button.evaluate(el => {
    const box = el.getBoundingClientRect();
    const nav = el.closest('.nav,.nav-inner').getBoundingClientRect();
    const follow=el.closest('.site-header')?.querySelector('details.follow>summary')?.getBoundingClientRect();
    const rightAligned=Math.abs(box.right-nav.right)<1 ||
      (follow && follow.left>=box.right && Math.abs(follow.right-nav.right)<1 && Math.abs(follow.top-box.top)<12);
    const instant = !matchMedia('(prefers-reduced-motion: reduce)').matches ||
      getComputedStyle(document.body).transitionProperty === 'none';
    const ok=instant && box.height >= 44 && box.width >= 44 && (el.closest('.nav-inner') ? box.right<=nav.right && box.left>=nav.left : rightAligned) &&
      box.top < 50 && [...document.querySelectorAll('header a,header summary')].every(link => {
        const r = link.getBoundingClientRect();
        return r.right <= box.left || r.left >= box.right || r.top >= box.bottom || r.bottom <= box.top;
      });
    return {ok,instant,box:box.toJSON(),nav:nav.toJSON(),follow:follow?.toJSON(),rightAligned};
  });
  assert.ok(geometry.ok,page.url()+' top-right switch, no overlap or reduced-motion delay: '+JSON.stringify(geometry));
  await checkMode(page, false);
  if (page.viewportSize().width <= 720) await button.tap();
  else await button.click();
  await checkMode(page, true);
  // A touch click can arrive before the browser releases its pressed state.
  // Separate the gestures without retrying Space or synthesizing a click.
  await page.waitForFunction(() => !document.querySelector('.palette').matches(':active'), null, {timeout:1500});
  // Verify a new keyboard interaction in its own focused state after the
  // touch/mouse activation. Use page.keyboard rather than combining focus
  // and key dispatch inside locator.press (suspected timing issue on Linux mobile CI).
  await button.focus();
  await page.waitForFunction(() => document.activeElement === document.querySelector('.palette'), null, {timeout:1500});
  await page.evaluate(() => {
    const switchButton = document.querySelector('.palette');
    window.__themeAuditEvents = [];
    window.__themeAuditController = new AbortController();
    for (const type of ['keydown','keyup','click','blur']) {
      switchButton.addEventListener(type, event => {
        window.__themeAuditEvents.push({type,key:event.key,detail:event.detail,
          focused:document.activeElement===switchButton,theme:document.documentElement.dataset.theme});
      }, {signal:window.__themeAuditController.signal});
    }
  });
  await page.keyboard.press('Space');
  // Do not retry the activation or extend the deadline. The event trace
  // identifies whether the key, focus, native click or application failed.
  await page.waitForFunction(() => document.documentElement.dataset.theme==='light',null,{timeout:1500}).catch(async error => {
    const state=await page.evaluate(() => ({
      events:window.__themeAuditEvents,focus:document.activeElement?.id,
      theme:document.documentElement.dataset.theme,visibility:document.visibilityState,
      hasFocus:document.hasFocus()
    }));
    throw Error(page.url()+' '+page.viewportSize().width+' Space failed: '+JSON.stringify(state)+' '+error.message);
  });
  await checkMode(page, false);
  const events=await page.evaluate(() => {
    window.__themeAuditController.abort();
    return window.__themeAuditEvents;
  });
  assert.deepEqual(events.filter(e=>e.type==='keydown'||e.type==='keyup').map(e=>[e.type,e.key,e.focused]), [['keydown',' ',true],['keyup',' ',true]], 'Actual keyboard activation');
  assert.equal(events.filter(e=>e.type==='click'&&e.detail===0).length,1,'Exactly one native keyboard click');
  await checkMode(page, false);
}

async function checkVisits(browser, origin, configure, local) {
  // Asking for a dark OS theme must still yield Light on the first visit.
  const context = await browser.newContext({colorScheme:'dark'});
  const errors = [];
  context.on('weberror', event => errors.push(event.error().message));
  async function open(route='') {
    const page = await context.newPage();
    await configure(page);
    await page.goto(origin + route);
    return page;
  }
  try {
    const page = await open();
    await checkMode(page, false);
    assert.equal(await page.evaluate(() => localStorage.getItem('brightwell.theme')), null);
    await page.locator('#faq details summary').first().click();
    await control(page).press('Enter');
    assert.ok(await page.locator('#faq details').first().evaluate(e => e.open));
    assert.equal(await page.evaluate(() => localStorage.getItem('brightwell.theme')), 'midnight');
    await page.reload();
    await checkMode(page, true);
    await page.locator('nav a', {hasText:'Updates'}).click();
    await page.waitForURL(origin+'development/');
    await checkMode(page, true);
    await page.close();
    const next = await open('blog/');
    await checkMode(next, true);
    const tab = await open();
    await control(next).click();
    await tab.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, {timeout:5000});
    await checkMode(tab, false);
    await next.reload();
    await checkMode(next, false);
    assert.equal(await next.evaluate(() => localStorage.getItem('brightwell.theme')), 'light');
    if (local) {
      await next.evaluate(() => localStorage.setItem('brightwell.theme','unexpected'));
      await next.reload();
      await checkMode(next, false);
      await next.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('Storage disabled','SecurityError'); }});
      });
      await next.reload();
      await checkMode(next, false);
      await control(next).click();
      await checkMode(next, true);
      await next.reload();
      await checkMode(next, false);
      const plain = await browser.newPage({javaScriptEnabled:false});
      try {
        await configure(plain);
        await plain.goto(origin);
        assert.ok(await plain.locator('.palette').isHidden());
        assert.equal(await plain.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),'rgb(223, 229, 236)');
        assert.equal(await plain.locator('#products .quick-link:visible').count(),2);
        await plain.locator('#tour>summary').click();
        assert.equal(await plain.locator('.card-join:visible').count(),2);
        for (const route of ['privacy/', 'terms/']) {
          await plain.goto(origin+route);
          const colors=await plain.evaluate(()=>[document.body,document.querySelector('h1'),document.querySelector('main p')].map((e,i)=>getComputedStyle(e)[i?'color':'backgroundColor']));
          assert.equal(colors[0], 'rgb(223, 229, 236)', route+' without JavaScript');
          assert.equal(colors[1], 'rgb(16, 35, 70)');
          assert.equal(colors[2], 'rgb(23, 71, 188)');
        }
      } finally { await plain.close(); }
    }
    assert.deepEqual(errors, []);
    console.log('PASS:',browser.browserType().name(),'Light default, saved choices, navigation, return visits and tab sync'+(local?', invalid or blocked storage and disabled JavaScript':''));
  } finally { await context.close(); }
}
module.exports = {checkSource, checkControl, checkVisits, code, policy};
