// No browser, network requests, or credentials required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const origin = 'https://brightwell.studio/';
const routes = [
  '', 'development/', 'blog/',
  'blog/building-practical-software-for-small-businesses-and-everyday-life/',
  'blog/features-implementation-and-the-learning-curve/',
  'blog/market-day-costs/','blog/candle-pricing/','blog/when-stock-sells-out/','blog/goals-for-2027/',
  'blog/wrapping-up-2026/',
  'privacy/', 'terms/'
];
const expected = routes.filter(route => route !== 'development/').map(route => origin + route).sort();
const descriptions = new Set();
for (const route of routes) {
  const source = fs.readFileSync(path.join(root, route, 'index.html'), 'utf8');
  const studio = source.includes('class="nav-shell"');
  const footer = source.match(/<div class="foot end"><span>([^<]+)<\/span>/);
  assert.ok(studio ? /<footer[^>]*>\s*<div[^>]*>\s*<small>Brightwell Studio, LLC · Mississippi<\/small>/.test(source) : footer && footer[1].endsWith('· &nbsp; Mississippi'),route+' state-only footer');
  const head = source.slice(0, source.indexOf('</head>'));
  const directives = [...head.matchAll(/<meta\b[^>]*>/gi)]
    .map(m => m[0]).filter(tag => /\bname\s*=\s*["']?(?:robots|googlebot|bingbot)\b/i.test(tag));
  if (route === 'development/') {
    assert.ok(directives.some(tag => /\bnoindex\b/i.test(tag) && /\bnofollow\b/i.test(tag)), 'Keep the development page out of search');
  } else {
    assert.ok(!directives.some(tag => /\b(?:noindex|none)\b/i.test(tag)), route + ': no noindex pages in sitemap');
  }
  const description = [...head.matchAll(/<meta name="description" content="([^"]+)">/g)];
  assert.equal(description.length,1,route+" unique description declaration");
  assert.ok(!descriptions.has(description[0][1]),route+" duplicate meta description");
  descriptions.add(description[0][1]);
  const canon = [...head.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?\s*>/gi)];
  assert.equal(canon.length, 1, route + ': one canonical declaration');
  assert.equal(canon[0][1], origin + route, route + ': canonical exact match');
  const social = [...head.matchAll(/<meta\s+property="og:url"\s+content="([^"]+)"\s*\/?\s*>/gi)];
  assert.equal(social.length, 1, route + ': one social URL');
  assert.equal(social[0][1], origin + route, route + ': consistent social URL');
}
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
assert.ok(sitemap.includes('http://www.sitemaps.org/schemas/sitemap/0.9'));
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort();
assert.deepEqual(sitemapUrls, expected, 'Sitemap contains exactly the indexable canonical pages');
const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
assert.match(robots, /^User-agent: \*\nAllow: \/\n/m);
assert.match(robots, /^Sitemap: https:\/\/brightwell\.studio\/sitemap\.xml$/m);
assert.ok(!fs.existsSync(path.join(root, 'lifenook-preview', 'index.html')), 'Retired preview must stay unpublished');
assert.match(fs.readFileSync(path.join(root,'signup/index.html'),'utf8'), /<meta name="robots" content="noindex">/);
assert.ok(!sitemap.includes('lifenook-preview'), 'Private invitation excluded from sitemap');
console.log('PASS: ' + routes.length + ' exact public canonical and social URLs, ' + expected.length + ' indexable sitemap URLs, robots, private preview exclusion.');
