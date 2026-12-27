// Run with Node and playwright-core with Chromium installed.
// Pass a saved HTML response as the first argument to check a deployed copy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const root = path.join(__dirname, '..');
const source = process.argv[2] || path.join(root, 'index.html');
const home = 'https://brightwell.studio/';
const forms = [
  ['interest', '5HnhtAlyw', {name:'Test Person', business:'Test Store', email:'demo@example.com', location:'Example, MS'}],
  ['waitlist', '0HOfEXgFt', {email:'demo@example.com', name:'Test Person'}]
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
    if (url.startsWith('https://submit-form.com/') && request.method() === 'POST') {
      const data = Object.fromEntries(new URLSearchParams(request.postData()));
      postsFor(page).push([url, data]);
      return route.fulfill({status:200, contentType:'text/html', body:'<p>Mock Formspark response</p>'});
    }
    return route.abort();
  });
}

const postBags = new WeakMap();
function postsFor(page) {
  if (!postBags.has(page)) postBags.set(page, []);
  return postBags.get(page);
}

async function check(browser, width) {
  const page = await browser.newPage({viewport:{width, height:844}, reducedMotion:'reduce'});
  page.setDefaultTimeout(4000);
  const posts = postsFor(page);
  let outcome;
  await serveLocal(page);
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

async function checkSite(browser, width) {
  const page = await browser.newPage({viewport:{width, height:900}, reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await serveLocal(page);

  await page.goto(home);
  assert.equal(await page.locator('h1').first().innerText(), 'Thoughtful Technology, Built Around People');
  assert.ok(await page.getByText('Technology With Purpose').count());
  assert.ok(await page.getByText('Small Business Management Platform').count());
  assert.ok(await page.getByText('This product is in development. Final features, pricing and public availability have not been announced.').count());
  assert.ok(await page.locator('a[href="mailto:hello@brightwell.studio"]').count());
  assert.equal(await page.locator('a[href^="mailto:justin@"]').count(), 0);
  assert.equal((await page.content()).includes(['justin', 'brightwell.studio'].join('@')), false);
  assert.equal(await page.locator('a[href="lifenook-preview/"]').count(), 0);
  assert.equal(await page.locator('nav a[href="development/"]').innerText(), 'Development Updates');
  assert.equal(await page.locator('nav a[href="#contact"]').innerText(), 'Get in touch');
  assert.equal(await page.locator('nav a[href="blog/"]').innerText(), 'Blog');
  assert.equal(await page.locator('nav a[href="#about"]').innerText(), 'About');
  assert.ok(await page.locator('#about').count());
  assert.ok(await page.getByText('Justin DeGraw is the founder of Brightwell Studio, LLC, based in Southaven, Mississippi.').count());
  assert.equal(await page.locator('#lifenook #waitlist form').count(), 1);
  assert.equal(await page.locator('#business #business-interest form').count(), 1);
  assert.equal(await page.locator('#contact form').count(), 0);
  assert.equal(await page.locator('#business').getByRole('heading',{name:'Collaborators & Partnerships'}).count(),1);
  assert.equal(await page.getByRole('heading', {name:'Get in touch',exact:true}).count(), 1);
  assert.ok(await page.locator('#progress').count());
  assert.ok(await page.locator('#business-preview').count());
  assert.ok(await page.locator('#feedback').count());
  assert.equal(await page.locator('img[src*="assets/development/"]').count(),0);
  assert.equal(await page.locator('img[src*="assets/business/"]').count(),0);
  assert.equal(await page.locator('.app-preview').count(),0);
  assert.ok(await page.locator('img[src="assets/lifenook/icon.png"]').count());
  assert.equal(await page.locator('#journal h2').innerText(), 'Blog');
  assert.ok(await page.locator('a[href="blog/features-implementation-and-the-learning-curve/"]').count());
  assert.ok(await page.locator('footer a[href="privacy/"]').count());
  assert.ok(await page.locator('footer a[href="terms/"]').count());
  assert.ok(await page.locator('footer a[href="https://www.facebook.com/Brightwellstudio/"]').count());
  assert.ok(await page.locator('footer a[href="https://www.instagram.com/brightwellstudiollc/"]').count());
  assert.ok(await page.locator('footer a[href="https://www.tiktok.com/@brightwellstudiollc?lang=en"]').count());
  assert.ok(await page.locator('footer a[href="https://x.com/BrightwellDev"]').count());
  assert.equal(await page.locator('form').count(), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.locator('nav a[href="development/"]').click();
  assert.equal(new URL(page.url()).pathname,'/development/');
  assert.equal(await page.locator('#lifenook-updates .update-shot img').count(),4);
  assert.equal(await page.locator('#business-updates .business-gallery img').count(),3);
  await page.locator('#lifenook-updates .update-shot img').last().scrollIntoViewIfNeeded();
  await page.locator('#business-updates .business-gallery img').last().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.images].every(img=>img.complete && img.naturalWidth>0));
  assert.ok(await page.getByText('synthetic test records', {exact:false}).count());
  assert.ok(await page.getByText("They are not screenshots of today's latest candidate.", {exact:false}).count());
  assert.equal(await page.locator('form').count(),0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#lifenook-updates a.button').click();
  assert.equal(new URL(page.url()).hash,'#waitlist');
  assert.equal(await page.locator('#waitlist form').count(),1);
  await page.goto(home+'development/');
  await page.locator('#business-updates a.button').click();
  assert.equal(new URL(page.url()).hash,'#business-interest');
  assert.equal(await page.locator('#business-interest form').count(),1);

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
  assert.ok(await page.getByText('Justin DeGraw').count());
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
  assert.ok(await page.getByText('Justin DeGraw').count());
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
  assert.ok(await page.getByText('We do not sell personal information.').count());
  assert.ok(await page.locator('a[href="mailto:hello@brightwell.studio"]').count());
  assert.equal((await page.content()).includes(['justin', 'brightwell.studio'].join('@')), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(home + 'terms/');
  assert.ok(await page.getByRole('heading', {name:'Terms of Use'}).count());
  assert.ok(await page.getByText('Effective December 2026').count());
  assert.ok(await page.locator('a[href="mailto:hello@brightwell.studio"]').count());
  assert.equal((await page.content()).includes(['justin', 'brightwell.studio'].join('@')), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  const preview = await page.goto(home + 'lifenook-preview/');
  assert.equal(preview.status(), 200);
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('PASS', width, 'homepage, about, blog, legal pages, preview route, overflow, console');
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
  assert.ok(fs.existsSync(path.join(root, 'lifenook-preview', 'index.html')));
  assertNoJustinEmail(root);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined
  });
  try {
    await Promise.all([390, 1440].map(width => check(browser,width)));
    await Promise.all([375, 1440].map(width => checkSite(browser,width)));
  }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
