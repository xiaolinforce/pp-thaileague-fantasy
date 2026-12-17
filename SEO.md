# Search and measurement

## Public search surfaces

The canonical origin is `https://ppthaileague.com`. `src/lib/seo.ts`
owns the public URL allowlist and bilingual metadata; `seo-server.ts` resolves
the existing language preference. English is a display mode on the same URL,
not a separate locale route. Do not publish `/en` hreflang until real English
routes and their canonical policy exist.

Indexable routes include `/`, `/rules`, `/help`, `/privacy`, `/terms`,
`/fixtures`, `/thai-football`, `/standings` when populated, `/news`, and
published news articles. Each has its own title, description,
canonical, Open Graph and Twitter metadata. The home page includes a WebSite
schema with the real PP Football publisher. No invented ratings, FAQ rich-result
promises, injury news or automatic mass-generated player pages.

The default Open Graph and Twitter image is `/og-pp-thai-league.jpg`, a
1200 × 630 JPEG based on the PP Thai League Facebook cover. Use a new image URL
when replacing the artwork so social crawlers can fetch it independently of the
previous cached asset.

Rules includes a short beginner introduction followed by the executable-rule
reference. `/how-to-play` and `/thai-league/2026-27/fixtures` permanently redirect
to `/rules` and `/fixtures`, respectively. The home page at `/` renders the
Fantasy deadline, both fixture calendars, featured standings and recent news
for visitors and signed-in players. It links to `/start-fantasy` for the Guest,
Google and Email OTP choices. Signed-in players opening `/start-fantasy` proceed
to their validated destination or `/team`. Existing `/?returnTo=…` links with a
valid destination temporarily redirect to the entry page. The retired `/home`
path returns 404. The Thai League fixtures and standings pages link to each
other through the server-rendered navigation.

The shared layout defaults to noindex and public pages opt in. The sign-in entry
at `/start-fantasy` uses the application shell, is excluded from the sitemap, and serves
`X-Robots-Tag: noindex, nofollow`, like private/auth/admin/API route families.
Robots allows private HTML to be crawled so noindex can be read. Authentication
remains the access control. Vercel Preview emits an empty sitemap and disallows
crawling; keep deployment protection enabled too.

`/robots.txt` advertises `/sitemap.xml`. The sitemap lists public canonical
URLs, including published articles with their stored update timestamps. News
search and team filters use noindex. The news list renders its first batch
of article links in HTML and appends later batches as readers scroll. Existing
unfiltered `?page=N` links continue to resolve with self-canonicals.
Internal public links are visible in the rendered HTML.

The anonymous homepage and entry page render their initial copy in the
language selected by the `thai-fantasy-language` cookie. The HTTP SEO check
verifies the bilingual headings, fixture and standings rows, public links,
and the localized Guest choice in the initial HTML.

`/fixtures` serves the same competition data to visitors and signed-in players
from the server-only, five-minute cached fixture read model. The browser starts
at the current Gameweek and renders that week's matches in the initial HTML.
The previous and next controls browse other weeks locally. Fixture status and
times reflect the database for the selected environment.
Development scenarios are not evidence of production match results.

`/standings` uses the displayed competition and season in its bilingual
metadata. The default table appears in the sitemap and allows indexing when it
has published rows. Selections made with `competition` or `season` and empty
tables use `noindex, follow` and point to the main `/standings` canonical.

`/thai-football` is the public monthly calendar for Thai football. The
selected Bangkok month is shareable through `?month=YYYY-MM`; all selections
share the calendar's canonical URL.

## Search Console

`sc-domain:ppfootball.net` was verified through a Vercel DNS TXT record on
2026-10-03 and registered/activated in GSC Wizard. Keep that TXT record. The
older `https://www.ppfootball.net/` property alone does not cover Fantasy.
For the pre-move baseline, use the verified Fantasy URL-prefix property
`https://fantasy.ppfootball.net/` or filter the old domain's reports by that
prefix. Keep the old property and its historical data.

Verify `sc-domain:ppthaileague.com` via DNS with the same owner. Once the new
site is live, test permanent redirects from the old host to matching new URLs,
including article paths and queries. Use Change of Address from the Fantasy
URL-prefix property only. The rest of PP Football stays in place. Submit
`https://ppthaileague.com/sitemap.xml` on the new property, verify Google's
fetch result and inspect representative canonical URLs. Compare both hosts'
combined clicks and impressions with the 28 days before the move.

When the public summary replaces the content at `/`, use URL Inspection for
that URL and check that Search Console reads the sitemap in the existing
property. Record the release date when comparing homepage search performance.

## Analytics

GA4 web stream: **Fantasy production web**, measurement ID **G-BRD4T65GNK**,
stream ID **16010183369**, property ID **557241764**, under the existing PPTL Games account. Reporting
timezone is Thailand and currency is THB. Enhanced measurement is off: page
views are explicit to avoid duplicate SPA events, form contents and URL secrets.

`NEXT_PUBLIC_GA4_MEASUREMENT_ID` optionally overrides the public ID. The tag
loads only on `https://ppthaileague.com`, after explicit analytics consent, and
not for an administrator. Local and preview visits do not pollute production.
`next dev` still shows the consent banner on any origin so its design can be
reviewed locally; choices are stored but the tag never loads there.
The first-visit bar, sticky to the bottom edge across the full width, offers
equally sized Decline and Allow buttons; its copy states the site works
without consent, and ignoring it leaves analytics off and gameplay available.
Privacy/Settings reopen the same choice as an editor.
Withdrawal removes host-only GA cookies and reloads to unload the library.
Consent is local to each origin. Visitors arriving from the old site must
choose again. Update the existing stream's website URL and review its Search
Console link for the new property. Confirm sanitized page locations in GA4.

Only approved route labels, origin-only referrers and event names are sent.
Query strings, hashes, account IDs, team names and emails are not sent. League
detail paths are grouped. The standings, Thai football calendar and news index
use their main paths. News articles report `/news/detail` for each article
navigation. The homepage and entry page use separate labels, `/` and
`/start-fantasy`. The entry label carries consented Guest conversion events
and omits the return query. Auth callback, unsubscribe and admin routes are
excluded. Compare reports for the homepage across the release date with its
change in content in mind.
Google Signals and advertising personalisation are disabled. Cookies expire
after 90 days and may renew on activity. GA4's own retention settings govern
received data; withdrawing consent does not delete historical measurements.

The Google tag's **List unwanted referrals** setting excludes the exact domain
`accounts.google.com` (saved and reopened for verification on 2026-10-26).
Google Login returns should not introduce that domain as a new acquisition
source. Do not exclude all of `google.com`, which would suppress useful traffic
attribution. This does not rewrite historical data; earlier attribution can
continue to affect returning users within the lookback window. See
[Google's unwanted-referral guidance](https://support.google.com/analytics/answer/10327750).

Tag diagnostics on October 26 also showed **0% consent rate detected in some
regions**, explicitly describing an effect on ads measurement/personalization.
The implementation grants `analytics_storage` only after analytics consent and
keeps `ad_storage`, `ad_user_data` and `ad_personalization` denied. That is
consistent with the product's no-advertising measurement policy; the warning
alone is not evidence of broken GA4 collection (the stream reported traffic
within the past 48 hours). Do not enable advertising consent to clear it.
Verify a consented visitor's signals if Analytics receipt later stops.

| Event               | Trigger                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `page_view`         | A permitted route after consent; one per route transition.                                                                                                                      |
| `guest_start`       | Anonymous authentication and Fantasy profile provisioning succeed.                                                                                                              |
| `sign_up`           | Better Auth creates a non-anonymous user while consent is granted; a short-lived receipt is consumed after a member identity is present. Existing-member login is not a signup. |
| `first_squad_saved` | The existing save transaction succeeds and finds no prior team revision, including cancelled revisions. No new database table or rule change.                                   |

These are consented browser measurements, not an exact accounting ledger.
Ad blockers, navigation loss and withdrawn consent can omit events. Gameplay
must never depend on Analytics being available. No historical events are backfilled.

## Verification and operating cadence

- `node --experimental-strip-types --test scripts/tests/seo.test.ts`
- `node scripts/check-seo.mjs http://127.0.0.1:3016` against a production build.
- The same HTTP check can target production after release. It makes read-only
  no-session requests and verifies public metadata, redirects, private headers,
  robots and the sitemap.
- Before release, check desktop/mobile, Thai/English, public navigation and
  anonymous fixtures, plus analytics consent/withdrawal on the deployed host.
- After release, inspect representative URLs in Search Console, confirm the
  sitemap was fetched, and confirm GA4 receipt without creating fake signups.
- After sufficient data accumulates, compare 28-day windows for Fantasy page
  impressions, clicks, CTR and consented activation events. Review actual search
  queries before expanding content. Do not infer keyword volume from guesses.
- Use PageSpeed Insights/CrUX when available; record measured values and dates.
  A quota error or insufficient traffic is not a performance score.

This is a workflow recommendation, not an automatically scheduled job.

## Reference policies

- [Google SEO starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- [Canonical URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
- [Noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
- [GA4 manual page views](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [GA4 enhanced measurement](https://support.google.com/analytics/answer/9216061)

Re-check current official guidance before changing structured-data or AI-search
strategy. Community skills are prompts, not evidence that a ranking tactic works.

Before the move, the URL-prefix property `https://fantasy.ppfootball.net/` was
auto-verified under the original domain property, activated in GSC Wizard and
linked to the GA4 Fantasy production web stream. `sign_up` and `first_squad_saved` are marked as key
events, once per event, with no invented monetary value.

## Release evidence (2026-10-04, Bangkok)

The foundation shipped in `4c66600` through Production release #106. Production
HTTP verification passed all seven public routes, seven representative private
routes, robots and sitemap. Google accepted the sitemap at 00:02 Bangkok; its
initial status was pending. Initial inspection of `/how-to-play` returned
"URL is unknown to Google", with no crawl yet. Neither result means indexed.

The owner's consented Incognito visit appeared in GA4 Realtime as one active
user, with `/how-to-play`, `/rules` and public fixture page views. The administrator
session loads no GA script. Signup and squad key events still await actual
consented activity; no fake member or team was created for measurement testing.

PageSpeed Insights at 00:05 Bangkok on production measured mobile lab scores
75 Performance, 96 Accessibility, 100 Best Practices and 100 SEO; LCP 4.5s,
TBT 310ms and CLS 0. CrUX returned No Data. The report identified the homepage
CSS pitch background as LCP and the Guest button's white-on-orange contrast.
The follow-up preloads that existing image at high priority and uses the existing
accessible orange action tokens. These lab values are a dated baseline, not a
ranking guarantee or a real-user Core Web Vitals result.

## Maintenance evidence (2026-10-26, Bangkok)

Production HTTP review on October 25 passed the six current public routes,
canonical/indexing directives, private noindex headers, robots, sitemap and
the retired `/how-to-play` redirect. Search Console reported a successful
sitemap fetch on October 22 with six discovered URLs, and no manual actions
or security issues. Its aggregate indexing report was dated October 16:
one indexed URL and five discovered but not indexed. Treat that report as
lagged data, not a current crawl failure.

On October 26, individual inspections showed both `/rules` and
`/thai-league/2026-27/fixtures` as discovered but not indexed. Google accepted
an indexing request for each URL and displayed **Indexing requested**. An
initial reCAPTCHA connectivity error cleared after reloading. Acceptance adds
the URLs to Google's crawl queue; it is not confirmation of indexing.
Follow-up checks are scheduled in this chat for November 2 and 9 at 10:00
Bangkok, with notifications for actionable changes or required user input.

The homepage localization fix is verified locally, pending deployment. The
HTTP check on the existing local development server passed public/private
routes, both language variants, redirect, sitemap and robots. Targeted SEO
and localization tests passed, along with lint and formatting of changed code.

[Production PageSpeed report, October 26 at 00:11 Bangkok](https://pagespeed.web.dev/analysis/https-fantasy-ppfootball-net/zcqz28c1kk?form_factor=mobile):

| Metric                               | Mobile          | Desktop         |
| ------------------------------------ | --------------- | --------------- |
| Performance                          | 87              | 98              |
| Accessibility / Best Practices / SEO | 100 / 100 / 100 | 100 / 100 / 100 |
| FCP                                  | 1.1 s           | 0.3 s           |
| LCP                                  | 3.8 s           | 0.8 s           |
| TBT                                  | 100 ms          | 100 ms          |
| CLS                                  | 0               | 0               |

CrUX still returned **No Data**, so field Core Web Vitals cannot be assessed.
These lab scores describe production before this local change. The mobile LCP
element is `section.onboarding-hero`; render-blocking CSS totals about 51 KiB,
with an estimated 910 ms saving. The report also estimates 109 KiB of unused
JavaScript and 15 KiB of unused CSS. A future performance change should profile
the homepage's shared CSS and client dependencies, then compare repeated
production-build measurements. Do not remove shared styles or framework code
solely from Lighthouse's unused-byte estimate.

## Performance evidence (2026-12-17, Bangkok)

Production PageSpeed Insights (mobile lab, before the changes below):

| Route            | Mobile score | Mobile LCP | Desktop score |
| ---------------- | ------------ | ---------- | ------------- |
| `/`              | 82           | 4.7 s      | 91            |
| `/fixtures`      | 84           | 4.2 s      | 99            |
| `/standings`     | 84           | 4.2 s      | 99            |
| `/thai-football` | 81           | 4.2 s      | 94            |
| `/news`          | 77           | 4.9 s      | 100           |
| News article     | 90           | 3.4 s      | 100           |
| `/rules`         | 100          | 1.2 s      | 87            |

CrUX still returned **No Data**. Sentry's 30-day production Web Vitals, from a
5% trace sample, scored 85: LCP p75 1.42 s, INP 56 ms, CLS 0.0001 and TTFB p75
892 ms. Real users therefore paint quickly once the HTML arrives; server
response time is the larger field cost. Page loads are now sampled at 25% so
this dashboard has more data. Vercel Hobby usage over 30 days was 3 h 29 min of
4 h Fluid Active CPU, so server CPU per request also matters.

Changes and local evidence (production build, Pixel 7 profile, 4x CPU and
Slow 4G, median of five cold loads):

- Removing the route-level skeletons from Home, Fixtures, Standings and Thai
  Football let the server-rendered content become the LCP. Standings went from
  2.77 s to 1.50 s, Fixtures from 1.96 s to 1.51 s and Home from 2.30 s to
  1.75 s.
- The first News cover was hidden until hydration. It now paints when it
  downloads: the cover's LCP moved from about 5.1 s to about 1.9 s. An article
  with a moving cover can still report the video's first frame as a later LCP.
- Session Replay left the first-load bundle (about 39 KB gzip) and loads after
  idle. Buffering a replay snapshots the whole DOM on every page load, which
  added 150-250 ms of main-thread blocking to Points and Leagues and most of
  Team's 1.8 s first-load blocking. Production now buffers 10% of sessions.
  Without the buffer, Team's remaining long tasks are 300-400 ms per load and
  come from rendering the squad and market views.
- Home player portraits now use the image optimizer: one 1200 px variant was
  96 KB instead of the 474 KB original.
- Published news, the first unfiltered feed page and the team filters share a
  five-minute `public-news` cache that the editor invalidates.
- Home fixture dates use `--orange-deep`, fixing the PageSpeed contrast failure.

Production released `e4db0cb` through Production release run #395 on
December 18. PageSpeed Insights afterwards (one run per route, so expect a few
points of run-to-run variance):

| Route            | Mobile score | Mobile LCP | Mobile TBT | Desktop score | Accessibility |
| ---------------- | ------------ | ---------- | ---------- | ------------- | ------------- |
| `/`              | 94 (was 82)  | 1.0 s      | 270 ms     | 97 (was 91)   | 100 (was 97)  |
| `/fixtures`      | 97 (was 84)  | 0.9 s      | 210 ms     | 97            | 100           |
| `/standings`     | 90 (was 84)  | 1.0 s      | 390 ms     | 98            | 100           |
| `/thai-football` | 100 (was 81) | 0.9 s      | 50 ms      | 96            | 100           |
| `/news`          | 87 (was 77)  | 4.1 s      | 60 ms      | 98            | 100           |
| News article     | 96 (was 90)  | 2.7 s      | 50 ms      | 100           | 100           |
| `/rules`         | 100          | 1.2 s      | 60 ms      | 100           | 100           |

Best Practices and SEO stayed at 100. The `/news` cover now has a 20 ms
render delay, but the mobile page transferred 3.4 MB, of which two card motion
videos were 2.2 MB. They compete with the cover for bandwidth in the simulated
mobile run. Defer or limit card video downloads before treating `/news` LCP as
solved. Compare Sentry's p75 values after a few weeks of the higher sample
rate.

### News motion follow-up (2026-12-18, Bangkok)

Production release run #397 shipped `b47dccb`. Card motion now loads only
after the page and its cover have loaded and a quarter of the cover has stayed
in view, Save-Data or 2G holds it still, the unused Mitr 300 weight is no
longer preloaded (ten font files to eight) and the image reveal animates
opacity only. PageSpeed Insights afterwards, mobile lab:

| Route            | Mobile score | Mobile LCP | Mobile TBT | Desktop score |
| ---------------- | ------------ | ---------- | ---------- | ------------- |
| `/`              | 94-100       | 0.9-1.0 s  | 30-230 ms  | 84-99         |
| `/fixtures`      | 97           | 0.9 s      | 180 ms     | 100           |
| `/standings`     | 91           | 1.0 s      | 380 ms     | 94            |
| `/thai-football` | 94           | 1.1 s      | 280 ms     | 97            |
| `/news`          | 91-94        | 2.7 s      | 130-250 ms | 95-100        |
| News article     | 100          | 1.6 s      | 60 ms      | 100           |
| `/rules`         | 97           | 1.2 s      | 180 ms     | 97            |

Ranges are two runs. `/news` mobile LCP fell from 4.1 s to 2.7 s in both runs,
and the oversized-payload and non-composited-animation audits now pass. Its
remaining image saving estimate is 158 KiB, mostly from compression of the
WebP covers. Accessibility, Best Practices and SEO were 100 on every route.
One `/rules` run recorded font requests timing out and a 15.2 s Speed Index;
every font returned HTTP 200 within 0.2 s afterwards and the repeat run was
normal, so that run is excluded.
