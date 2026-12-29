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
  ['waitlist','https://tally.so/r/9NOGxX','Your LifeNook'],
  ['business-interest','https://tally.so/r/WJP9QR','business']
];
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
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
  for (const [id,url,product] of waitlists) {
    const link=page.locator(id==='waitlist'?'.choice.lifenook .card-join':'.choice.business .card-join');
    assert.ok(await link.isVisible());
    assert.equal(await link.getAttribute('href'),url);
    assert.ok((await link.innerText()).includes(product));
    assert.equal(await link.getAttribute('rel'),'noreferrer');
    await link.focus();
    assert.ok(await link.evaluate(el=>el===document.activeElement));
  }
  assert.deepEqual(blockedFor(page),[], 'No external requests before choosing Tally');
  console.log('PASS',width,'both published Tally destinations, keyboard, placement and privacy controls');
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
  assert.equal(await page.locator('h1').first().textContent(), 'Plan your day. Run your business.');
  assert.ok(await page.getByText('About Brightwell Studio').count());
  assert.ok(await page.getByText('Business management platform').count());
  assert.ok(await page.getByText('Both products are still in development.').count());
  assert.ok(await page.locator('a[href="mailto:hello@brightwell.studio"]').count());
  assert.equal(await page.locator('a[href^="mailto:justin@"]').count(), 0);
  assert.equal((await page.content()).includes(['justin', 'brightwell.studio'].join('@')), false);
  assert.equal(await page.locator('a[href="lifenook-preview/"]').count(), 0);
  assert.equal(await page.locator('nav a[href="development/"]').innerText(), 'Updates');
  assert.equal(await page.locator('nav a[href="#contact"]').innerText(), 'Get in touch');
  assert.equal(await page.locator('footer a[href="blog/"]').innerText(), 'Blog');
  assert.equal(await page.locator('nav a[href="#about"]').innerText(), 'About');
  assert.ok(await page.locator('#about').count());
  assert.equal(await page.locator('#about h2').innerText(), 'Built in Mississippi.');
  assert.equal(await page.locator('#about').getByText('Justin started Brightwell Studio').count(),1);
  const faq=page.locator('#faq details');
  assert.equal(await faq.count(),4);
  assert.deepEqual(await faq.first().locator('a').evaluateAll(ls=>ls.map(a=>a.href)),waitlists.map(w=>w[1]));
  assert.equal(await page.locator('.story>.btn,.join,.tally-notice').count(),0);
  assert.match(await faq.first().textContent(),/early access testing and founder perks/);
  const pricing=faq.nth(1);
  await pricing.locator('summary').click();
  assert.deepEqual(await pricing.locator('.faq-plan strong').allTextContents(),
    ['$9.99/month','$89.99/year','$29.89','$14.99/month','$134.99/year','$44.89','$11.25/month']);
  assert.match(await faq.nth(2).textContent(),/email.*beta testing.*again.*App Store/);
  assert.equal(await faq.last().locator('a[href^="mailto:"]').getAttribute('href'),'mailto:hello@brightwell.studio');
  await pricing.locator('summary').click();
  assert.equal(await page.locator('#waitlists,.tally-link').count(),0);
  assert.equal(await page.locator('#contact form').count(), 0);
  assert.equal(await page.locator('#contact a#partnership').count(),1);
  assert.equal(await page.getByRole('heading', {name:'Let’s talk.',exact:true}).count(), 1);
  assert.ok(await page.locator('#progress').count());
  assert.ok(await page.locator('#business-preview').count());
  assert.ok(await page.locator('#feedback').count());
  assert.equal(await page.locator('img[src*="assets/development/"]:not(.card-screen)').count(),4);
  assert.equal(await page.locator('img[src*="assets/business/"]').count(),2);
  assert.equal(await page.locator('.app-preview').count(),0);
  assert.ok(await page.locator('img[src="assets/lifenook/icon.png"]').count());
  assert.ok((await page.locator('#journal').innerText()).includes('From the blog'));
  assert.ok(await page.locator('a[href="blog/features-implementation-and-the-learning-curve/"]').count());
  assert.ok(await page.locator('footer a[href="privacy/"]').count());
  assert.ok(await page.locator('footer a[href="terms/"]').count());
  assert.ok(await page.locator('header a[href="https://www.facebook.com/Brightwellstudio/"]').count());
  assert.ok(await page.locator('header a[href="https://www.instagram.com/brightwellstudiollc/"]').count());
  assert.ok(await page.locator('header a[href="https://www.tiktok.com/@brightwellstudiollc?lang=en"]').count());
  assert.ok(await page.locator('header a[href="https://x.com/BrightwellDev"]').count());
  assert.equal(await page.locator('form').count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.locator('footer a[href="development/"]').click();
  assert.equal(new URL(page.url()).pathname,'/development/');
  const groups = [
    ['#lifenook-updates', ['sound-nook','study-cards','reading-nook','pantry']],
    ['#business-updates', ['business-inventory','business-production','business-margin','business-report']]
  ];
  for (const [selector, names] of groups) {
    const section = page.locator(selector);
    const shots = section.locator('.update-shot');
    assert.equal(await shots.count(), names.length);
    for (const [index,name] of names.entries()) {
      const shot = shots.nth(index);
      const expected = '../assets/development/2026-12-27-preview/'+name+'.png';
      const link = shot.locator('a');
      const img = shot.locator('img');
      assert.equal(await link.getAttribute('href'), expected);
      assert.equal(await link.getAttribute('target'),'_blank');
      assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
      assert.equal(await img.getAttribute('src'), expected);
      assert.equal(await shot.locator('time').getAttribute('datetime'),name==='reading-nook'?'2026-12-26':'2026-12-27');
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(el=>el.decode());
      assert.ok(await img.evaluate(el => el.alt && el.naturalWidth===Number(el.getAttribute('width')) &&
        el.naturalHeight===Number(el.getAttribute('height')) &&
        Math.abs(el.height-el.width*el.naturalHeight/el.naturalWidth)<2), name+' displayed without distortion');
    }
    const history = section.locator('.update-history');
    assert.ok(!await history.locator('p').isVisible());
    await history.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.ok(await history.locator('p').isVisible());
    await history.locator('summary').click();
  }
  assert.match(await page.locator('#lifenook-updates .update-notice').textContent(),/synthetic test records/);
  assert.match(await page.locator('#business-updates .update-notice').textContent(),/fictional business data/);
  assert.equal(await page.locator('#business-updates .update-actions a').count(),1);
  assert.equal(await page.locator('form').count(),0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(await page.locator('.update-actions a.button').evaluateAll(links=>links.map(a=>a.href)),['https://tally.so/r/9NOGxX','https://tally.so/r/WJP9QR']);

  await page.goto(home + 'blog/');
  assert.equal(await page.locator('nav a[href="./"]').innerText(), 'Blog');
  assert.ok(await page.getByRole('heading', {name:'Blog'}).count());
  assert.ok(await page.locator('.featured-post img[src="../assets/blog/features-implementation-learning-curve-v2.jpg"]').count());
  assert.equal(await page.locator('.post-card').count(), 1);
  assert.equal(await page.locator('.featured-post').count(), 1);
  assert.ok(await page.locator('a[href="features-implementation-and-the-learning-curve/"]').count());
  assert.ok(await page.locator('a[href="building-practical-software-for-small-businesses-and-everyday-life/"]').count());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(home + 'blog/features-implementation-and-the-learning-curve/');
  const newArticle = await page.locator('.article-body').innerText();
  for (const snippet of [
    'When I started Brightwell Studio, the public work began with a simple Your LifeNook landing page and a waitlist.',
    'Your LifeNook features taking shape',
    'Small-business platform features taking shape',
    'How the work is being implemented',
    'What the learning curve has looked like',

    'iOS release timing is subject to testing and App Store review.',
    'Those screens are not a released product and not live business records.',
    'What takes more time than it should?',
    'To learn more about Brightwell Studio and its work, visit brightwell.studio.'
  ]) assert.ok(newArticle.includes(snippet), snippet);
  assert.equal(await page.locator('.byline span').first().innerText(),'Justin');
  assert.ok(await page.getByText('December 26, 2026').count());
  assert.equal(await page.locator('.back-link').innerText(), '← Blog');
  assert.equal(await page.locator('.article-kicker').innerText(), 'BLOG');
  assert.ok(await page.locator('.article-hero-image img[src="../../assets/blog/features-implementation-learning-curve-v2.jpg"]').count());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(home + 'blog/building-practical-software-for-small-businesses-and-everyday-life/');
  const article = await page.locator('.article-body').innerText();
  for (const snippet of [
    'Running a small business often means keeping track of a remarkable number of details.',

    'My primary focus is a small-business management platform designed for independent sellers, retailers and service businesses.',
    'Why Small-Business Management Can Feel Fragmented',
    'Organizing operational information: Making it easier to keep important business details in a more coherent place.',
    'These are areas of product exploration, not a finalized feature list.',
    'Introducing Your LifeNook: A Personal Productivity Application in Development',
    'Using AI-Assisted Development Responsibly',
    'What part of managing your business takes more time than it should?',

    'To learn more about Brightwell Studio and its work, visit brightwell.studio.'
  ]) assert.ok(article.includes(snippet), snippet);

  assert.equal(await page.locator('.byline span').first().innerText(),'Justin');
  assert.ok(await page.getByText('Brightwell Studio, LLC').count());
  assert.ok(await page.getByText('December 25, 2026').count());
  assert.equal(await page.locator('.back-link').innerText(), '← Blog');
  assert.equal(await page.locator('.article-kicker').innerText(), 'BLOG');
  assert.ok(await page.locator('.article-hero-image img[src="../../assets/blog/building-practical-software.jpg"]').count());
  assert.ok(await page.locator('a[href="../"]').count());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(home + 'privacy/');
  assert.ok(await page.getByRole('heading', {name:'Privacy Policy'}).count());
  assert.ok(await page.getByText('Effective December 2026').count());
  assert.ok(await page.getByText('We do not sell your waitlist answers or contact details.').count());
  assert.match(await page.locator('#tiktok').innerText(), /Optional TikTok ad measurement.*We don’t load the pixel on signup, privacy or terms pages/);
  assert.ok(await page.getByRole('button', {name:'Ad choices'}).isVisible());
  const privacy = await page.locator('main').innerText();
  assert.match(privacy, /Your LifeNook\. Your name is optional\. Choose iOS or Android so we know which platform you want to test\./);
  assert.match(privacy, /Business Management Platform\. Your name and business name are required/);
  assert.match(privacy, /Your business type and general location are optional\./);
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
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('PASS', width, 'homepage, about, blog, legal pages, signup fallback, overflow, console');
  await page.close();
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
  }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
