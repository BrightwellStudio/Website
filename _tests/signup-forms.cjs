// Run with Node and playwright-core with Chromium installed.
// Pass a saved HTML response as the first argument to check a deployed copy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const theme = require('./theme.cjs');
const { chromium } = require('playwright-core');
const root = path.join(__dirname, '..');
const source = process.argv[2] || path.join(root, 'index.html');
const home = 'https://brightwell.studio/';
const waitlists = [
  ['waitlist','/signup/?form=lifenook','LifeNook'],
  ['business-interest','/signup/?form=business','business']
];
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.md': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function localFile(url) {
  const parsed = new URL(url);
  if (parsed.origin !== 'https://brightwell.studio') return null;
  let rel = decodeURIComponent(parsed.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  if (rel === '/index.html' || rel === '/') return source;
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root)) return null;
  return file;
}

async function serveLocal(page) {
  await page.route('**/*', route => {
    const request = route.request();
    const url = request.url().split('#')[0];
    if (request.method() === 'GET') {
      const file = localFile(url);
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
        const type = mime[path.extname(file)] || 'application/octet-stream';
        return route.fulfill({path: file, contentType: type});
      }
    }
    blockedFor(page).push([request.method(), url]);
    return route.abort();
  });
}

const blockedRequests = new WeakMap();
function blockedFor(page) {
  if (!blockedRequests.has(page)) blockedRequests.set(page, []);
  return blockedRequests.get(page);
}

async function check(browser, width) {
  const page = await browser.newPage({viewport:{width, height:844}, reducedMotion:'reduce'});
  page.setDefaultTimeout(4000);
  await serveLocal(page);
  await page.goto(home);
  assert.equal(await page.locator('form,iframe,script[src]').count(),0);
  assert.deepEqual(await page.locator('script').allTextContents(),[theme.code]);
  assert.equal(await page.locator('.card-join').count(),2);
  const csp=await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  assert.equal(csp,theme.policy);
  await page.locator('#tour > summary').click();
  for (const [id,url,product] of waitlists) {
    await page.locator('[data-product-choice='+ (id==='waitlist'?'life':'shop') +']').click();
    const link=page.locator(id==='waitlist'?'.choice.lifenook .card-join':'.choice.business .card-join');
    assert.ok(await link.isVisible());
    assert.equal(await link.getAttribute('href'),url);
    assert.ok((await link.innerText()).includes(product));
    assert.equal(await link.getAttribute('rel'),'noreferrer');
    await link.focus();
    assert.ok(await link.evaluate(el=>el===document.activeElement));
  }
  assert.deepEqual(blockedFor(page),[], 'No external requests before choosing Tally');
  console.log('PASS',width,'both Brightwell signup destinations, keyboard, placement and privacy controls');
  await page.close();
}

async function checkSite(browser, width) {
  const page = await browser.newPage({viewport:{width, height:900}, reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await serveLocal(page);

  await page.goto(home);
  const urls=waitlists.map(w=>new URL(w[1],home).href);
  assert.equal(await page.locator('#products h1').textContent(),'Plan your day. Run your business.');
  assert.equal(await page.locator('#tour #promise').textContent(),'Inside the products');
  assert.match(await page.locator('#about').innerText(),/I’m Justin/);
  assert.equal(await page.locator('#contact a.primary').getAttribute('href'),'mailto:hello@brightwell.studio');
  assert.equal(await page.locator('#copy-email').innerText(),'hello@brightwell.studio');
  assert.equal(await page.locator('#faq details').count(),5);
  assert.deepEqual(await page.locator('#faq details:first-of-type a').evaluateAll(ls=>ls.map(a=>a.href)),urls);
  assert.match(await page.locator('#faq').textContent(),/beta testing/);
  assert.equal(await page.locator('#faq .plan-info tbody tr').count(),6);
  assert.deepEqual(await page.locator('.business-prices dd').allTextContents(),['$119.94','$179.94','$359.94']);
  assert.match(await page.locator('.life-prices').textContent(),/40% off Premium/);
  assert.equal(await page.locator('#faq details:last-of-type a[href^="mailto:"]').getAttribute('href'),'mailto:hello@brightwell.studio');
  const socials=['https://www.facebook.com/Brightwellstudio/','https://www.instagram.com/brightwellstudiollc/','https://www.tiktok.com/@brightwellstudiollc?lang=en','https://www.linkedin.com/company/brightwell-studio-llc/','https://x.com/BrightwellDev'];
  for(const dest of socials)for(const section of ['header .follow','#menu .mobile-social','footer .social-end'])assert.equal(await page.locator(section+' a[href="'+dest+'"]').count(),1);
  assert.equal(await page.locator('a[href^="mailto:hello@brightwell.studio?subject="]').count(),1);
  assert.equal(await page.locator('a[href="https://lifenook.userjot.com"]').count(),1);
  for(const key of ['','development/','development/lifenook/','development/business/','blog/','blog/building-practical-software-for-small-businesses-and-everyday-life/','blog/features-implementation-and-the-learning-curve/','blog/market-day-costs/','blog/candle-pricing/','blog/when-stock-sells-out/','blog/goals-for-2027/','blog/wrapping-up-2026/']){
    await page.goto(home+key);
    assert.equal(await page.locator('a[href^="https://tally.so/r/"]').count(),0);
    const links=page.locator('a[href^="/signup/?form="]');
    const actual=await links.evaluateAll(ls=>ls.map(a=>a.href));
    const expected={
      '':[...urls,...urls,urls[1],...urls],
      'development/':[urls[1],urls[0]],
      'development/lifenook/':[urls[0]],
      'development/business/':[urls[1]],
      'blog/market-day-costs/':[urls[1]],
      'blog/candle-pricing/':[urls[1]],
      'blog/when-stock-sells-out/':[urls[1]]
    };
    assert.deepEqual(actual,expected[key]||[],key+' embedded waitlist links');
    assert(await links.evaluateAll(ls=>ls.every(a=>a.relList.contains('noreferrer'))));
    assert.equal(await page.locator('form,iframe,script[src],#waitlist,#preferences').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('a[href^="mailto:justin@"]').count(),0);
    assert.equal(await page.locator('footer a[href="/privacy/"],footer a[href="/terms/"]').count(),2);
    if(key==='blog/')assert.equal(await page.locator('main .field-notes a').count(),7);
    if(['blog/market-day-costs/','blog/candle-pricing/','blog/when-stock-sells-out/'].includes(key)){
      assert.equal(await page.locator('article a[href="/signup/?form=business"]').count(),1);
      assert.equal(await page.locator('article table').count(),key.includes('stock')?0:1);
    } else if(['blog/goals-for-2027/','blog/wrapping-up-2026/'].includes(key)){
      const other=key.includes('goals')?'blog/wrapping-up-2026/':'blog/goals-for-2027/';
      assert.equal(await page.locator('article.article-body h2:visible').count(),4);
      assert.deepEqual(await page.locator('.read-next a').evaluateAll(ls=>ls.map(a=>a.href)),[home+'blog/',home+other]);
      await page.locator('.read-next a').last().click();
      assert.equal(page.url(),home+other);
    } else if(key.startsWith('blog/')&&key!=='blog/') {
      await page.locator('.contents summary').click();
      await page.locator('.contents a').first().click();
      assert.equal(await page.locator('main :target').count(),1);
    }
  }
  assert.deepEqual(blockedFor(page),[]);
  await page.goto(home + 'privacy/');
  assert.ok(await page.getByRole('heading', {name:'Privacy Policy'}).count());
  assert.ok(await page.getByText('Effective January 1, 2027').count());
  assert.ok(await page.getByText('We do not sell your waitlist answers or contact details.').count());
  assert.match(await page.locator('#tiktok').innerText(), /Optional TikTok ad measurement.*We don’t load the pixel on signup, privacy or terms pages/);
  assert.ok(await page.getByRole('button', {name:'Ad choices'}).isVisible());
  const privacy = await page.locator('main').innerText();
  assert.match(privacy,/light or dark mode and whether you paused motion/);
  assert.doesNotMatch(privacy,/lighting choice|Northern Lights|Blue Hour/i);
  assert.match(privacy, /Both waitlists require your first name and email address[.] A personal email is fine for either product[.]/);
  assert.match(privacy, /optional checkbox for early testing/);
  assert.match(privacy, /The business waitlist also requires a short introduction [(]up to 160 characters[)] about what you sell or what type of business you run/);
  assert.match(privacy, /Earlier waitlist responses may still include/);
  assert.match(privacy, /Joining a waitlist asks Brightwell Studio to email you about that product/);
  assert.match(privacy, /YouTube waitlist links[.]/);
  assert.doesNotMatch(privacy, /Your name and business name are required|Choose iOS or Android/);
  assert.ok(await page.locator('a[href="mailto:hello@brightwell.studio"]').count());
  assert.equal((await page.content()).includes(['justin', 'brightwell.studio'].join('@')), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(home + 'terms/');
  assert.ok(await page.getByRole('heading', {name:'Terms of Use'}).count());
  assert.ok(await page.getByText('Effective December 2026').count());
  assert.ok(await page.locator('a[href="mailto:hello@brightwell.studio"]').count());
  assert.equal((await page.content()).includes(['justin', 'brightwell.studio'].join('@')), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(home + 'signup/');
  assert.ok(await page.getByRole('heading', {name:'Join a waitlist'}).isVisible());
  assert.equal(await page.locator('#signup:visible,#signup-frame:visible,#direct:visible').count(),0);
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('PASS', width, 'homepage, about, blog, legal pages, signup fallback, overflow, console');
  await page.close();
}

async function checkScriptFallback(browser) {
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:600}});
  await serveLocal(page);
  await page.goto(home+'signup/?form=business');
  assert.ok(await page.locator('#appearance').isHidden());
  assert.equal(await page.locator('#signup:visible,#signup-frame:visible,#direct:visible').count(),0);
  const links=page.locator('#alternatives a');
  assert.deepEqual(await links.evaluateAll(ls=>ls.map(a=>a.href)),[
    'https://tally.so/r/9NOGxX','https://tally.so/r/WJP9QR'
  ]);
  assert.ok(await links.first().isVisible() && await links.last().isVisible());
  assert.deepEqual(blockedFor(page),[]);
  await page.close();
  console.log('PASS no scripts, two direct fallback links with no automatic Tally requests');
}

function assertNoJustinEmail(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      assertNoJustinEmail(full);
      continue;
    }
    if (!/\.(html|css|cjs|js|md|txt|svg|json)$/i.test(entry.name)) continue;
    const text = fs.readFileSync(full, 'utf8');
    assert.equal(text.includes(['justin', 'brightwell.studio'].join('@')), false, full);
  }
}

(async () => {
  assert.equal(fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim(), 'brightwell.studio');
  assert.ok(!fs.existsSync(path.join(root, 'lifenook-preview', 'index.html')));
  assertNoJustinEmail(root);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined, chromiumSandbox: true
  });
  try {
    await Promise.all([390, 1440].map(width => check(browser,width)));
    await Promise.all([375, 1440].map(width => checkSite(browser,width)));
    await checkScriptFallback(browser);
  }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
