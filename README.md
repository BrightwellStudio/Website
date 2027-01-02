# Brightwell Studio

Company website for Brightwell Studio, LLC, served at [brightwell.studio](https://brightwell.studio).

The site introduces the studio, Your LifeNook, the small-business management platform in development, and the studio blog.

### Website and waitlists

All seven homepage waitlist links open `/signup/?form=lifenook` or `/signup/?form=business` on Brightwell. Only that page loads the chosen Tally form. A direct Tally link stays available if the embedded form fails or scripts are disabled. Submitting a published form creates a real record, even from a private preview. The automated tests verify URLs and browser behavior without sending entries. The studio contact email is a separate channel.

The two embedded waitlists follow the shared Brightwell theme control. Tally serves one dark design per form. Light mode uses a site-side CSS filter on the frame, including its logo and verification images. Switching to dark mode shows the original colors without navigating or clearing answers. Forced colors and the beta and pilot applications skip this adjustment. Recheck both modes if the Tally palette changes. The direct Tally fallback uses the hosted colors.

### Signup attribution

Ordinary visits open the embedded form without attribution or tracking prompts. The exact YouTube waitlist links (`form=business` with `shop_shorts` and `form=lifenook` with `channel`, in the order `form`, `utm_source=youtube`, `utm_medium=organic_social`, `utm_campaign`) send fixed labels to the Tally embed and fallback only. They do not activate analytics or pixels. Recognized paid Meta visits and consented paid TikTok visits use the same page with the appropriate campaign settings. The optional Google tag loads only on a confirmed submission from the expected Tally frame after consent. Form answers never enter the event. Use the Tally responses for total submissions and the GA4 generate_lead key event for the consenting subset. Direct Tally visits skip GA4. Ad labels describe a link and do not prove a unique ad impression.

Run `node _scripts/fingerprint-css.cjs` after changing the scripts, then `node --test _tests/campaign.cjs`. Use only numeric campaign and ad IDs for standard paid links. The LifeNook Messenger campaign also accepts lifenook_beta and work or study. Keep personal details out of URLs.

### Optional TikTok Pixel

The home, development, product and blog pages contain the same base code in their initial head. The signup page stays isolated. Privacy and terms have preference controls but no pixel loader. Edit `_scripts/tiktok-base.js` for the supplied snippet, `_scripts/ad-choices.js` for permission handling and `_scripts/ad-choices.html.inc` for the notice. Run `node _scripts/fingerprint-css.cjs` to rebuild the pages and exact script hashes.

The prompt appears on a first eligible visit with a valid `ttclid` or a TikTok source and paid medium. For example, use `/?utm_source=tiktok&utm_medium=paid_social&utm_campaign=123`. Other visitors have Ad choices in the footer. Optional campaign, ad and term labels must be numeric. Do not put names or contact details in URLs. Unexpected parameters, duplicate tags, unrecognized fragments and potentially private referrers suppress the loader. For eligible TikTok visits with saved permission, signup links add a generic channel marker. They never include the TikTok click ID or campaign parameters.

Allow saves the preference in this browser for future eligible page views, including visits without ad tags. Decline or clearing site storage stops future loads. The site calls revokeConsent on an active pixel during withdrawal, then reloads to remove the SDK. Browser privacy signals override consent. Missing storage, previews and embedded pages cannot start the pixel. Eligible marketing pages call ttq.page() once. The TikTok library can also generate a landing page view and send page metadata. We do not send form answers or call ttq.identify().

### Completed TikTok waitlist signups

Two independent decisions are required. On a recognized TikTok ad landing, the visitor first allows ad measurement. Only then do waitlist links include the TikTok marker. The signup page immediately removes the marker, embeds Tally with no ad tags and offers a second, unchecked checkbox for this signup. Declined, ordinary and direct Tally visits skip this conversion path. The two additional application forms and the Meta analytics branch are separate.

Only [Tally.FormSubmitted](https://developers.tally.so/widgets/events) from the embedded Tally window at the exact origin, matching public form and with a nonempty submission ID can initiate the handoff. After consent checks, the wrapper passes a fixed list name, a fresh random code and a timestamp via tab storage. A matching fragment is removed before any measurement script loads. A separate, unlisted confirmation page consumes this handoff once within 30 seconds and rechecks permission, top-level origin and browser privacy signals. No pixel runs alongside the form. Never forward the message, answers or Tally IDs to ad systems.

Use the [Lead event](https://ads.tiktok.com/resources/help/article/how-to-adopt-tiktoks-updated-standard-events) for this setup. The only supplied event detail is `content_name` with `lifenook_waitlist` or `business_waitlist`. The SDK also collects standard technical identifiers and can generate an automatic LandingPageView. Count only Lead for signup measurement. Keep automatic matching off. Never add a URL, button rule or second form event for the same goal. Avoid setting purchase events to silence commerce diagnostics.

Run `node _tests/waitlist-leads.cjs` using the browser QA environment. The tests intercept every request. Use Tally for actual total submissions. Browser callbacks are neither signed proof of a unique person nor guaranteed delivery. Visitors using a direct form, declining tracking, blocking scripts, clearing storage or closing the page may be absent from TikTok. A tagged URL alone does not establish paid attribution. No webhook, additional platform or new secret is needed.

Run `node _tests/tiktok.cjs` with the same Playwright setup as browser QA. All network requests are intercepted. These checks verify the script URL and queued command without running a third-party SDK. Review TikTok Events Manager settings for cookies, automatic matching and automatic events before publication. After release approval, use Test Events with a clean browser profile and `https://brightwell.studio/?utm_source=tiktok&utm_medium=paid_social` (no campaign or click ID). The generated test marker is permitted only for the configured pixel ID followed by an underscore and ten digits, with these two tags and no other parameters. It never grants consent. Wait for the SDK to load on the landing page before opening a form. A real submission still reaches Tally. Confirm no TikTok request before consent, a single page view after Allow, no unexpected event data, and no subsequent loads after declining. Verify the real regional endpoints against the restrictive policy before using the results for ads. See [TikTok setup and verification](https://ads.tiktok.com/resources/help/article/get-started-pixel) and [Consent Mode](https://ads.tiktok.com/resources/help/article/about-tiktok-pixel-consent-mode?lang=en).

### Social previews

The initial HTML contains X and Open Graph tags. Use the homepage to share the mobile planner and sample inventory together. For individual links, use `/development/lifenook/` and `/development/business/`. These pages reuse the corresponding development sections. All three development routes, including `/development/`, retain `noindex,nofollow` and stay out of the eight-page sitemap. They remain reachable via links. This is not access control.

To render new images using the browser QA installation from the repository root, run `node _scripts/social-cards.cjs ../Card-exports`. Check the results before applying them with `node _scripts/link-previews.cjs ../Card-exports`.

To update metadata while preserving both independent product pages, run `node _scripts/link-previews.cjs assets/social`. The script reuses the current versioned PNGs. To replace the artwork, pass a separate directory containing the nine approved 1200 × 600 files named home.png, development.png, lifenook.png, business.png, blog.png, building.png, learning.png, privacy.png and terms.png. The first 12 characters of the SHA-256 digest become part of each file name. Keep previously published files available for cached pages.

Run `node _tests/social-cards.cjs` for loopback tests. After deployment, run `node _tests/social-cards.cjs --live` to test the production URLs, then check fresh links in an empty X composer without posting. A request with a Twitterbot user agent checks HTTP delivery. Only an actual platform preview can confirm its rendering.

### Light and Midnight

The public pages start in Prism Blue Light. The separate motion control remembers pause/resume, and the OS reduced-motion setting takes precedence. The header switch stores only the selected value (`light` or `midnight`) under `brightwell.theme` in local storage. If storage is unavailable, the switch works until navigation. Without scripts, Light remains usable and the switch stays hidden.

Edit `_scripts/theme.js` for switch behavior. Campaign filtering lives in `_scripts/campaign.js`. The site uses `_scripts/campaign-links.js` and the isolated signup page uses `_scripts/signup.js`. Run `node _scripts/fingerprint-css.cjs` to update the inline copy and its exact Content Security Policy hash alongside the stylesheet on every page. Never grant general script permission. To verify a release, try a fresh browser profile, switch to Midnight, refresh, open Updates, and return in a new tab. Switch back to Light and repeat.

### Editorial review before a release

Run the release audit. Open the generated cards and updates screenshots at 390 and 1440 px in both engines. Read each headline and teaser beside its artwork. What useful point does that image communicate to this reader? Replace or remove generic screenshots, empty states and illegible details. Confirm the whole subject is visible, including on hover, and that dates run newest first. Check the source capture too: CSS cannot fix a screenshot that is already clipped. Review all siblings when a repeated template fails.

Record the result and evidence before updating the reviewed story/art mapping in _tests/site-audit.cjs. A passing geometry test alone does not count as editorial sign-off. Repeat the review on production.

### CSS release and visual QA

The homepage, product, development and blog pages use `assets/space.css` and `_scripts/studio.js`. Privacy and terms share the same space.css and navigation but retain their separate tracking-free policy scripts. The homepage includes two working samples. Pricing images load only when visitors open the detailed tour. The blog uses a dated field-notes index, not cropped app screenshots. Edit the appropriate source, run `node _scripts/fingerprint-css.cjs` and commit the regenerated CSS and affected public page references together. Keep prior fingerprinted stylesheets available for cached HTML. The private invitation is separate. Previous stylesheet releases remain available for visitors with cached HTML. CI checks the stylesheet bytes, tests both Chromium and WebKit at representative phone, tablet and desktop widths, and validates the Tally destinations without submissions.

### Release verification

1. Before every release, run `node _tests/release-audit.cjs` from this checkout with the workflow's pinned Playwright, Chrome (`CHROME_PATH`) and WebKit. The command runs the existing checks and the five additional suites. The workflow runs the same additional suites with `--additional`. Keep the printed evidence directory with the revision tested. Use a fresh directory if setting `QA_SCREENSHOT_DIR`.
2. Review the inventory and results. Every tracked HTML page including signup and confirmation must be covered. Review representative phone and desktop captures, both product selections, menus, the contact section, legal pages, readable captions, keyboard focus, enlarged text and loading failures. Check the full suite result, not a partial log or a screenshot from an earlier build. A failed, blocked, skipped or incomplete required check **stops the release**. Resolve it and rerun on the exact candidate before approval.
3. After an approved rollout, run `node _tests/release-audit.cjs --live` from a network allowed to reach the site with the released revision checked out. This read-only check requires the matching release header, rendered UI, styles, paths, links, anchors and motion. Check both waitlist entry links and fallback destinations without submitting. Record a separate result for the live domain. A stale revision, challenge, missing page or untested state stays open and blocks sign-off. Never relax a protection to make the check pass.
4. On physical iPhone Safari, open a fresh light homepage, switch between products, scroll to each caption, pause and resume, change to Midnight and back, then refresh. Confirm the headline, descriptions, links and helper text remain readable the entire time. Record the device and result separately. Browser emulation cannot close a hardware-specific observation.

`_tests/hero-contrast.cjs` checks startup, settled, switched, scrolled, paused and reloaded views. It compares captures with and without text on the same frozen frame, accounting for text fill, ancestor opacity and gradients. Targets are 4.5 to 1 for regular text and 3 to 1 for large text and control icons. `_tests/site-audit.cjs` checks first-viewport contrast, full-document geometry, targets, text at 100% and 125%, local links and assets. The zoom suites cover additional compact and 200% CSS zoom paths. `_tests/waitlist-fixtures.cjs` checks both signups with local stand-ins. No form submissions or provider-side validation are part of the audit.

### Release checks

Run `node _tests/release-audit.cjs --parallel` for the complete local suite or use the default serial mode on a resource-constrained machine. Run `node --test _tests/qa-evidence.test.cjs` for the reuse decision tests. CI runs static checks first, then runs the same browser suites in three isolated processes with separate evidence folders. The existing required job stays red on any missing or failed suite.

Pull requests always test the GitHub merge checkout. A main push can reuse a successful first-attempt run from the past 24 hours only for a single merged PR from this repository against the same base. The tested merge must have the same Git tree as the PR head, and that tree must match main in full. The decision reads GitHub metadata only. No PR artifact or executable is imported. A workflow change, fork, rerun, manual dispatch, missing proof, API error or content mismatch requires full QA. The job summary links the original run when reused. Use a manual run to force fresh tests.

Every main push still runs static checks and verifies the Pages archive. Keep the required job name stable for Cloudflare. Check the public release header independently after deployment.
 Pushes to main also require GitHub Pages to confirm the exact commit, publisher and destination within three minutes. The workflow downloads the archive associated with that deployment, checks its SHA-256 digest and compares the HTML, assets, images, robots.txt and sitemap with the browser-tested files. A missing, expired or changed archive fails the check. Re-run against a fresh deployment if the archive has expired.

Cloudflare has challenged requests from GitHub's hosted runners. A green automatic run verifies the published build only. It cannot confirm public availability or cache freshness. No firewall exception is needed.

The optional direct test in Run workflow also fails on denied access. To wait for a deployment before starting the live audit, use `node _tests/visual-layout.cjs --live --wait-for-deployment` first.

### Motion and waitlist verification

The two product buttons switch previews. Ordinary waitlist links open the corresponding form on Brightwell. The separate ad measurement receipt only operates under its existing campaign and consent conditions. The browser QA workflow runs `node _tests/meta-isolated.cjs` with simulated Meta events. Never submit test records in browser QA.

The required narrow-header and story-zoom suites include narrow navigation, 200% CSS zoom, both plan guides and the candle calculator. CSS zoom simulates layout pressure. Physical phone testing remains separate.

The planner signals, stars, hanging signs and tool icons loop while visible. The header pause control and system reduced motion take priority. Headings and panels enter once. The visual suite checks both planner signals after the previous stopping point on desktop and mobile. Run `node _tests/visual-layout.cjs --motion-only` or add `--live` to check the deployed build.

### Homepage performance

The homepage preloads the selected product screenshot, including the product restored on a campaign reload. Other views defer loading until needed. Keep the ordinary image links at full resolution for the viewer. The gallery reuses its Prism Blue canvas and varies opacity without continuous repainting. The footer starts drawing on entering the viewport. The screenshot viewer suspends the background animation until it closes.

The homepage state name uses a small subset of the included Newsreader italic font. The complete face is retained for other characters. See `assets/fonts/newsreader-OFL.txt`. To rebuild the subset if the text changes, update the Unicode range in `assets/space.css` as well. FontTools 4.69.1 with WOFF support produced this file. The leading space is intentional.

```sh
pyftsubset assets/fonts/newsreader-italic-400.woff2 --flavor=woff2 --text=" Mississippi." --output-file=assets/fonts/newsreader-mississippi.woff2
node _scripts/fingerprint-css.cjs
```
