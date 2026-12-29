# Brightwell Studio

Company website for Brightwell Studio, LLC, served at [brightwell.studio](https://brightwell.studio).

The site introduces the studio, Your LifeNook, the small-business management platform in development, and the studio blog.

### Website and waitlists

The website links to the two published Tally respondent pages. Production submissions create real records. The automated tests verify URLs and browser behavior without sending entries. The studio contact email is a separate channel.

### Signup attribution

Only recognized paid Meta visits lead to the signup wrapper. Untagged visits keep their direct Tally links. The optional Google tag loads only on a confirmed submission from the expected Tally frame after consent. Form answers never enter the event. Use the Tally responses for total submissions and the GA4 generate_lead key event for the consenting subset. Direct Tally visits skip GA4. Ad labels describe a link and do not prove a unique ad impression.

Run `node _scripts/fingerprint-css.cjs` after changing the scripts, then `node --test _tests/campaign.cjs`. Use only numeric campaign and ad IDs for standard paid links. The LifeNook Messenger campaign also accepts lifenook_beta and work or study. Keep personal details out of URLs.

### Optional TikTok Pixel

The home, development, product and blog pages contain the same base code in their initial head. The signup page stays isolated. Privacy and terms have preference controls but no pixel loader. Edit `_scripts/tiktok-base.js` for the supplied snippet, `_scripts/ad-choices.js` for permission handling and `_scripts/ad-choices.html.inc` for the notice. Run `node _scripts/fingerprint-css.cjs` to rebuild the pages and exact script hashes.

The prompt appears on a first eligible visit with a valid `ttclid` or a TikTok source and paid medium. For example, use `/?utm_source=tiktok&utm_medium=paid_social&utm_campaign=123`. Other visitors have Ad choices in the footer. Optional campaign, ad and term labels must be numeric. Do not put names or contact details in URLs. Unexpected parameters, duplicate tags, unrecognized fragments and potentially private referrers suppress the loader. TikTok tags never change the Tally destinations.

Allow saves the preference in this browser for future eligible page views, including visits without ad tags. Decline or clearing site storage stops future loads. The site calls revokeConsent on an active pixel during withdrawal, then reloads to remove the SDK. Browser privacy signals override consent. Missing storage, previews and embedded pages cannot start the pixel. The site calls ttq.page() once. The TikTok library can also generate a landing page view and send page metadata. We do not configure signup events, send form answers or call ttq.identify().

Run `node _tests/tiktok.cjs` with the same Playwright setup as browser QA. All network requests are intercepted. These checks verify the script URL and queued command without running a third-party SDK. Review TikTok Events Manager settings for cookies, automatic matching and automatic events before publication. After release approval, use Test Events with a clean browser profile and the paid example URL. Confirm no TikTok request before consent, a single page view after Allow, no unexpected event data, and no subsequent loads after declining. Verify the real regional endpoints against the restrictive policy before using the results for ads. See [TikTok setup and verification](https://ads.tiktok.com/resources/help/article/get-started-pixel) and [Consent Mode](https://ads.tiktok.com/resources/help/article/about-tiktok-pixel-consent-mode?lang=en).

### Social previews

The initial HTML contains X and Open Graph tags. Use the homepage to share the mobile planner and sample inventory together. For individual links, use `/development/lifenook/` and `/development/business/`. These pages reuse the corresponding development sections and are kept outside the sitemap to avoid duplicate listings.

To render new images using the browser QA installation from the repository root, run `node _scripts/social-cards.cjs ../Card-exports`. Check the results before applying them with `node _scripts/link-previews.cjs ../Card-exports`.

To update metadata and regenerate the product pages, run `node _scripts/link-previews.cjs assets/social`. The script reuses the current versioned PNGs. To replace the artwork, pass a separate directory containing the nine approved 1200 × 600 files named home.png, development.png, lifenook.png, business.png, blog.png, building.png, learning.png, privacy.png and terms.png. The first 12 characters of the SHA-256 digest become part of each file name. Keep previously published files available for cached pages.

Run `node _tests/social-cards.cjs` for loopback tests. After deployment, run `node _tests/social-cards.cjs --live` to test the production URLs, then check fresh links in an empty X composer without posting. A request with a Twitterbot user agent checks HTTP delivery. Only an actual platform preview can confirm its rendering.

### Light and Midnight

The public pages start in Light. The header switch stores only the selected value (`light` or `midnight`) under `brightwell.theme` in local storage. If storage is unavailable, the switch works until navigation. Without scripts, Light remains usable and the switch stays hidden.

Edit `_scripts/theme.js` for switch behavior. Campaign filtering lives in `_scripts/campaign.js`. The site uses `_scripts/campaign-links.js` and the isolated signup page uses `_scripts/signup.js`. Run `node _scripts/fingerprint-css.cjs` to update the inline copy and its exact Content Security Policy hash alongside the stylesheet on every page. Never grant general script permission. To verify a release, try a fresh browser profile, switch to Midnight, refresh, open Updates, and return in a new tab. Switch back to Light and repeat.

### CSS release and visual QA

The seven sitemap pages and both direct product pages use `assets/prism.css`. Edit that file, run `node _scripts/fingerprint-css.cjs` and commit the regenerated CSS and affected public page references together. Keep prior fingerprinted stylesheets available for cached HTML. The private invitation is separate. Previous stylesheet releases remain available for visitors with cached HTML. CI checks the stylesheet bytes, tests both Chromium and WebKit at representative phone, tablet and desktop widths, and validates the Tally destinations without submissions.

### Release verification

Pull requests test the checkout. Pushes to main also require GitHub Pages to confirm the exact commit, publisher and destination within three minutes. The workflow downloads the archive associated with that deployment, checks its SHA-256 digest and compares the HTML, assets, images, robots.txt and sitemap with the browser-tested files. A missing, expired or changed archive fails the check. Re-run against a fresh deployment if the archive has expired.

Cloudflare has challenged requests from GitHub's hosted runners. A green automatic run verifies the published build only. It cannot confirm public availability or cache freshness. No firewall exception is needed.

For each release, run `node _tests/visual-layout.cjs --live --wait-for-deployment` locally with Playwright, Chromium and WebKit installed. This checks rendered content, navigation, signups without submitting, the contact link, actual styles, sitemap and robots. An HTTP 403 fails live verification. The optional direct test in Run workflow also fails on denied access. Use a real phone for final iOS or in-app browser acceptance.
