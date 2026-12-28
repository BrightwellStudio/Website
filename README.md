# Brightwell Studio

Company website for Brightwell Studio, LLC, served at [brightwell.studio](https://brightwell.studio).

The site introduces the studio, Your LifeNook, the small-business management platform in development, and the studio blog.

### CSS release and visual QA

All seven public pages use `assets/sage.css`. Edit that file, run `node _scripts/fingerprint-css.cjs` and commit the regenerated CSS and affected public page references together. Keep prior fingerprinted stylesheets available for cached HTML. The private invitation is separate. The legacy blue stylesheet is no longer linked from public pages. CI checks the stylesheet bytes, tests both Chromium and WebKit at representative phone, tablet and desktop widths, and uses mocked forms only.

Do not treat a green PR run as production visual QA. A push to main checks the latest GitHub Pages deployment for the exact commit, publishing app and production URL before running read-only browser QA (no schedules or real form submissions). It compares rendered header, main and footer DOM with the reviewed source, requires exact deployed CSS and robots bytes, and validates the sitemap URL set despite HTTP serialization differences. GitHub has three minutes to confirm deployment. An HTTP 403 stops live verification and the browser check reports a Cloudflare request ID when available. To reproduce locally with both engines installed, run `node _tests/visual-layout.cjs --live`. After deploying, check the actual production stylesheet URL and component computed styles in a clean browser. Visually review the homepage, product jump links, both waitlists, the development gallery, blog, privacy and terms on narrow and desktop viewports. Confirm anchor navigation clears the header; verify the live canonical tags, sitemap and robots without sending leads. Actual iOS/in-app browser behavior must still be confirmed on a real device.
