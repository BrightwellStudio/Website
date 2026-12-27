# Brightwell Studio

Company website for Brightwell Studio, LLC, served at [brightwell.studio](https://brightwell.studio).

The site introduces the studio, Your LifeNook, the small-business management platform in development, and the studio blog.

### CSS release and visual QA

Edit `assets/site.css`, run `node _scripts/fingerprint-css.cjs` and commit the regenerated CSS and seven public page references together. Keep prior fingerprinted stylesheets available for cached HTML. CI checks the stylesheet bytes, tests both Chromium and WebKit at representative phone, tablet and desktop widths, and uses mocked forms only.

Do not treat a green PR run as production visual QA. A push to main automatically waits for the deployed release fingerprint through normal browser navigation and runs read-only browser QA (no schedules or real form submissions). Same-repository QA-only PRs also run that suite against current production before merge, because the reviewed public content is unchanged. Public page, sitemap and robots requests use the same browser and read-only route guard; the test checks the actual stylesheet response received during each page load. HTTP 401, 403 or 429 is a blocking access denial, not a deployment delay; the test stops immediately without retrying the denial. It compares rendered header, main and footer DOM with the reviewed source, requires exact deployed CSS and robots bytes, and validates the sitemap URL set despite HTTP serialization differences. If Pages does not serve the expected release within three minutes, the check fails. After deploying, check the actual production stylesheet URL and component computed styles in a clean browser. Visually review the homepage, product jump links, both waitlists, the development gallery, blog, privacy and terms on narrow and desktop viewports. Confirm anchor navigation clears the header; verify the live canonical tags, sitemap and robots without sending leads. Actual iOS/in-app browser behavior must still be confirmed on a real device.
