# Brightwell Studio

Company website for Brightwell Studio, LLC, served at [brightwell.studio](https://brightwell.studio).

The site introduces the studio, Your LifeNook, the small-business management platform in development, and the studio blog.

### CSS release and visual QA

All seven public pages use `assets/prism.css`. Edit that file, run `node _scripts/fingerprint-css.cjs` and commit the regenerated CSS and affected public page references together. Keep prior fingerprinted stylesheets available for cached HTML. The private invitation is separate. Previous stylesheet releases remain available for visitors with cached HTML. CI checks the stylesheet bytes, tests both Chromium and WebKit at representative phone, tablet and desktop widths, and uses mocked forms only.

### Release verification

Pull requests test the checkout. Pushes to main also require GitHub Pages to confirm the exact commit, publisher and destination within three minutes. The workflow downloads the archive associated with that deployment, checks its SHA-256 digest and compares the HTML, assets, images, robots.txt and sitemap with the browser-tested files. A missing, expired or changed archive fails the check. Re-run against a fresh deployment if the archive has expired.

Cloudflare has challenged requests from GitHub's hosted runners. A green automatic run verifies the published build only. It cannot confirm public availability or cache freshness. No firewall exception is needed.

For each release, run `node _tests/visual-layout.cjs --live --wait-for-deployment` locally with Playwright, Chromium and WebKit installed. This checks rendered content, navigation, signups without submitting, the contact link, actual styles, sitemap and robots. An HTTP 403 fails live verification. The optional direct test in Run workflow also fails on denied access. Use a real phone for final iOS or in-app browser acceptance.
