# UI review status

## Purpose

This is the working inventory for rendered UI review. It prevents an existing
but unreviewed screen from becoming design precedent merely because it is in
the repository.

`DESIGN.md` owns stable rules. `UI_PATTERNS.md` owns proven reusable patterns.
This file owns route maturity, state coverage, evidence, exclusions, and audit
priority.

## Maturity labels

| Status      | Meaning                                                                      |
| ----------- | ---------------------------------------------------------------------------- |
| Reference   | Product owner accepts it as a current quality bar; regressions still tested. |
| Reviewed    | Core tasks, states, languages, and responsive modes have rendered evidence.  |
| In progress | A bounded audit or supported refinement is underway.                         |
| Unreviewed  | Implemented, but its current composition is not design precedent.            |
| Blocked     | Review needs a real state, authority, or product decision not yet available. |

Reference and Reviewed describe evidence, not permanence. Change the status
when new behavior invalidates prior coverage.

## Current route inventory

2026-12-17 Thai football admin score check in local Chromium. Thai at 1440px
and English at 360px covered the selected fixture, seven provider results, the
team aliases link, and Escape returning focus on Desktop. The Mobile sheet
fit the viewport. A simulated failed request announced the error and a retry
returned the results. SportScore's rate limit appeared as a source-specific
reason. The check did not submit fixture, result, or alias changes.

2026-12-15 responsive fixes and follow-up checks in Chromium

- Local development covered Home, Start playing, News, Standings, Rules,
  Privacy, Terms, an invalid unsubscribe link and an unmatched path in both
  languages at 320, 360, 390, 430, 667, 767, 768, 844, 1024, 1100, 1101,
  1279, 1280, 1440, 1920 and 2560px. All 288 document widths fit. At 360px
  the News and Standings actions received pointer input above pending consent.
  Escape restored focus. Document headings cleared the compact bar by 18px.
  The Privacy settings button cleared the sidebar at 1280px. Invalid email
  triggered inline feedback. An invalid opt-out URL showed no success message.
  Both 404 languages included a home link and returned HTTP 404.
- A local optimized build used the same widths. Analytics consent is hidden
  off the canonical origin. Replaying the build through a simulated origin
  with requests served from loopback confirmed the cookie fixes in both
  languages. Only Guest was enabled on that build. Email validation was
  exercised in development.
- Local admin checks covered News creation in both languages, player selection
  and cancellation of dirty navigation, reminder filter changes, Audit,
  Gameweeks and Match operations. The alias form's Cancel button was reachable
  at 844×390, 360×568 and 1280×800. No admin change was submitted.
- Isolated browser fixtures exercised both languages for captain ×3,
  league totals and owner controls, invite preview and retry, Guest sign-out
  cancellation, upgrade with and without providers, pending rename, error
  recovery, market expansion from 50 to 60 players, locked vacancies and
  cancelling a score review after Enter. A separate two-editor fixture
  verified that clearing one draft keeps the other guarded.
- Anonymous GETs against the published `c9413ac` deployment reproduced
  pre-fix behavior. These checks provide a baseline only. Real OTP, Google,
  membership changes, reminders, unsubscribe writes, scoring and season
  transitions were outside this pass. Route maturity is unchanged.

2026-12-13 local regression checks on a disposable PP Dev branch covered
Thai and English with Chromium, Firefox and WebKit across 50 page loads and
304 viewport checks. No document overflow occurred. An intentionally missing
QA news image produced network errors. A 360px WebKit replay with a simulated
404 showed the loaded fallback three times. Mobile Chromium checked Guest
saves, stale edits, language persistence, GW30 closure and Overall rankings.
Signed-in admin checks at 360, 390, 430 and 768px showed no page overflow on
reminders, match operations or match stats in either language. Wide stat
tables scroll within the page. No real OTP, reminder or production admin
action was exercised. Route maturity is unchanged.

2026-12-08 homepage route move: local Chrome at 1440px and 390px showed the
public summary at `/` and the existing full onboarding at `/start-fantasy`.
The Thai home CTA and mobile Start playing menu reached the new entry, and
the English modes rendered on both routes. A legacy invite URL kept its
destination. The email form opened and Google reached its account chooser
with the registered callback path. External account completion and OTP
delivery were outside this browser check.

2026-12-07 signed-out navigation: local Chrome showed Start playing and Game
Rules in the Fantasy menu at 390px and 1280px in Thai and English. Start playing
opened the shared sign-in choices on `/team` and closed the mobile drawer.
Direct visits to `/points` and `/leagues` also showed the sign-in choices.
Component rendering with Guest and member identities showed Team, Points, and
Leagues and confirmed the existing disabled Points state. The check stopped
at the sign-in choices and created no accounts.

2026-12-05 provisional match scores: local Chrome exercised both calendars
in Thai at 1366px and in English at 360px. With an intercepted
pair of feeds and a controlled clock, both pages waited for kickoff, showed a
goal, accepted a correction and restored the scheduled row during an outage.
The calendar retained the corrected score when the organizer still reported
the withdrawn goal. Backgrounding the page paused requests, and accepting
full time stopped further requests for that match. Both layouts
fit the viewport. A separate run of the calendar using the real feeds and
wall clock read the Uttaradit–Phrae (1–1) and Kasetsart–Kanchanaburi (2–5)
finals directly from the browser. Thai in-play latency still needs matchday
observation.

2026-12-05 Fantasy kickoff editor: Chrome on the Development admin route
`/admin/fantasy/matches` previewed a Bangkok midnight crossover at 1440px in
Thai and a postponement at 360px in English. Both previews used the actual
server action and showed kickoff or status changes and the revised deadline.
The Thai dialog kept edits when returning from preview and restored focus on
close. The English dialog hid the date and time inputs for a postponement.
Opening from the default fixture pinned the fixture selection in the URL.
Browser checks covered preview only. A separate disposable PostgreSQL instance
verified saving, audit rows, rollback, reminder detection and deadline
preservation after lock. Captures are in `outputs/admin-fixture-schedule-review`.

2026-12-03 standings rank groups: the public table kept its existing rank
markers at 360px in Thai. At 1440px, an English browser fixture showed custom
labels and colors on nonconsecutive ranks, separate labels using the same color,
and Thai fallback for a blank English label. The admin editor at 360px in
English and 1440px in Thai loaded the existing groups. The English checks
covered adding and removing a group, the two color choices, duplicate and
out-of-range ranks, prefill preserving edits, and an unchanged save. A separate
rolled-back QA transaction verified persistence and audit history.
The light-green and yellow options were later verified in both admin display
languages and on the public table and stacked legend at 360px.

2026-12-03 Thai League standings: `/standings` rendered all 16 clubs from Neon
development. Thai at 360px and English at 1440px showed green ranks 1–3, red
ranks 14–16, and a bilingual rank-range legend below the table. The public
table fit both viewports without document-level horizontal overflow.
The authenticated admin editor was checked at 360px in English and 1440px in
Thai. It loaded the saved zone counts, blocked overlapping zones, preserved edits
when filling from results, and supported discard and an unchanged save. At 360px,
horizontal scrolling stayed inside the editable table.

2026-11-22 Thai League standings: `/standings` was rendered as a local Guest
against the development branch after a table computed from its 16 finished
results was saved through `saveCompetitionStandings`. Thai at 375×812 showed
the compact position, club short name, played, goal difference and points
columns with no document overflow; the drawer listed and highlighted
Standings. Tablet (768) added won/drawn/lost; Desktop (1440) Thai and English
showed every column, recent-form chips and relegation markers. A follow-up the
same day removed the header matchweek/updated boxes, the leader highlight and
the footer legend and ordering note at the product owner's request; relegation
rows keep screen-reader text and point adjustments keep a titled asterisk. The empty state was
checked at Tablet and Mobile before the save. `/admin/fantasy/standings`
redirected the Guest to `/team`; the editor itself has no rendered evidence
because no admin session was available, and point adjustments were not
exercised by the seeded data.

The match operations editor, now at `/admin/fantasy/match-operations`, was exercised in isolated
headless Chromium with Thai and English at 360px and 1280px. The checks covered
the roster, blank-safe template, invalid input recovery, point previews,
preview invalidation after editing, successful apply feedback and horizontal
overflow. The browser used simulated server actions and a fixture roster.

2026-10-29 Team Gameweek-opponent review: a temporary development-only route
rendered the real Team components with a GW7 fixture played after the club's
chronologically next GW8 match, a two-fixture GW including an undated postponed
match, and a blank GW. Thai and English passed at 1440×1000 and 360×1000:
the pitch kept the GW7 opponent, displayed both home/away markers for two
fixtures, and did not fall back to another GW for the blank. Player details
showed the same GW fixtures, dates, date-TBC/postponement labels and blank state;
the next-five list retained chronological order. Separate venue markers stayed
visible beside truncated long club names. No document overflow or browser
runtime errors occurred. The temporary route was removed; no database or
selection writes were used. Source fixture correctness, scoring and persistence
were outside this rendered check; fixture-selection regressions have unit tests.

2026-10-26 tier-change allowance: a temporary development-only fixture rendered
the real Team components with eight Level 1 players and no writable selection
ID. Desktop Thai/English showed the exact count, excess, retained-player
permission and pending-change notice. Changing captain enabled Save at 8/5;
replacing a Level 1 goalkeeper with Level 2 enabled Save at 7/5. A new Level 1
purchase remained blocked with an explanatory title. At a 360×800 viewport the
English notice wrapped without horizontal overflow; Thai mobile text and DOM
bounds also passed. Backend persistence, restore and carryover were verified
separately in rollback-only integration tests. The temporary route and link
were removed. After production release and audited recovery, the actual
ItsMePP `/team` page rendered the Thai 8/5 allowance and excess of three; Save
reported no unsaved changes rather than a tier-quota error. Production rendering
was read-only; no team was changed for UI verification. Authenticated admin
scheduling remains excluded from rendered evidence for this change.

2026-09-04 focused email-delivery review: `/upgrade` was rendered at
1280×720 and 390×844 in Thai and English with both provider budgets exhausted.
The email choice was disabled, the temporary message and retry action were
visible, Google remained enabled, and copy fit without horizontal overflow.
Budget restoration re-enabled the email choice. A real local Mailjet request
advanced to OTP entry and its message arrived in Gmail. Failure/503 and
recovery are also covered against the actual Better Auth handler and fake
provider transports. Temporary local budget overrides were restored; no test
route or production bypass was added. This is bounded state evidence, not a
full authentication-flow audit; the route maturity labels below remain valid.

| Route                         | Archetype             | Status      | Current basis and next review focus                                                                                                                                                                                     |
| ----------------------------- | --------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/team`                       | Interactive workspace | Reference   | Refined baseline for hierarchy, responsive transformation, and local state.                                                                                                                                             |
| `/points`                     | Summary and detail    | Reference   | Refined baseline for primary result, comparison, detail, and empty state.                                                                                                                                               |
| `/start-fantasy`              | Authentication flow   | In progress | Shared sign-in panel in the application shell. Guest, provider availability, Email OTP stages, errors, and compact flow remain review priorities.                                                                       |
| `/upgrade`                    | Authentication flow   | Unreviewed  | Audit preservation messaging, provider states, cancellation, and recovery.                                                                                                                                              |
| `/`                           | Public summary        | In progress | Hero, fixtures, top-six table, and news previews rendered in Thai/English on Mobile, Tablet, and Desktop; signed-in Start playing redirect and failed-section states remain.                                            |
| `/fixtures`                   | Data browser          | In progress | Focused Gameweek browsing implemented; empty, bilingual, and responsive states remain the next review focus.                                                                                                            |
| `/thai-football`              | Data browser          | In progress | Month selection, competition labels, club colors and flags, and full-time details.                                                                                                                                      |
| `/standings`                  | Ranking/community     | In progress | The featured season opens by default. Published links can open multiple named tables, and fixture-linked tables show form.                                                                                              |
| `/news`                       | Data browser          | In progress | Published article cards, multi-team filtering, localized search, and scrolling results.                                                                                                                                 |
| `/news/[slug]`                | Long-form reading     | In progress | Bilingual articles with linked team tags, cover images, optional motion, and sources.                                                                                                                                   |
| `/admin/fantasy/news`         | Operational tool      | In progress | Admin list, bilingual editor and preview, publication state, and audit history.                                                                                                                                         |
| `/leagues`                    | Ranking/community     | In progress | Overall close-during-load and bilingual validation reset were reviewed; populated authenticated Private operations still need rendered evidence.                                                                        |
| `/profile`                    | Account identity      | In progress | Guest/read-only team identity and responsive states reviewed; member rename evidence remains pending.                                                                                                                   |
| `/settings`                   | Settings              | In progress | Guest device persistence and responsive language control reviewed; member reload evidence remains pending.                                                                                                              |
| `/rules`                      | Long-form reading     | Reviewed    | Public Thai/English content is derived from executable rules and reviewed on Desktop/Mobile.                                                                                                                            |
| `/help`                       | Long-form reading     | In progress | Contact cards and guide links rendered in Thai/English on Desktop and Mobile 2026-12-09; the old-site Guest recovery card was not rendered.                                                                             |
| `/privacy`                    | Long-form reading     | In progress | Public bilingual policy implemented from the shared reading pattern; operator identity and final legal review remain pending.                                                                                           |
| `/terms`                      | Long-form reading     | In progress | Public bilingual service terms implemented from the shared reading pattern; operator identity and final legal review remain pending.                                                                                    |
| `/admin/fantasy` and children | Operational tool      | In progress | Task-first Overview, lifecycle stepper, list-and-editor pages, diff confirmations, grouped audit, stepped reminders; Thai/English Desktop evidence 2026-11-21. Mobile, live mutations and missing-data states excluded. |
| `/auth/complete`              | System transition     | Unreviewed  | Audit waiting, failure/retry, redirect clarity, and assistive announcements.                                                                                                                                            |

The Reference labels for Team and Points reflect the product owner's accepted
baseline and their use as the source for `UI_PATTERNS.md`. This documentation
change does not claim that every state has fresh screenshot evidence.

### 2026-12-30 — Thai League make-up matches

Playwright Chromium checked the local production build as a signed-out
visitor in Thai and English at 360 and 1440px, Thai at 768px and English
at 1024px. Home and Fixtures showed the same seven matches between GW15
and GW16. Keyboard navigation, the Home link and both arrows worked with
no horizontal overflow. Traversing the season in both languages found
30 numbered rounds and 240 distinct home-away pairs. A finished GW7 match
opened its original result dialog and closed with Escape.

A separate local server clock set to 24 January 2027 opened GW16 on both
pages in both languages at 390px. Live and completed make-up fixtures,
multiple gaps, midnight and missing dates were covered by unit tests.
No live provider event or signed-in session was required for this check.

### 2026-12-23 — Reviewer feedback fixes

The fixes cover the sidebar, consent bar, sign-in, Team deadline feedback,
Private League management and not-found pages. Playwright Chromium rendered them
from local development in Thai and English. League and Team states used
temporary fixture routes with synthetic data, which were removed afterwards.

- Sign-in kept 16px side margins on Mobile at 320 and 390px without horizontal
  overflow, and also rendered at 768 and 1440px. The Google mark is now inline,
  so it no longer waits for a lazy image request.
- Both consent buttons stayed inside the viewport at 320, 1440, a 195px
  viewport and 390px at 2× CSS zoom.
- The sidebar was already viewport-tall. The navy rail now also continues past
  it in full-page captures, checked on `/rules` in Firefox and WebKit.
- Team showed no notice for a saved team after the deadline. The not-yet-open
  and no-complete-squad notices remained. Pressing Save with a simulated
  deadline rejection raised the warning toast 16 to 24px above the consent bar
  at 412 and 1440px.
- On a 195 × 422px viewport the toast overlaps the consent copy, because both
  cannot fit, but leaves its buttons clear.
- Owner, member, completed-season, single-member and missing-league states
  rendered at 360 and 1440px. The English heading kept the Thai league name.
- Not exercised: a signed-in league with real members, a real deadline passing
  during a save, a screen reader, and a physical phone.

### 2026-12-22 — Small videos for news cards

- In the desktop app's Chromium browser, the admin motion panel converted a
  1.49 MB 720p clip to a 0.27 MB 640 × 360 copy, and a 0.46 MB clip to
  0.18 MB. An image sequence also produced a copy. Skipping kept the original
  ready to save, and a 640-pixel original needed no copy.
- The signed-in editor published a Development article with a 1.34 MB clip and
  its 0.26 MB copy at a 404 px pane width without horizontal overflow. A text
  edit kept both files. In English, a replacement whose small upload was made
  to fail still saved with the original and showed the notice. Replacing the
  video and choosing the still cover each removed the previous files.
- `/news` and Home loaded only the 640-pixel file for that article, and the
  article loaded only the 1280-pixel file. On a 2× display the card stayed
  legible at 363 px wide. The article and its files were removed afterwards.
- The clips were generated from project artwork. Real football footage,
  Firefox and Safari were not exercised.

### 2026-12-19 — News motion load order

- Playwright drove the local development server's Thai news feed at 1280 × 665
  in headless Google Chrome and Firefox. Nine appended cards in three rows
  reused the Development motion article's cover. Their clips were a local
  test file answered after 600 ms.
- With the first row in view, its three clips loaded together. The six below
  then loaded one at a time. The previous code requested all nine at once.
- With one clip in view never answering, the other two played and nothing
  below the viewport loaded. In Chrome, a failed clip in view did not hold the
  others back.
- Pausing the listing started no new request, and Play continued the queue. In
  Chrome, rows scrolled into view early loaded at once instead of waiting.
- Home, Mobile widths, Safari, the Production media host and a real slow
  connection were not exercised.

### 2026-12-18 — News motion across browsers and connections

- Playwright drove the local development server in Thai, in headless Google
  Chrome, Firefox and WebKit. As in the lookahead pass, two appended feed
  cards reused the Development motion article's cover and clip.
- Home in Chrome: at 1440 × 900 the latest-news clip sat 646 px below the
  viewport on arrival and was buffered without playing. At 375 × 812 it sat
  1,760 px below and loaded nothing until 300 px below. In view, it played.
- News feed in Chrome and Firefox at 1280 × 800: a row 860 px below loaded
  nothing, a row 651 px below buffered both clips, and the row played in view.
  Firefox at 375 × 812 matched the Chrome lookahead and playback results.
- A fresh Chrome load with Save-Data emulated, and one with 2G-class emulated
  latency, held the feed and article covers with no video source and showed
  Play. The article's Play then loaded and played the clip.
- Firefox and WebKit expose no Network Information API, so they kept the
  default. Playwright's Windows WebKit set each source at the expected
  distance, but it also failed to loop the clip on a bare test page. Its
  playback therefore does not stand in for Safari, which was not exercised.

### 2026-12-18 — News motion lookahead

- The local development server ran the news feed in the in-app Chromium
  browser at 375 × 812 in Thai. The Development feed has one motion article,
  so the appended batch was intercepted in the page. Its two cards reused that
  article's cover and clip, with distinct query strings.
- With the cards 401 and 780 px below the viewport, both buffered their full
  three-second clip without playing. At 701 and 1,080 px, only the nearer card
  loaded. Scrolled into view, both played.
- With the listing paused, a card 680 px below loaded nothing. Play then
  buffered it. With simulated Save-Data and the reader's Play, cards 301 and
  680 px below loaded nothing until they entered the viewport.
- The browser pane ran in the background, so timings allowed for throttled
  timers. Home, Desktop widths, a real slow connection, Safari and Firefox
  were not exercised.

### 2026-12-18 — News motion loading limits

- The local development server ran in the in-app Chromium browser at 1024px in
  Thai, against the Development motion article.
- With a quarter or more of the feed cover in view, the clip played. With 5%,
  10% or 20% in view, it paused. A cover held at 60% for 60 ms and then
  scrolled away stayed paused.
- A simulated Save-Data change paused the feed clip and switched the heading
  control to Play. Play resumed it, and a later Save-Data change kept that
  choice. On the article, the image control behaved the same way.
- After a client-side navigation with Save-Data already on, the feed cover was
  fully in view with no video source and no MP4 request. Play then loaded and
  played the clip. The English label was spot-checked before returning to Thai.
- Save-Data was simulated by overriding `navigator.connection` in the page.
  A real 2G connection, a hard reload with Save-Data on, Safari and Firefox
  were not exercised. The browser pane was in the background, so timings
  allowed for throttled timers.

### 2026-12-17 — In-play badge without a live score

- **Route and task:** `/`, `/fixtures` and `/thai-football`; a match in play
  with no running or stored score shows the blinking orange แข่ง / Live badge
  above its kickoff time instead of the bare time.
- **Evidence:** `npm run test:live-scores`, type check and lint. The local
  browser pane moved the page clock into real kickoff windows (Gameweek 13 at
  18:40 Bangkok time, and League Cup on 9 December). `/fixtures` at 1280px and
  375px in Thai, and `/` and `/thai-football` at 375px in English, marked only
  matches already kicked off. Later kickoffs kept their time. No console
  errors. No provider was reporting a real match, so the switch from the
  badge to an arriving score was not observed.

### 2026-12-24 — Reset team on the pitch

- A later pass the same day removed Undo and hid Reset whenever it cannot be
  used. Simulated squads on localhost covered every hidden state, immediate
  reset of saved changes, and the confirmation for unsaved changes: cancel,
  Escape, confirm and a deadline passing while it was open. Focus moved to the
  pitch and the result was announced. Held Enter, double-click and double-tap
  (Chromium and WebKit) did not reach another action. The dialog fit from 320
  to 1920px in both languages. Undo and disabled-state notes below describe the
  earlier version; the save path did not change.
- Localhost used the real Team client with player data read from Dev, simulated
  selections and a temporary fixture route, since removed. Opening and later
  Gameweeks, unsaved and saved differences, lineup, captaincy, chip and swap
  edits, missing baselines, unavailable players and tier-quota errors were
  covered. Undo restored the exact draft and ended on the next edit or save.
- Reset was disabled at the baseline and while saving or auto-filling, and
  hidden before opening and after the deadline, including a deadline passing
  with Undo visible. Keyboard activation kept focus. Held Enter, double-click
  and double-tap (Chromium and WebKit) left the squad reset without reaching
  Undo or Auto-fill. When an alert above the pitch disappears on Reset, the
  second tap can land on a player and open their details.
- With owner approval, Dev's expired GW3 deadline was temporarily reopened and
  a Guest used the real `/team` page and database. Opening and carried squads
  covered real saves, transfers, a point deduction, Triple Captain and
  Wildcard. Reset wrote nothing until Save, which restored the exact baseline
  and returned transfers, points and chip. A stale tab, a deadline passing
  before Save, planned and locked Gameweeks, and unavailable, over-quota and
  unreadable baselines were also exercised, plus a save in mobile WebKit.
  The Gameweek and ownership rows were restored and the Guest teams removed.
  Network failure used a simulated response.
- The icon-only button was centered with no pitch overlap or horizontal
  overflow from 320 to 1920px in both languages. The rules disclosure opened in
  both languages.

### 2026-12-20 — Team draft and market interactions

- Localhost Chromium used the real Team components and current CSS with
  isolated account, squad, clock, and server-action fixtures. The compact
  market dialog offered Remove only for owned players, while the pitch detail
  and Desktop market dialog retained lineup and captaincy actions.
- Both languages showed separate season and last-match points, including the
  no-recent-match state. Completing 15 slots without captaincy left Save
  disabled. Selecting the missing roles from starters enabled it.
- The deadline restored the acknowledged squad, captaincy, and chip, removed
  the dirty-state guard, and explained the unsaved opening-team case. Local
  reset and Undo recovered the previous draft without a server write.
- Tablet displayed position quotas and restored independent tab scroll
  positions. Changing a market filter reset the market scroll position.
  The filter count, direct empty-state reset, club and nationality warnings,
  and full Level 1 message were exercised. Desktop 24px token controls fit a
  five-player row at 1280px, and Escape ended a keyboard swap.
- Document widths fit at 320, 360, 768, 1280, and 1920px in both languages.
  These checks used simulated save and refresh responses; no authenticated
  account or database selection was modified.

### 2026-12-17 — Team market and Points display cleanup

- The local browser pane checked a Guest `/team` after the deadline at 375×812
  and 768×1024 in Thai. The market had no visible player count, and scrolling
  to the end of the list grew it from 50 to 100 rows. The owned-row removal
  action measured 34 × 34 pixels with the same 1px outline as the add action.
- On Mobile, the filter sheet pinned Clear filters and Done side by side at
  equal widths. Tablet kept Clear filters on the left and Done on the right.
- On `/points?gw=2`, the highest-scoring-team dialog stayed inside the viewport
  at 768×1024 and 1024×768 and scrolled to its bench. It showed no bench count
  label or automatic-substitution arrows.
- The deadline had passed, so the vacancy action column on Mobile and Tablet
  was not opened. English, real removal, and the Points pitch with a saved
  squad were not rendered. No team was saved.

### 2026-12-16 — Admin password link

- Local Chrome at 1440px in Thai and 360px in English confirmed that a
  wrong link password returns to the password form with a red-bordered alert
  and removes the password from the browser address.
- With an isolated database fixture, a URL-encoded password containing
  spaces, a plus sign, and Unicode opened the protected admin overview from a
  different origin with JavaScript disabled. The same link signed in again
  from a fresh browser session.
- The same password worked through the native form. Four wrong link attempts
  and one wrong form attempt triggered the shared limit.

### 2026-12-05 — Full-time score publication

- Headless Chromium exercised the match operations and public fixture components
  with simulated data and actions at 1440px in Thai and 360px in English. The
  pass covered input validation, 0–0 publication before Gameweek lock, pending
  statistics, correction with retained inputs after a stale response, and the
  import preview's warning when the scores differ.
- The fixture list displayed the published score in both modes. The Thai match
  dialog showed the empty statistics message and returned focus after Escape.
  Development Neon was unreachable. Browser actions used an isolated harness
  and made no database writes. Captures are in `outputs/admin-fixture-score-review/`.

### 2026-12-05 — Admin workspace consistency pass

- A signed-in local admin session in Chrome at 1280px audited the remaining
  admin routes in Thai and English. Participants, match operations, match
  stats, audit, Thai football import and news list changed.
- Participants filters now fit on one row. Count and sort moved to a
  results bar. Match operations gained a Gameweek status panel; the lock or
  finalize action opens a confirmation dialog. The lock dialog was opened and
  cancelled, and no Gameweek was locked.
- Match stats lists the roster before the highlight link, and roster rows no
  longer repeat "no stats yet". Audit entries without a reason omit the
  placeholder line. The import page uses a styled, keyboard-focusable file
  button. The news list has a page description.
- Two English labels showed mixed Thai and English. The participants
  "squad size" column and the import page title now have exact dictionary
  entries.
- Mobile widths were not rendered because the Chrome window could not be
  resized. Successful lifecycle runs, failed lifecycle runs and real file
  uploads were not exercised.

### 2026-12-17 — Shared news playback controls

- Chrome verified the icon-only control on the right of the wide news
  heading in English and before Search at 360px in Thai. The control
  measured 44 × 44 pixels and showed a visible keyboard focus outline.
  Search still opened on mobile, and applying a filter preserved the pause.
- The Home control sat beside View all. Cover clicks and taps opened the
  article from both listings. The article image retained its own
  click and keyboard control without a visible playback instruction.
- Pausing the feed kept an appended card from requesting video. Resuming
  showed its decoded frame. Reduced-motion emulation kept the covers still
  and made no video requests.
- Temporary local data and intercepted media responses supplied this test.

### 2026-12-17 — Motion on news cards

- Chrome exercised Home at 1440px in English and the news feed at 360px in
  Thai. Temporary local fixtures and intercepted Blob responses supplied
  motion, still covers, and a video failure.
- Clicking or tapping a moving cover and using Space or Enter paused or
  resumed playback. The headline opened the article, and a failed video
  left the cover area linked. The article and cards rendered without the
  playback instruction.
- In the feed, an offscreen clip waited to load, a playing clip paused on
  scrolling away, and a card from the next batch played in view. Under
  reduced motion, covers opened their articles and requested no video.
- The fixtures were removed. This pass exercised Chrome with local test media.

### 2026-12-17 — News motion playback

- A temporary local fixture rendered the shared article component in Chrome
  at 1280px in English and its preview at 360px in Thai. Intercepted Blob
  requests served a still cover and a silent, three-second H.264 clip. The
  cover showed while the clip loaded, then the clip played in place and
  looped without a visible player toolbar.
- Tab, Space, Enter, and touch exercised the image control. Keyboard focus
  was visible. Leaving the viewport or simulating a hidden tab paused
  playback and preserved a manual pause on return.
- Reduced-motion emulation and disabled JavaScript kept the cover visible
  without requesting video on entry. A video request failure kept the cover
  visible. Simulated autoplay denial left the cover visible until the reader
  activated the image.
- The editor was exercised in Chrome at 360px in Thai and 1440px in English,
  including cover validation, numeric filename order, keyboard reordering,
  image conversion, the article preview, invalid and valid MP4 selections,
  and a return to still-only mode.
- The temporary fixtures were removed after verification.

### 2026-12-17 — Development news saves

- With migration `0048_news_motion` applied to Neon Development, Chrome
  submitted two drafts through the real admin editor. One used a 3.5-second
  MP4 and the other converted 17 ordered images to a three-second MP4.
- Both saves recorded the expected media metadata and audit entries in Neon.
  The Development Blob store held each WebP cover and MP4. Reloading both
  drafts and opening their article previews played the stored clips at 720p.
- Both draft URLs returned 404 without an admin session. The test drafts
  remain in Development for inspection. Safari remains outside this review.

### 2026-12-05 — News scroll restoration

- Development Chromium at 1440px in Thai and 360px in English returned from a
  second-batch article using Browser Back and the article's return link. Both
  restored all 13 cards, the previous scroll position, and focus on the same
  card link without requesting that batch again. Browser Forward reopened
  the article after using its return link.
- A keyboard-opened article returned to 24 cards with a browser-intercepted
  feed. Continuing to scroll requested the next batch once with the saved
  cursor. A directly opened article linked to its filtered list at the top.

### 2026-12-05 — News image upload

- The signed-in Development editor was checked in Chromium at 1440px in Thai
  and at 360px in English. Both sizes covered the HTTPS image preview, local
  file preview in the editor and article dialog, keyboard focus after
  clearing a selection, preservation of the URL, the 3 MiB size limit, and
  the Server Action's response to a corrupt file.
- The editor captures are under `outputs/news-image-upload-review/`. These
  checks did not write an article or require a Development Blob store.

### 2026-12-04 — News and editorial workflow

- Development Chromium verified the public grid at 1440px in Thai and at
  360px in English. The review covered search with a team filter, both
  numbered pages, returning to results, the no-results state, switching
  the article language on the same URL, a working external image, absent
  and failed images, source links, and the public 404 for a draft.
- Live filters were checked in Thai on desktop and English at 360px. The
  search keeps focus after updates, waits until text composition finishes,
  and retains the latest query when an earlier response is slow. Changing
  filters resets pagination and Back restores the results and controls.
- Scrolling appended the next news batch while preserving the first 12 cards.
  Chromium covered retry after a failed request, the load-more control without
  intersection observation, and returning from an article in the second batch.
- Multi-team selection was checked in English at 1440px and in Thai at 360px.
  The review covered keyboard deselection, repeated-tag URLs, retaining the
  search query, and clearing filters with the visible outlined button.
- The configured development admin account saved a draft, received validation
  feedback for a missing translation, previewed both languages, published the
  article, and returned it to draft. The anonymous article changed from 200
  back to 404. The 360px editor fits without horizontal scrolling.
- Development captures are available under `outputs/news-qa/` for public
  pages and `outputs/news/` for the editor and preview.

### 2026-12-04 — Shared standings editor and featured season

- Authenticated Chromium at 360px Thai and 1440px English covered fixture-linked
  Thai League 1 and both ACL Elite tables. The editor retains draft changes
  between tables. Team names, ordering, numeric fields, fixture links, and rank
  markers were exercised with drafts.
- Changing the featured season to ACL Elite 2025/26 opened both groups on a bare
  public link. The old West link continued to open 2026/27. Thai League 1
  2026/27 was restored as the featured season.

### 2026-12-04 — Thai League standings editor layout

- `/admin/fantasy/standings` now opens on the editable table. The separate
  status panel became a one-line header summary. Rank groups moved below the
  table as single-row entries, and save and discard moved to a sticky bar.
  Controls use the shared `Button`, `Input` and `Select` components.
- The signed-in local admin session was checked in Chrome at 1280px in Thai
  and English. Group colors rendered in the rank column. Editing a win count
  highlighted the row, showed the out-of-order warning and enabled save.
  Sort by points kept the colors on rank positions, and discard restored the
  saved table. No standings were saved.
- The mobile layout was not rendered: the admin route forbids framing and
  the Chrome window was not resized. Save, conflict and server-error states
  were not exercised.

### 2026-11-30 — Thai and English line wrapping

- Local Chrome at 360px and 1280px confirmed that the Team transfer deduction
  label, warning, and player-name display label fit on one line in both
  languages. The display selector stacks under its label on narrow screens.
- The signed-out Home and Team sign-in choices and legal link labels fit on
  one line each at 360px in both languages. The unsubscribe confirmation
  retains its explicit Thai and English copy regardless of interface language.
- At 360px and 1280px, the checked Rules table labels and Privacy and Terms
  contents links fit in both languages without document overflow. Scoring
  qualifications stay visible beside the table.
- At 360px, the four previously wrapping English Thai-football club names each
  fit on one line in the calendar. Desktop rows and the match dialog preserve
  full names. Long fallback names may still wrap to keep them readable.
- The separate Guest upgrade, completed OTP, valid unsubscribe submission,
  private-league invite rotation, and alternate transfer or postponed-game
  states had no fresh rendered evidence in this pass. No account or game
  data was changed for verification.

### 2026-11-30 — Thai football bulk import

- On the localhost QA database, Chromium accepted a UTF-8 JSON file and showed
  one new match, one kickoff update with before-and-after values, and one
  duplicate. The confirmation dialog showed the same counts and cancellation
  returned to the review.
- Malformed pasted JSON showed a validation error. A typed field error
  identified its JSON field and disabled confirmation. The English review
  fit a 360px viewport.
- A rollback-only database transaction verified new and updated matches,
  duplicate skipping, audit entries, and rejection of a stale preview.

### 2026-11-29 — Thai football admin workbench

- `/admin/fantasy/thai-football` moved to the shared list-and-editor workbench
  with month steps, a date-grouped list (kickoff, score, status), and a sticky
  editor ordered teams → date/status → result → competition details with a
  pinned save bar.
- The local password-admin session was checked in Chromium at 1440px Thai and
  English and at 360px Thai, using seeded November 2026 data. Selecting a row
  highlighted it and loaded the match. An unsaved edit triggered the
  leave-page guard when another row was clicked, and leaving discarded the
  edit. At 360px the document did not overflow, status moved under the
  fixture, and a selected match scrolled the stacked editor into view.
- Wrapping the route in `AdminLocalized` fixed untranslated English labels.
  Deferring the country list until hydration removed a server/browser
  option-order hydration mismatch.
- Saves, server errors, revision conflicts and the empty-month state were not
  exercised; no match data was changed.

### 2026-11-29 — Thai football calendar

- Chromium verified the seeded calendar in Thai at 1440px and in English at
  360px. Both navigation labels, localised match dates, Thai League 2 and
  AFC competition names, club colours, and the Japan flag rendered in
  the shared fixture layout. Neither width had document overflow.
- The Thai picker jumped from November 2569 to January 2570, showed the empty
  state, and moved back to December 2569 using the previous-month arrow.
  The English picker preserved its month and Gregorian year at 360px.
- The Vissel Kobe–Ratchaburi dialog showed round, Bangkok kickoff, venue and
  a source link, and Escape returned focus to the match. Pattani–Nongbua's
  play-off second leg showed its 2–1 score and 5–4 shootout separately.

### 2026-11-28 — Password admin entry

- Checked the Thai and English login form in Chrome on localhost. A direct
  unauthenticated admin URL redirected to the form, a wrong password was rejected,
  and the password session could navigate to the standings and audit pages.
- Password entry showed an exit button and omitted the player-mode link on the
  desktop sidebar and 360 px drawer. The account-based admin retained its
  player-mode link. After exit, a direct admin URL required sign-in again.
- A standings save on the isolated QA database recorded the dedicated password
  actor in the audit trail. A second save restored the original table order.
  Email delivery and Gameweek lifecycle mutations were excluded from this pass.

### 2026-11-28 — Signed-out navigation and competition browsing

- Chromium at 1440px in Thai and 360px in English opened `/fixtures` from
  Home, switched Gameweeks, and opened a finished-match dialog from a public
  HTTP 200 response. `/standings` rendered the Thai League table from the same
  sidebar or drawer.
- Team, Points, and Leagues each opened the three configured sign-in choices
  and legal links in place. The sidebar and drawer had no manager menu. The
  sign-in panel fit both viewports without document overflow.
- The local HTTP SEO check covered both Home languages and the 308 from the
  old season fixtures URL. This pass covered signed-out browsing and the Email
  form, without creating an account, submitting OTP, or completing Google sign-in.

### 2026-11-23 — Fixture match detail dialog

- In-app browser at 800px in Thai on the development database: Gameweek 1
  finished rows showed the score in a tappable pill and opened the shared
  dialog with a loading skeleton, scoreboard, date/time/venue, scorers with
  assists, cards, and the five highest Fantasy scores. Escape returned focus to
  the row.
- At 375px the dialog filled the screen. English mode on a 0–0 result showed
  the no-goals state, cards, and English labels; no console errors. Signed-out
  requests to the detail route returned 401 and unknown fixtures 404. The
  public season fixtures page keeps non-interactive rows.

### 2026-11-22 — Team player search suggestions

- Local Chrome at 467px in Thai showed the typed query followed by ten names
  for a broad match and only the typed query when no players matched. Mouse
  and keyboard selection filled the field, Escape dismissed the suggestions,
  and Clear emptied the field.
- At 850px in English, a Thai query returned English player names aligned to
  the search field. The chosen name persisted after closing and reopening the
  filter dialog. The 1440px inline search retained its text field behavior.

### 2026-11-21 — Admin workspace UX pass

- **Scope:** all `/admin/fantasy` routes. Shared changes: written status
  badges with consistent tones, styled native selects that match URL selects,
  right-aligned numeric columns, numbered pagination, back links, team
  Squad/Points tabs, inline link pending hints, and save confirmations that
  list only changed fields as before → after with the reason.
- **Routes:** Overview leads with pending Gameweek tasks, deadline countdown,
  readiness counts and an out-of-order provisional warning before grouped
  participation metrics. Gameweek shows the lifecycle stepper, why lock/final
  is unavailable, an early-lock warning and finished-without-stats checks.
  Player data replaces the 651-option player select with a filtered, paginated
  table and a sticky editor that owns the effective Gameweek. Matches shows
  the score and a home/away roster with saved stats and points; the grouped
  stat editor warns on unfinished fixtures. Audit labels every recorded action,
  names fixtures and players, shows changed allowlisted fields only and groups
  consecutive entries from one operation. Reminders orders audience, review,
  optional test and send as numbered steps behind a prominent environment
  banner. The best-team navigation label now matches its page title.
- **Rendered evidence:** local Chrome on the development database
  (`ep-frosty-sun` endpoint) at 1280px in Thai and English: Overview with a
  passed-deadline open GW3, final GW2 and open GW3 Gameweek states, Matches
  roster and editor, Player search and selection, Audit grouping and
  reschedule diffs, Participants sorting columns, team Squad/Points tabs and
  Reminders with an empty audience. A stat confirmation was opened and
  cancelled to verify the 90 → 85 diff; nothing was saved. No console errors.
- **Exclusions:** Mobile and tablet widths were not rendered (the Chrome
  window could not be resized); the narrow-layout rules were inspected in
  source only. Lock, finalize, stat/classification saves, snapshot creation,
  test or batch sends, and failure states were not exercised. Admin maturity
  remains `In progress`.

### 2026-10-26 — Two player tiers and five Level 1 places

- **Scope:** Team and Player Market use two tiers, an exact Level 1/2 filter,
  and five circles with a screen-reader-only count and visible overflow warning. Rules explains that
  Level 1 is optional and Level 2 may fill all 15 places. Admin classification
  options follow the selected Gameweek's version; adoption and lock-time tier
  normalization have named audit actions and allowlisted before/after fields.
- **Rendered evidence:** the existing local Guest team showed `3/5` with only
  Level 1/2 badges. Desktop Thai and 360px English Team views were inspected;
  market filters returned only the selected tier in both language modes.
  The public Rules section rendered the 5/15 cumulative table and the
  all-Level-2 explanation in Thai and English. DOM measurements at 360px
  reported document scroll width equal to client width. Language, filters and
  viewport overrides were restored after the check. The owner then requested
  circles without a visible numeric label; both quota summaries were changed
  back to `sr-only` and reviewed in source/diff. No mock or debug route was
  introduced.
- **Data verification:** migration `0023` was applied only to confirmed Neon
  development `br-broad-recipe-azz9hbkx`. GW1–2 retain `four-tier-v1`; open GW3
  and planned weeks use `two-tier-v1`. Before/after counts and hashes match for
  11 protected tables, including 600 selections, 9,000 selection-player rows,
  601 revisions, tier/ranking history, pools, optimal teams, scores and standings.
- **Integration:** `db:verify:tiers` used real fresh candidate reads to save five
  Level 1 players, reject six, restore a legacy baseline without altering its
  original revision, lock, score and carry over to the following Gameweek.
  The complete transaction rolled back and its database fingerprint matched.
- **Checks:** 147 Fantasy tests, 12 email tests, 19 release tests, five
  localization tests, TypeScript, ESLint, repository formatting and production
  build passed. The React checklist found no new hook, serialization or
  accessibility issue in the affected components.
- **Limits:** the development fixture's open deadline is already past, so
  browser checks covered the read-only state; editable saves and lifecycle
  changes were tested inside the rollback transaction. Authenticated admin
  rendering was not exercised with this Guest session. The broad
  `db:verify:fantasy` command still reports pre-existing optimal-team issues
  (`scored_gameweeks_missing_result=1`, `mismatched_statuses=1`); the matching
  hashes show those result rows were unchanged. On 2026-10-26, explicit owner
  approval authorized reconciling migration `0023`'s development journal
  checksum from CRLF to canonical LF. Exactly one metadata row changed, with
  audit `6cf84a88-7530-4590-9aa8-e49448e6a444`. Migration identity, timestamp,
  SQL, schema and the hashes of 15 protected Fantasy tables were unchanged.
  Guarded migration verification passed: 24 applied, zero pending. Production
  deployment and migration remain pending.

### 2026-10-09 Points transfer deduction

- Local Chrome on `/points?gw=3` displayed the red outlined deduction notice
  above the pitch in Thai and English, on the normal desktop viewport and at
  360px. The narrow English view had no document-level horizontal overflow.
- The owner-requested development simulation replaced six players against four
  free transfers for the selected team, producing an eight-point deduction.
  The valid squad, new transfer revision, twelve affected ownership rows, and
  restoration context were saved atomically with an admin audit entry on
  `br-green-queen-az934b4e`. GW3 remains open without computed scores; the notice
  therefore reads the selection deduction while the headline score stays zero.
- GW2, with no deduction, was checked without the notice. Other deduction
  amounts and coexistence with a chip were inspected in source. No production
  data, match facts, or Gameweek lifecycle changes were made.

### 2026-10-09 Admin action pending feedback

- Local Chrome exercised the shared admin action components through a temporary,
  development-only page with delayed fake Server Actions and no email/database
  writes. Thai desktop and English 360px states covered native required-field
  validation, server-form pending/completion, double-click prevention, save
  confirmation pending/success/failure, preserved inputs after failure, and
  read-only search transition pending/completion. The narrow view had no
  document-level overflow.
- Pending buttons showed a decorative spinner, localized progress, disabled
  and busy state, plus a screen-reader status. The existing `.spin` CSS disables
  rotation under reduced motion; assistive speech and OS motion preferences
  were not manually exercised.
- Reminder test/send/snapshot/recovery buttons, match/player save forms,
  Gameweek lifecycle forms, filter submit buttons, URL selects, and error retry
  now share pending feedback. Actual email/scoring/lifecycle writes and error
  boundary retry were not exercised. Temporary QA files were removed before
  commit; admin maturity remains `In progress`.

### 2026-10-02 Reminder schema repair verification

- Local Chrome on `/admin/fantasy/reminders`, authenticated against development
  branch `br-green-queen-az934b4e` after applying migration `0022`, loaded the
  audience summary, empty recipient list, campaign lookup, and bilingual email
  preview in Thai and English without a database error.
- The campaign heading and eligibility explanation now use explicit `AdminName`
  content, matching the existing dictionary, because the compatibility boundary
  left those server-rendered strings untranslated in English.
- This covered the existing GW3 deadline-passed state. Campaign creation, live
  delivery, other audiences, mobile layouts, and missing-data simulations were
  not exercised; the admin route maturity remains `In progress`.

## Recommended audit order

### 2026-09-10 Team mobile player actions

- Local Chromium review on `/team`, using an existing populated open-GW squad,
  covered Thai and English at 390×844, narrow 360×800, landscape 667×375,
  and breakpoint checks at 767/768px and 1279/1280px. Mobile opens the spotlight;
  Tablet/Desktop still open player details directly, without horizontal overflow.
- Pitch and bench screenshots confirmed an undimmed selected token, a vertical
  icon-only action column, left placement for a right-edge token, and viewport
  clamping near the bench. Bench players expose no captaincy actions.
- Verified token/overlay cancellation, Escape, contained keyboard focus, scroll
  lock, details handoff and focus return, captain/vice-captain exchange, legal
  starter/bench swapping, removal/Undo, and focus on the resulting vacancy.
  Resizing an open spotlight into Tablet dismisses it and restores scrolling.
- Changes during verification stayed in the local unsaved draft; no team save
  or database maintenance was performed. Browser console review found no errors
  or warnings. Native iOS/Android, screen-reader speech, and deadline/pending
  simulations were not exercised; editability continues to use the existing
  Team guards.

### 2026-09-09 Private League information hierarchy

- Local Chrome on the authenticated development detail page confirmed that the
  Private League table omits its explanatory/status copy, transfer column,
  self badge, and footer notes; the owner badge remains visible. The invite
  panel exposes only the invite code and its copy action.
- The regenerated-code flow opens in the shared `product-dialog` form pattern
  with a clear cancel action and an inline error region. The private-league
  overview exposes rank and member count together rather than total points.
- Private League detail now keeps only the league name in its header, uses a
  compact standings heading, and separates invite and league-setting actions
  into adjacent cards. Invite and setting actions remain paired within their
  owning card.
- This focused Thai/English desktop pass did not re-audit Mobile/Tablet,
  sparse/dense data, or any successful mutation.

### 2026-09-05 Shared localization hydration follow-up

- Sentry `K` showed English client text (`Bench`) against Thai server text on
  Points. Shared `Localized` boundaries now preserve source copy during SSR
  and first hydration, then translate. Admin delegates to that shared guard.
- Regression tests compare opaque/lazy and resolved children for Thai and
  English and retain the missing-Provider exception as a programming error.
- Local Chrome: populated Points, Rules, and the authorized Admin overview
  loaded without application console errors; English hard reload and Thai
  switching were checked at desktop 1280px and mobile 360px. Points/Rules had
  no document overflow. The saved member preference remained English; the
  development tester does not overwrite the member's database preference.
- A temporary development-only fixture checked server-supplied English,
  device-restored Guest English, switching, protected source text, and a
  separately streamed Localized boundary. It was removed after verification.
- The previous development-only LanguageProvider/stream/module-factory errors
  did not recur during the inspected route reloads. This does not establish
  their original cause or recovery in Facebook/iOS browsers.
- A fresh local production-build process on port 3007 also loaded populated
  English Points, Rules and the authorized Admin overview without new browser
  errors after database network access was available. The temporary process
  was stopped afterward. No deployment or database preference write was made.
- Rules, email, auth, localization and observability tests, TypeScript, lint
  and build passed. Formatting passed for all changed files; the repository-wide
  check still reports pre-existing formatting in `DATA_SOURCES.md` and
  `src/app/points/player-token.tsx`, outside this change.

### 2026-09-04 Sentry hydration follow-up

- `/team`, local development Guest with an empty GW1 squad: checked Chrome at
  1280px and 360px, Thai and English, hard reload, language persistence, and the
  expanded mobile Gameweek accordion. Both server-provided deadline labels
  displayed correctly; no application console errors or horizontal overflow
  were observed. Restored the original Thai preference and viewport afterward.
- Confirmed `format-detection` disables telephone, date, email and address
  rewriting. Team deadline formatting now runs on the server rather than
  independently during browser hydration. Countdown behavior is unchanged.
- This is a mitigation for Sentry `PP-THAILEAGUE-FANTASY-7`, not a confirmed
  reproduction of its six Production events. Physical iOS Safari/Facebook
  browsers, member language hydration, populated squads and other routes were
  not re-audited in this focused pass. Keep the issue open until the deployed
  release has been checked in the affected browsers.

### Remaining audit priorities

1. **Fixtures and Leagues:** establish data-browser and ranking patterns shared
   by the remaining competition surfaces.
2. **Account surfaces:** complete member-state evidence for Profile and
   Settings, then retain Rules and Help as the reviewed reading pattern.
3. **Onboarding, Upgrade, and auth completion:** establish the complete
   authentication journey and provider-unavailable behavior.
4. **Fantasy Admin:** review last because it is role-protected, state-dense, and
   requires safe operational fixtures.

Audit one archetype at a time. Apply a complete supported batch, then run one
confirmation pass before promoting a pattern or changing a route's status.

## Shared review matrix

Every route review covers the applicable cells below. Record an exclusion when
a state is not implemented rather than inventing it.

### Content and data

- default, sparse, dense, and empty content;
- long Thai and English names and labels;
- large ranks, points, counts, and negative values;
- missing optional club, player, fixture, or supporting values; and
- narrow containers without document-level horizontal overflow.

### Feedback and availability

- loading boundary;
- local pending state;
- success feedback;
- validation error with preserved input;
- server error and retry/recovery;
- disabled reason; and
- read-only or deadline-passed behavior.

### Language and viewport

- Thai and English after reload;
- Mobile at 360px and 767px;
- Tablet at 768px and 1279px;
- Desktop at 1280px and a representative wider viewport; and
- zoom/text growth where critical content or controls could clip.

### Interaction and accessibility

- keyboard reading and focus order;
- visible focus in white and navy contexts;
- accessible names for icons and compact controls;
- dialog, sheet, popover, select, toggle, tab, and accordion behavior;
- reduced motion; and
- color-independent status and risk cues.

## Route-specific state inventory

### Team

- untouched empty draft, partial local draft, and valid saved squad;
- chargeable-transfer boundary at -12 points and blocked-save warning beyond
  the limit while the local draft remains editable;
- live free-transfer balance, transfer deduction, opening unlimited transfers,
  and an active Wildcard that preserves the banked balance;
- editable and deadline-passed/read-only Gameweek;
- no change, unsaved change, invalid squad, pending save, success, and failure;
- auto-fill available, pending, complete, unavailable, and failed;
- swap source, valid target, invalid target, player removal, per-vacancy Undo,
  replacement-cleared Undo, and vacancy;
- captain, vice-captain, bench order, chip selection, Gameweek 1 Wildcard lock;
- market empty results, owned player, reselectable removed player, and tier
  over-limit explanation; and
- unsaved-navigation warning and recovery.

### Points

- canonical and corrected URL-backed Gameweek selection;
- no saved squad, scored squad, zero summary, and large/negative totals;
- provisional and final presentation where exposed by the read model;
- normal captain, vice-captain fallback, Triple Captain, and Bench Boost;
- automatic substitution in/out and counted/uncounted bench players;
- populated and empty per-category detail; and
- selector pending, first/last disabled arrows, loading, and server error.

### Onboarding and upgrade

- Guest start and Guest-to-member upgrade;
- Email and Google enabled/disabled combinations;
- Email choice, OTP request, Turnstile unavailable/incomplete, OTP sent,
  six-digit validation, verify pending, resend/back, and failure;
- Google redirect pending and provider failure; and
- existing destination account behavior where the implemented flow exposes it.

### Fixtures and leagues

- Gameweek with fixtures and no fixtures;
- long club names, missing kickoff or venue values where supported, finished
  and future fixtures;
- populated and empty player-stat filters;
- league absent, single league, multiple leagues, dense standings, ties, large
  totals, and provisional/final labels; and
- narrow table navigation without losing row identity.

### Profile, settings, rules, and help

- Guest read-only team name and upgrade action;
- member editable team name, unchanged form, duplicate/format validation,
  pending save, success, server error, and seasonal rename limit;
- member language setting and post-reload database persistence;
- public long rules content, section navigation, and support/legal links; and
- sign-out pending/failure behavior.

### Fantasy Admin

- authorized access only; never weaken the role boundary for review;
- planned, open, provisional, and final Gameweeks;
- lock/finalize unavailable, pending, success, and failure;
- match-stat entry and correction, Fantasy assists, classification changes,
  required reason, and audit context;
- sparse and dense player/fixture data; and
- destructive or consequential confirmation with affected-record identity.

## Safe evidence collection

Prefer existing local data, local-only fixtures, component props, browser
interception, or an isolated development-only state switch. Do not mutate
historical selections, weaken authentication, change Fantasy rules, or expose a
simulation path in production to obtain a screenshot.

Before adding temporary simulation scaffolding, record the exact files and
behavior. Remove it after verification and confirm with `git diff` and targeted
searches that no mock flag, fixture override, debug query, or simulated value
remains.

## Review record template

Add a dated entry under the route when a rendered pass is completed:

```text
Date:
Route and task:
Status before -> after:
Data/auth/Gameweek state:
Language:
Viewports:
Keyboard/accessibility coverage:
Issues fixed:
Known exclusions:
Evidence location:
Verification commands:
```

Do not promote a route to Reviewed or Reference without stating the exclusions.

## Current documentation and implementation debt

### 2026-12-07 — Public home summary

- **Route and task:** `/home`; add Home as the first main navigation item and
  summarize the Fantasy deadline, current Thai League Gameweek
  fixtures, the top eight of the featured table, the next Thai football match
  day, and the three latest articles.
- **Status:** new route, In progress.
- **Data/auth/Gameweek state:** signed-out visitor on the local development
  database; no open Gameweek with a future deadline, so the hero used the
  general headline. Thai League Gameweek 11 showed all eight fixtures, the
  Thai football card showed tomorrow's four League Cup matches, and
  the featured Thai League 1 table and sample news were populated.
- **Language and viewport evidence:** Thai at 375px and 1440px, English at
  768px. Mobile stacks each match's teams beside its time or score and lists
  news as thumbnails; Tablet shows three news cards; Desktop puts fixtures and
  the table side by side. The hero holds one headline, description and action
  at every width. The drawer lists Home first and marks it active.
  No console errors.
- **Accessibility evidence:** visually hidden page heading, labelled sections,
  a captioned table with written headers, "View all" links that include the
  section name, written score/kickoff labels, and stretched news links with a
  visible card focus ring.
- **Known exclusions:** the signed-in "Manage my team" action, the open
  Gameweek deadline, empty sources, and a failed section were verified by
  source inspection only. Previews show stored scores; in-progress live scores
  remain on the fixture calendars.

### 2026-12-08 — Home live scores

- **Route and task:** `/`; the Thai League and Thai football previews overlay
  the calendars' live scores. Each card runs the shared `useLiveScores` poll
  with the admin-enabled sources, swaps a row's time for the phase badge and
  score. A later change removed the source credit from the home cards; it stays
  on the calendars. A later change also dropped the soft orange pill behind a
  live score so it matches the calendars; finished scores keep the pill.
  A stored Thai football "live" score uses the same display. Home remains In
  progress.
- **Evidence:** type check and lint. Local Chrome at 400px and 1440px with
  temporarily injected scores (67′ 2–1 and half-time 0–0) showed the badge
  above the score pill and the credit under each card; the injection was
  removed before commit. No real match was live, so provider polling during
  play was not observed.

### 2026-12-08 — Live match events

- **Route and task:** open a live row on `/`, `/fixtures` or `/thai-football`
  for reported goals and cards, with one chronological row per incident and
  the two teams aligned to their respective sides.
- **Evidence:** local Chrome showed today's live League Cup goals and cards
  on the home preview and Thai football calendar. Calendar checks at 390px in
  Thai and 1440px in English confirmed alignment and focus
  restoration. `/fixtures` used the real Gameweek schedule and intercepted
  provider responses to exercise goals, cards and empty and unavailable data.

### 2026-12-08 — Home hero for every visitor

- **Route and task:** `/`; the hero no longer varies by sign-in or Gameweek
  state. Every visitor sees "มาจัดทีมแฟนตาซีของคุณกัน" / "Build your Fantasy
  team", the same description, and one "เริ่มเล่นแฟนตาซี" / "Start playing
  Fantasy" link to `/start-fantasy`, which redirects a manager with a team to
  `/team`. The open-Gameweek headline, deadline pill and "Manage my team"
  variant were removed. Home remains In progress.
- **Evidence:** source inspection, type check, lint, and the updated
  `e2e/start-fantasy.spec.ts` assertion; local browser check of the signed-out
  hero in Thai and English.

### 2026-12-08 — League sheets and touch-sized select options

- **Route and task:** `/leagues` and every shared `Select`; Create and Join
  Private League open as Mobile bottom sheets, the Top 100 sheet slides up at
  full height, and select options grow to 44px below Desktop. Leagues remains
  In progress.
- **Evidence:** signed-in local Chrome at 401px in Thai. Before the fix, the
  Top 100 sheet slid up as a 154px loading state and jumped to 585px when
  standings arrived about 1.4s later; it now measures 585px from the first
  frame. Its orange header has 16px above and below the title. Create and
  Join measured as full-width sheets with handle, close button and stacked
  actions. The `max-desktop` option rules were present in the compiled CSS.
- **Known exclusions:** Chrome stopped painting the background window, so the
  slide-up and header were checked by measurement, not by eye. English mode,
  the on-screen keyboard and Tablet widths were not rendered.

### 2026-12-13 — Home portrait coverage

- **Route and task:** `/`; the shared rotation contains 85 portraits across
  all 16 Thai League 1 clubs. Each club has at least five players.
- **Browser evidence:** Chromium loaded and rotated the shared Blob collection
  at 360px in Thai and 1440px in English. The stadium portraits used the existing
  top-anchored crop, reduced motion held the current image, and the page had no
  horizontal overflow at either width.

### 2026-12-07 — Home player portraits

- **Route and task:** `/home`; the shared 50-image collection appears directly
  below the standings card. Home remains In progress.
- **Browser evidence:** local Chrome showed the image aligned with the table
  at 360px and 1440px. At 1280px and 360px, the gallery rotated between
  different Blob images. The desktop follow-up measured about one second
  between portraits with a 320ms fade and no playback buttons.
- **Gallery sizing follow-up:** the gallery and Thai League fixtures card
  had the same bottom edge at 1280px, 1440px, and 1920px. The gallery measured
  400px tall at 360px, 768px, and 1279px after the height was set for smaller
  screens. The bottom edges still matched at 1280px and 1440px.
- **Accessibility and language:** reduced-motion emulation kept the current
  image still. Local HTTP checks verified different first images across
  requests.
- **Known exclusions:** browser review used development. Missing-image
  recovery was inspected in the component.

### 2026-09-09 — Immediate transfer cancellation feedback

- **Route and task:** `/team`; replace the transfer-cancellation confirmation
  with immediate execution, suppress successful completion toast, and animate
  the icon-only control while the server action is pending.
- **Status:** Team remains Reference.
- **Language and viewport evidence:** existing Thai and English action and
  pending labels were retained. This localized interaction follow-up was
  verified by source and diff inspection without a fresh rendered pass.
- **Accessibility evidence:** the control keeps explicit accessible names in
  both languages, exposes `aria-busy` while pending, prevents repeat
  activation, and treats both the restore and loading icons as decorative.
- **Known exclusions:** the immediate destructive action and its pending state
  were not submitted against a persisted team in a browser. Error feedback is
  intentionally retained so a failed restore is not silent.

### 2026-09-08 — Start-of-Gameweek transfer cancellation

- **Route and task:** `/team`; expose the contextual restore action above the
  pitch, confirm its full consequences, discard an unsaved draft, and restore
  persisted selection state through the deadline-safe server flow.
- **Status:** Team remains Reference.
- **Data/auth/Gameweek state:** the local Guest rendered a complete editable
  Gameweek 2 squad with no pending revision. Removing one goalkeeper locally
  revealed the restore action; Undo restored the untouched draft afterward.
  No saved selection or historical Fantasy data was changed for evidence.
- **Language and viewport evidence:** English and Thai labels, descriptions,
  and confirmation actions rendered at desktop 1280×720 and mobile 360×800.
  The mobile dialog used stacked full-width actions, stayed within the viewport,
  and had no document-level horizontal overflow.
- **Accessibility evidence:** the restore control and both dialog actions had
  explicit accessible names, dialog focus moved to the non-destructive action,
  and no Next.js error overlay or browser console error appeared.
- **Known exclusions:** the destructive confirmation was not submitted against
  the available user's persisted team. Opening-Gameweek clearing, normal
  baseline restoration, cancelled-revision filtering, and revision conflicts
  are covered by deterministic tests and server-flow inspection.
- **Verification:** `npm run test:rules`, `npm run types`, `npm run lint`, and
  `npm run build` passed; the first sandboxed build attempt could not download
  Google Fonts, and the permitted network-enabled retry passed.

### 2026-09-07 — Private League access and invite continuity

- **Route and task:** `/leagues`, `/leagues/[id]`, `/`, `/upgrade`, and
  `/auth/complete`; make each private league row and successful create/join
  action open the full detail route where owners can see the invite code and
  management controls, and preserve an invite destination through Guest
  upgrade or member authentication.
- **Status:** Leagues remains In progress; onboarding, upgrade, and auth
  completion remain Unreviewed.
- **Data/auth/Gameweek state:** the development Guest rendered an invite CTA
  whose Sign up and Back links retained `/leagues?join=ABCD2345`. A prior
  transaction-backed service audit passed create, inspect, join, duplicate,
  owner/member permission, rename, remove, leave, and delete behavior and
  rolled back its fixtures.
- **Language and interaction evidence:** local Chrome covered Thai-to-English
  validation changes, Create cancel/reset, Join code normalization and
  cancel/reset, Overall loading, and closing Overall before a throttled request
  completed. The stale response did not reopen the dialog. In-app Browser
  accessibility inspection confirmed the Guest invite copy and preserved
  upgrade destination.
- **Issues fixed:** private league management is reachable from the overview;
  successful create/join opens the detail screen; canceled forms clear preview
  and errors; stored errors follow the current display language; stale ranking
  responses cannot reopen a closed dialog; invite destinations survive all
  supported authentication completion paths.
- **Known exclusions:** the available browser identities had no populated
  private league, so owner/member detail controls were not rendered in this
  pass. Google and Email OTP were not completed to avoid sending a real login
  or changing an account. Service tests and static route review cover those
  branches.
- **Verification:** focused browser inspection plus auth-return, auth,
  localization, and league/rules tests; TypeScript, lint, formatting, and build
  results are recorded with the implementing commit.

### 2026-09-05 — Vacancy targeting and current fixture Gameweek

- **Route and task:** `/team` preserves the selected vacant slot as the first
  compatible market destination, and no longer offers a no-op swap between two
  same-position vacancies. `/fixtures` initially opens the earliest Gameweek
  with at least one fixture that is not `finished` or `cancelled`.
- **Data/auth/Gameweek state:** the local authenticated fixture dataset rendered
  GW1 with four recorded results and four upcoming fixtures, while Fantasy GW2
  was open. The initial Fixtures selector correctly showed GW1 rather than the
  next Fantasy Gameweek. The local Team workspace rendered a complete GW2
  squad with its existing player, bench, market, and save controls.
- **Accessibility and browser evidence:** in-app Browser accessibility trees
  confirmed the initial `Gameweek 1` selector and its result/kickoff labels,
  plus the Team workspace's labelled tabs, player-detail buttons, bench, and
  disabled Save action. Neither route displayed a Next.js error overlay or
  browser console error.
- **Known exclusions:** a partial Team draft was not created in the browser to
  avoid modifying the available user's local working draft. Deterministic draft
  tests cover preferred same-position filling, fallback filling, and the
  unavailable same-position vacancy swap.
- **Verification:** `npm run test:rules`, `npm run types`, `npm run lint`, and
  `npm run build` passed. The repository-wide formatting check still reports
  pre-existing formatting in `DATA_SOURCES.md` and
  `src/app/(app)/points/player-token.tsx`; every file changed for this task is
  formatted.

### 2026-09-05 — Fixture time and result presentation

- **Route and task:** `/fixtures`; use the persisted home and away scores in
  the fixture read model, show the result when both scores are available, and
  keep the fixture-state column aligned across rows.
- **Status:** In progress → In progress.
- **Data/auth/Gameweek state:** real Guest fixture data for Gameweek 2, where
  every match is upcoming and therefore renders its kickoff time.
- **Viewports/accessibility:** Desktop browser inspection confirmed that the
  kickoff replaces `VS`, uses the former time treatment, and occupies one fixed
  60px column between aligned club-colour markers. On Mobile below 768px, the
  implementation keeps that same time-or-result value in the existing left
  fixture column while the central state is hidden. Each visible state has a
  Thai or English accessible label that identifies it as kickoff or result.
- **Known exclusions:** the inspected Gameweek did not contain a completed
  fixture, so the rendered score state awaits naturally imported results; no
  database mutation, mock, or production simulation was added for evidence.
- **Verification:** targeted Prettier check, `npm run types`, clean diff
  whitespace check, layout detector, and bounded in-app browser inspection.

### 2026-09-02 — Completed-season resilience and shared UI hardening

- **Route and task:** `/team`, `/points`, `/fixtures`, and `/leagues`; keep the
  Fantasy product readable when no Gameweek remains open or planned, preserve
  production-like data while switching League QA overlays, remove compact Team
  overflow, and localize the shared dialog close control.
- **Status:** Team and Points remain Reference; Fixtures and Leagues remain In
  progress.
- **Data/auth/Gameweek state:** real signed-in QA team on the confirmed
  development Neon branch. Gameweek 30 was rendered once as provisional and
  once as final, with no open or planned Gameweek. League populated and empty
  overlays were applied transactionally and the original Gameweek 2 final
  baseline was restored. Verification retained 200 managers, 200 teams, 600
  selections, 9,000 selection players, 400 team scores, and 200 Overall
  standings.
- **Language:** Thai completed-season and deadline-passed states were rendered.
  The generated close control in an Overall dialog exposed `ปิด` in Thai and
  `Close` in English; the Guest display preference was restored to Thai.
- **Viewports/accessibility:** Team was measured at 360px, 767px, 768px,
  1279px, and 1280px with no document-level horizontal overflow. The compact
  Gameweek trigger exposes the written completed or closed state without
  requiring expansion. Every Team mutation control was disabled in the final
  Gameweek, and the shared icon-only dialog close control retained a localized
  accessible name.
- **Issues fixed:** a missing open/planned Gameweek no longer sends Team,
  Points, Fixtures, or Leagues to the error boundary; the latest provisional or
  final Gameweek is available read-only. New post-season identities do not
  receive retroactive selections. League QA overlays no longer delete managers
  or cascade through historical teams, selections, scores, or Overall
  standings. The compact Team card no longer uses viewport-width geometry that
  exceeded its document, and generated dialog close labels are supplied by the
  active language.
- **Known exclusions:** a brand-new post-season account with no historical
  selection was not created in the browser because that would require mutating
  authentication data; nullable-selection reads and lifecycle selection are
  covered by types and pure resolver tests. Accessibility evidence used the
  browser accessibility tree and DOM state rather than a separate screen
  reader session.
- **Evidence:** bounded in-app Browser inspection against the real local routes
  and development database. QA lifecycle and League overlays were removed by
  restoring `gw2-final`; no production debug or simulation route was added.
- **Verification:** Fantasy rules, Email, Auth, TypeScript, ESLint, production
  build, Fantasy database invariants, targeted Prettier checks for every changed
  file, and responsive Browser DOM measurements passed. The repo-wide Prettier
  check still reports the pre-existing `rules/page.tsx` and `rule-content.ts`
  formatting debt outside this change.

### 2026-09-02 — Compact Team workspace scroll restoration

- **Route and task:** `/team`; preserve a manager's separate document scroll
  positions while switching between Squad and Player Market on Mobile and
  Tablet.
- **Status:** remains Reference.
- **Data/auth/Gameweek state:** real signed-in Gameweek 3 squad. Both workspace
  views were switched and scrolled locally; no squad, transfer, chip, account,
  or database state was saved.
- **Language:** Thai source labels were rendered. No user-facing copy or
  localization behavior changed.
- **Viewports/accessibility:** exercised at 360px and 768px with the visible tab
  controls. Pointer activation restored two distinct saved positions exactly
  in each viewport. At 1280px the tabs remain hidden, the two-column workspace
  remains intact, and the document has no horizontal overflow.
- **Issues fixed:** each compact workspace now records its latest window scroll
  position and restores it after the selected workspace has laid out. Compact
  workspace scroll anchoring is disabled so browser anchoring cannot offset the
  requested restoration when the two views have different heights.
- **Known exclusions:** positions live only for the mounted `/team` page and
  intentionally reset after navigation or reload. English was not toggled on
  the signed-in account because the change introduces no copy.
- **Evidence:** bounded in-app Browser interaction and DOM measurements against
  the real local `/team` route; no fixture override, simulation path, or
  database write was introduced.
- **Verification:** `npm run test:rules`, `npm run test:email`, `npm run types`,
  `npm run lint`, `npm run format:check`, and `npm run build`.

### 2026-09-01 — Sticky compact Team workspace tabs

- **Route and task:** `/team`; keep the Squad and Player Market workspace
  controls reachable after a manager scrolls past their original position on
  Mobile and Tablet.
- **Status:** remains Reference.
- **Data/auth/Gameweek state:** real signed-in Gameweek 2 squad. The Squad and
  Player Market views were switched locally; no squad, transfer, chip, account,
  or database state was saved.
- **Language:** Thai source labels were rendered. The existing English
  translations and localization path are unchanged; no new user-facing copy
  was introduced.
- **Viewports/accessibility:** rendered at 360px and 768px, with DOM checks at
  767px, 1279px, and 1280px. In compact modes the tabs remain exactly below the
  66px Top bar while scrolling, retain their selected state, and keep a visible
  keyboard focus outline. At 1280px the tabs remain hidden and the Desktop
  workspace is unchanged.
- **Issues fixed:** the compact workspace tabs now use their Tabs root as the
  sticky containing element, avoiding the self-bounded behavior of applying
  sticky positioning to the nested tab list. The sticky surface uses the page
  canvas color so scrolled content does not show through behind it.
- **Known exclusions:** no deadline-passed state was manufactured because the
  navigation control is independent of editability. English was not toggled on
  the signed-in account to avoid changing its persisted preference for a
  copy-neutral layout change.
- **Evidence:** bounded in-app Browser screenshots and DOM measurements against
  the real local `/team` route; no fixture override, simulation path, or
  database write was introduced.
- **Verification:** `npm run test:rules`, `npm run test:email`, `npm run
test:auth`, `npm run types`, `npm run lint`, `npm run format:check`, and `npm
run build`.

### 2026-09-01 — Per-vacancy player-removal Undo

- **Route and task:** `/team`; let a manager reverse an accidental player
  removal from an individual vacant squad slot.
- **Status:** remains Reference.
- **Data/auth/Gameweek state:** real Guest session with an editable, saved
  Gameweek 2 squad. Removal was exercised from the pitch, Player Market, and
  player-detail dialog. Two simultaneous vacancies retained independent Undo
  actions. Undo restored an immediately removed captain, followed a vacancy
  moved from the starting lineup to the bench, and disappeared when the
  vacancy was filled by a replacement. No selection was saved.
- **Language:** Thai and English accessible names and tooltips were rendered.
  The Guest display preference was restored to Thai after review.
- **Viewports/accessibility:** default 1280px Desktop and 360px Mobile. The
  icon-only Undo control has a player-specific accessible name and sits to the
  right of Swap on the same horizontal line. On Mobile the action bounds shared
  the same top coordinate, and the 352px document fit within the 360px viewport
  without horizontal overflow.
- **Issues fixed:** removal history is local and keyed by vacancy. It survives
  lineup swaps, preserves later lineup and captaincy edits, restores captain or
  vice-captain only when the role remains free, and is pruned when a replacement
  fills the vacancy or the removed player returns elsewhere.
- **Known exclusions:** deadline-passed/read-only rendering was not manufactured
  in the real session; the existing disabled-action contract applies to Undo.
  Restoration and pruning edge cases are covered by pure draft tests.
- **Evidence:** bounded in-app Browser DOM inspection against the real Guest
  session; no mock, fixture override, debug path, or database write was used.
- **Verification:** `npm run test:rules`, `npm run test:email`, `npm run types`,
  `npm run lint`, `npm run format:check`, and `npm run build`.

### 2026-09-01 — Chargeable-transfer confirmation cap

- **Route and task:** `/team`; cap a manager at three transfers beyond the free
  allowance, while preserving an editable over-limit draft and its actual
  hypothetical deduction.
- **Status:** remains Reference.
- **Data/auth/Gameweek state:** real Guest session with a valid saved Gameweek
  2 squad and four free transfers. Eight valid local replacements progressed
  through 4, 3, 2, 1, and 0 free transfers, then -4, -8, -12, and -16 points.
  At -12 the warning was absent and Save Team remained enabled. At -16 the
  standard squad-validation alert appeared and Save Team was disabled. Enabling
  Wildcard removed the warning, showed the unlimited state, and re-enabled Save
  Team. No selection was saved.
- **Language:** the boundary, badge, warning, and disabled control were rendered
  in Thai and English. The Guest display preference was restored to Thai after
  review.
- **Viewports/accessibility:** default 1280px Desktop and 360px Mobile. The
  warning remained a visible `role="alert"`, the disabled Save Team state was
  exposed semantically, and the Mobile document measured 352px wide within a
  360px viewport without horizontal overflow. The red -16 badge retained
  11px, weight 400 text, so the deduction is not bold.
- **Issues fixed:** client and server now share the same transfer baseline and
  paid-transfer calculation. The first complete saved squad establishes the
  baseline for later revisions, while direct Server Action and Gameweek-lock
  paths enforce the cap independently of client state.
- **Known exclusions:** the real session was Gameweek 2 with an existing complete
  baseline. Gameweek 1 and first-complete-squad exemptions are covered by pure
  rules tests rather than manufactured live data.
- **Evidence:** bounded in-app Browser DOM and screenshot inspection against the
  real Guest session; all over-limit changes remained local and no selection
  write, mock, fixture override, or debug path was used.
- **Verification:** `npm run test:rules`, `npm run types`, `npm run lint`,
  `npm run format:check`, and `npm run build`.

### 2026-09-01 — Live transfer preview

- **Route and task:** `/team`; make the Player Market's free-transfer figure
  reflect the current net squad change before a manager saves.
- **Status:** remains Reference.
- **Data/auth/Gameweek state:** real Guest session with a valid saved Gameweek
  2 squad and four available transfers. Removing one goalkeeper in the local
  draft immediately changed the displayed balance from 4 to 3 and showed one
  net transfer with no deduction. Selecting Wildcard locally showed unlimited
  transfers and its written preservation/deduction explanation. No selection
  was saved or otherwise mutated during review.
- **Language:** Thai source copy was rendered. The matching English dictionary
  entries cover the remaining balance, opening unlimited state, Wildcard, and
  deduction preview; the Guest display preference was restored to Thai after
  the bounded settings check.
- **Viewports/accessibility:** default Desktop and 360px Mobile market views;
  the Mobile document width and scroll width both measured 345px. The preview
  is a written `status` update, so its meaning does not depend on color.
- **Issues fixed:** the label now means the actual remaining free transfers,
  counts net differences from the Gameweek baseline across saved revisions,
  and states the prospective deduction before confirmation.
- **Known exclusions:** the Gameweek 1 opening state was not manufactured in the
  real session; rules tests cover the opening Gameweek behavior. The later
  chargeable-transfer-cap review above supplies rendered overage evidence.
- **Evidence:** bounded in-app Browser DOM and screenshot inspection; no mock,
  fixture override, debug path, or database write was introduced.
- **Verification:** `npm run test:rules`, `npm run types`, `npm run lint`,
  `npm run format:check`, and `npm run build`.

### 2026-09-01 — Persisted Overall Top 100

- **Route and task:** `/leagues`; replace request-time Overall aggregation and
  pagination with persisted current ranks and a single Top 100 dialog.
- **Status:** remains In progress.
- **Data/auth/Gameweek state:** confirmed development Neon branch, 22 Overall
  members, open Gameweek 1, and no provisional/final scoring state. The backfill
  correctly produced no rank rows, so the real reachable state is “รออัปเดตอันดับ”.
- **Language:** Thai source copy and English dictionary cover the waiting card,
  Top 100 title, and no-updated-rank dialog state; both modes were rendered and
  the Guest device preference was restored to Thai after review.
- **Viewports/accessibility:** default Desktop and 360×800 Mobile; the dialog
  remains constrained on Desktop, becomes a full-height Mobile surface, keeps a
  named close control and status message, and produces no document overflow.
- **Issues fixed:** Overall overview/detail reads no longer aggregate or sort all
  season scores. The card reads the current team's stored row, the dialog reads
  only indexed ranks 1–100, pagination is removed from Overall, and the own-rank
  badge/callout remains outside the dialog. Private League pagination is unchanged.
- **Known exclusions:** a populated Top 100, a current team below rank 100, and
  provisional/final rank refresh were not rendered because Gameweek 1 is still
  open and no scoring or account data was manufactured.
- **Evidence:** bounded in-app Browser DOM and screenshot inspection of the real
  waiting card and empty Top 100 dialog in Thai/English; the URL remained
  `/leagues` while opening the dialog and no page-level pagination was present.
- **Verification:** rule tests, schema generation/migration, League backfill,
  Fantasy database invariants, and responsive Browser measurements.

### 2026-09-01 — Team name as the sole public identity

- **Route and task:** shared shell, `/profile`, and `/leagues`; remove the
  redundant manager display name and use the season team name everywhere the
  Fantasy identity is public.
- **Status:** Profile and Leagues remain In progress; this pass adds complete
  Guest/read-only identity evidence without claiming member mutation coverage.
- **Data/auth/Gameweek state:** real Guest session on the confirmed Neon branch,
  22 preserved manager/team histories, 22 unique seasonal team names, automatic
  Overall membership, and an open Gameweek 1. No account, selection, or score
  fixture was manufactured.
- **Language:** Thai and English after changing the real Guest device
  preference, restored to Thai after review. User-provided team names remain
  outside dictionary replacement.
- **Viewports:** 1440px Desktop, 768px Tablet, and 360px Mobile; Profile, shell,
  drawer, account popover, and Overall standings had no document-level overflow.
- **Keyboard/accessibility:** semantic Profile regions, read-only Guest state,
  named shell/drawer controls, team-only row headers, written current-team badge,
  and translated standings-dialog labels reviewed.
- **Issues fixed:** duplicate public manager/team names, manager cooldown state,
  repeated Guest identity in the account popover, manager names in standings,
  and a portal localization gap that left the standings dialog in Thai while
  the rest of the route displayed English.
- **Known exclusions:** member rename success, duplicate-name rejection,
  exhausted three-change limit, and server/network error UI were not rendered
  because the available Browser identity is a Guest and no production mock or
  database mutation was introduced for visual evidence. Server validation, the
  case-insensitive unique database index, transaction locking, and database
  verification cover these paths pending member evidence.
- **Evidence:** bounded in-app Browser inspection during the 2026-09-01
  implementation task; no mock, fixture override, or simulation route was added.
- **Verification:** migration `0012_thick_silver_fox` on the confirmed Neon
  branch, `npm run db:verify:fantasy`, Thai/English DOM snapshots, responsive
  overflow measurements, and the complete project checks listed in the final
  implementation handoff.

### 2026-09-01 — Fixtures-only data browser

- **Route and task:** `/fixtures`; remove the player-statistics workspace and
  make fixtures the route's only task, with the shared navigation label reduced
  to Fixtures/โปรแกรม.
- **Status:** In progress → In progress.
- **Data/auth/Gameweek state:** real Guest session and imported development
  fixtures; Gameweek 2 rendered eight fixtures with no simulated state.
- **Language:** Thai and English after changing and restoring the persisted
  Guest preference.
- **Viewports:** default Desktop and 360px Mobile rendered without
  document-level horizontal overflow.
- **Keyboard/accessibility:** the semantic page heading, shared Gameweek
  selector, named navigation links, fixture articles, and club-colour labels
  remain present; the removed tab interface leaves no unreachable controls.
- **Issues fixed:** the Stats route-within-a-route, player filters, rankings,
  source panels, and Stats unlock state were removed. `/fixtures` now sends only
  fixture, matchweek, and current-Gameweek fields into its Client Component.
  Desktop sidebar and compact drawer both use the single Fixtures/โปรแกรม label.
- **Known exclusions:** the existing no-fixture empty state was not manufactured
  for evidence; it remains implemented for naturally empty Gameweeks.
- **Evidence:** bounded in-app Browser inspection against the real development
  database; DOM checks found no Stats text or tab roles, both inspected widths
  matched their document widths, and the console reported no warnings or errors.
- **Verification:** `npm run test:rules`, `npm run test:email`, `npm run types`,
  `npm run lint`, `npm run format:check`, and `npm run build`.

### 2026-09-01 — Fixtures current-Gameweek browsing

- **Route and task:** `/fixtures`; start fixture browsing at the current
  Gameweek and keep previous/next selection local to the page instead of
  navigating with a `week` query parameter.
- **Status:** In progress → In progress.
- **Data/auth/Gameweek state:** real Guest session and imported development
  fixtures; the open current Gameweek was GW1, with eight fixtures rendered in
  each inspected Gameweek.
- **Language:** English rendered in the persisted Guest preference. No source
  copy or translation entry changed; the existing Thai coverage remains
  applicable to the unchanged selector labels and fixture content.
- **Viewports:** default Desktop and 360px Mobile rendered. The selector and
  fixture list retained their existing responsive composition, and the Mobile
  document width matched its client width without horizontal overflow.
- **Keyboard/accessibility:** the shared selector retained named previous/next
  buttons, its disabled first-Gameweek state, and the written current Gameweek.
- **Issues fixed:** `/fixtures` now defaults to `currentGameweek`, falls back to
  the first imported matchweek when necessary, and changes Gameweeks entirely
  in Client Component state. Repeated previous/next interactions left the URL
  at `/fixtures`, updated the fixture rows immediately, and produced no new
  request in the development server log.
- **Known exclusions:** a missing current Gameweek and a Gameweek with no
  fixtures were not manufactured for rendered evidence; the implemented
  fallback and existing empty state cover those paths pending natural data.
- **Evidence:** bounded in-app Browser inspection against an isolated clean
  development copy using the real development database; no mock, simulation
  route, or production behavior was added.
- **Verification:** `npm run test:rules`, `npm run test:email`, `npm run types`,
  `npm run lint`, production build, targeted Prettier check, Desktop/Mobile DOM
  inspection, URL observation, and development-server request logs.

### 2026-08-31 — Fixtures and player statistics

- **Route and task:** `/fixtures`; remove simulated statistics and kickoff
  values, separate official football facts from Fantasy-derived points, and
  harden the responsive data browser.
- **Status:** Unreviewed → In progress.
- **Data/auth/Gameweek state:** real Guest session, 240 imported fixtures, 24
  official TBC kickoffs, 494 registered players, and the real preseason state
  of zero official/Fantasy player-stat rows.
- **Language:** Thai and English after changing the persisted Profile setting.
- **Viewports:** default desktop and 360px mobile rendered; URL-backed Fantasy
  and match-stat tabs and the current-season empty states were verified.
- **Keyboard/accessibility:** semantic tabs, source note, status message,
  headings, named controls, and language selection by radio control reviewed.
- **Issues fixed:** hard-coded leader values, zero-value pseudo-ranking,
  incorrect form denominator, local-only filter state, mobile horizontal stats
  rows, missing source/provenance copy, simulated TBC kickoff overrides,
  duplicated page framing/season label, and a prematurely reachable Stats tab.
  The Stats tab now stays disabled until the actual current Gameweek is beyond
  Gameweek 1; mobile fixture rows put the kickoff time beside two stacked team
  names. The Fixtures/Stats tabs are centered and separated from the Gameweek
  panel at every supported width instead of overlapping its border. On compact
  screens, a kickoff is vertically centered beside the two clubs and each club
  retains its color marker; the Tablet fixture list now fits without a
  horizontal scrollbar.
- **Known exclusions:** populated official and Fantasy tables, ties, dense
  filters, and large values were not rendered because neither live dataset has
  begun and no production mock path was added. Pure rules cover form, DNP,
  source identity matching, and transferred-player aggregation pending live
  populated evidence.
- **Evidence:** bounded in-app Browser inspection in the 2026-08-31
  implementation task; no mock or simulation route was added.
- **Verification:** `npm run test:rules`, `npm run types`,
  `npm run db:verify:competition`, `npm run db:verify:player-stats`, official
  importer preview, Thai/English DOM snapshots, and desktop/mobile screenshots.

### 2026-08-31 — League overview and Overall detail

- **Route and task:** `/leagues` and `/leagues/[leagueId]`; replace demo
  standings with real Overall/Private League UI and owner/member controls.
- **Status:** Unreviewed → In progress.
- **Data/auth/Gameweek state:** real Guest session, automatic Overall membership,
  22 real/historical Guest teams, provisional Gameweek 1, and no Private League.
- **Language:** Thai and English after changing the persisted Profile setting.
- **Viewports:** 360, 767, 768, 1279, 1280, and 1440px; no document or standings
  overflow after the responsive table correction.
- **Keyboard/accessibility:** semantic headings/table/row headers, skip link,
  mobile drawer keyboard/pointer operation, written status, named compact
  controls, dialog primitives, and reduced-motion rule reviewed.
- **Issues fixed:** guest/private hierarchy, real empty state, English coverage
  inside Client Components, user-name localization escape, 768/1280 table
  clipping, mobile metric visibility, and provisional-score explanation.
  The overview now leads with a rank-only Overall card labelled “อันดับทั้งหมด”
  / “Overall ranking” with a 32px rank; both Overall and Private League list
  entries open a focused standings dialog instead of navigating away. The
  Overall dialog now limits its table to rank, team identity, and total, plus
  a later persisted Top 100 contract without pagination. The Private section
  retains a concise bilingual empty
  message without adding a second empty-state action. Create/Join dialogs use a
  clean footer, orange labels, and field-level errors; invalid league names can
  be submitted for validation without disabling the primary action. The empty
  Private League message is a full-width centered surface, while member Join
  and Create actions form equal-width touch targets beneath the section heading
  on Mobile and Tablet. Product dialogs and confirmation dialogs become
  edge-to-edge, safe-area-aware full-screen surfaces on Mobile; Tablet and
  Desktop retain the constrained modal layout. The Mobile flow keeps form
  controls at their intrinsic touch height with actions anchored below the
  task, while standings reserve every remaining viewport row for the scrollable
  table. Create, Join, Overall, and player-detail dialogs were rechecked after
  the shared layout correction.
- **Known exclusions:** successful create, preview/join, rename, invite rotate,
  remove, leave, delete, 100-member pagination, server mutation errors, and
  final-score UI were not rendered to avoid mutating the signed-in development
  account or manufacturing data. Server authorization, transaction limits,
  database invariants, TypeScript, lint, and rule tests cover the implementation
  pending that evidence.
- **Evidence:** bounded in-app Browser captures for Guest/responsive states and
  signed-in Chrome captures for the non-mutating create-validation state in the
  2026-08-31 implementation task; no mock or simulation route was added.
- **Verification:** `npm run test:rules`, `npm run types`, `npm run lint`,
  `npm run db:verify:fantasy`, responsive Browser measurements, Thai/English
  rendered snapshots. The rank dialog, disabled-first-Gameweek Stats tab, and
  stacked mobile fixtures were rechecked in the in-app Browser. Mobile dialog
  evidence covers 320px and 767px, with constrained modal regression checks at
  768px and 1280px.

### 2026-08-31 — Account surfaces and public guidance

- **Route and task:** `/profile`, `/settings`, `/rules`, and `/help`; separate
  identity, preference, rules, and support tasks behind one manager menu and
  remove the floating development language control.
- **Status:** Profile/Settings Unreviewed → In progress; Rules/Help Unreviewed →
  Reviewed.
- **Data/auth/Gameweek state:** real Guest session and persisted Guest manager,
  team, and Overall membership; member actions were reviewed against fresh
  locked database state without manufacturing a member UI fixture.
- **Language:** Thai and English, including Guest device persistence and return
  to Thai after review. Member preference is database-backed by a forward
  migration and Server Action.
- **Viewports:** 1440px Desktop, 768px Tablet, and 360px Mobile rendered; no
  document-level horizontal overflow on Profile, Settings, or Rules.
- **Keyboard/accessibility:** one semantic manager-menu trigger, Desktop
  popover shared by Desktop, Tablet, and Mobile, native language radios,
  headings, regions, contents navigation, accordion FAQ, focus treatment, and
  written persistence status reviewed.
- **Issues fixed:** unrelated hash-linked Profile sections, duplicate language
  controls, simulated notification/crest controls, duplicated rule constants,
  missing public help path, Guest edit affordances, non-atomic name writes, and
  the visually inconsistent inline manager menu at Tablet/Mobile widths. The
  compact drawer now keeps the manager trigger at full width so its Desktop
  popover has a stable, readable anchor at every compact breakpoint.
- **Known exclusions:** member rename success/error/rate-limit UI, member
  language reload, and sign-out failure were not rendered because the available
  Browser identity is a Guest and no production mock path was added.
- **Evidence:** Desktop and Mobile in-app Browser captures under the task's
  `profile-build` evidence directory; no mock, fixture override, or demo route
  was added.
- **Verification:** `npm run test:auth`, `npm run test:rules`, `npm run
test:email`, `npm run types`, `npm run lint`, `npm run format:check`, `npm run
build`, migration on the confirmed Neon development branch, responsive DOM
  and overflow inspection.

### 2026-09-01 — Simplified account surfaces and manager trigger

- **Route and task:** shared shell, `/profile`, `/settings`, `/upgrade`, and
  `/rules`; simplify account tasks into focused cards, reduce page-header copy,
  and pair the team name with a person icon in the manager trigger.
- **Status:** Profile and Settings remain In progress, Rules remains Reviewed,
  and Upgrade remains Unreviewed pending a rendered Guest/provider pass.
- **Data/auth state:** the available development session resolved as a member.
  Client-side invalid-name feedback was exercised without submitting a rename;
  the language preference was changed for bilingual review and restored to Thai.
- **Language:** Thai and English rendered on Profile, Settings, the manager
  drawer, and Rules. Team names and private email values remained outside
  dictionary replacement.
- **Viewports/accessibility:** 1440px Desktop, 1279px and 768px Tablet, and
  360px Mobile; no document-level horizontal overflow. Headings, labelled
  regions/forms, native language radios, invalid-field association, live
  feedback, disabled actions, keyboard focus, and the person icon in both the
  sidebar and drawer were inspected.
- **Issues fixed:** redundant page descriptions and account badges, nested
  Profile groupings, pre-submit-only browser validation, stale rename-count
  context after save, the avatar/manager-label treatment, the Upgrade split
  hero, and the visible Rules contents label. A legacy compact selector that
  hid the new person icon in the drawer was found and corrected during the
  bounded review.
- **Known exclusions:** the Guest-only Profile upgrade card and Upgrade provider
  choices could not be rendered because `/upgrade` redirects the available
  member session to Profile. Successful/duplicate/exhausted rename states were
  not submitted to avoid consuming or mutating real team-name state. Provider
  availability and Server Action behavior remain covered by implementation,
  types, and production build pending natural Guest evidence.
- **Evidence:** bounded in-app Browser DOM, responsive measurement, interaction,
  and screenshot inspection; no mock route, fixture override, debug flag, or
  simulation code was introduced.
- **Verification:** complete project checks: `npm run test:rules`,
  `npm run test:email`, `npm run test:auth`, `npm run types`, `npm run lint`,
  `npm run format:check`, and `npm run build`.

### 2026-09-02 — Rules reading-density refinement

- **Route and task:** `/rules`; remove the doubled top spacing before the first
  Rules section while preserving the card's reading inset and every subsequent
  section rhythm.
- **Evidence:** in-app Browser computed-style inspection at 1440px and 360px.
  The first heading now starts 28px from the card edge on Desktop and 20px on
  Mobile, with no document-level horizontal overflow.
- **Verification:** layout detector returned no findings; formatting, lint,
  types, and production build checks follow this refinement.

### 2026-09-02 — Rules scope refinement

- **Route and task:** `/rules`; remove the Postponed Matches & Rankings topic
  from both the contents navigation and the rendered reading flow without
  changing the shared executable rules.
- **Evidence:** in-app Browser rendered Thai and English at 1440px, plus Thai
  at 360px. Both the contents list and article now contain five matching
  sections, with no document-level horizontal overflow. The persisted language
  preference was restored to Thai after review.
- **Verification:** formatting, lint, types, and production build checks follow
  this refinement.

### 2026-09-02 — Account copy and Guest league refinement

- **Route and task:** `/profile`, `/settings`, `/leagues`, and `/rules`; make
  account cards consistent in width, simplify language labels, refine rename
  guidance, and reduce Guest and rules surfaces to their essential actions.
- **Data/auth state:** the available development session resolved as a member.
  No fixture, mock route, or account-state override was introduced.
- **Language and responsive evidence:** Thai and English were rendered and the
  persisted setting was restored to Thai. At 360px, the language labels remain
  readable and Profile has no document-level horizontal overflow. Desktop
  computed widths confirm both Profile and Settings cards are 760px; the rename
  helper is 12px with the same 12px inset as the text input.
- **Accessibility:** native labelled language radios remain intact; Settings
  removes only the redundant persistence copy. Profile retains labelled regions
  and the team-name help association.
- **Issues fixed:** language labels now show only `ไทย` and `English`; the
  redundant Settings persistence copy and Rules source card are removed. Guest
  messaging now explains account benefits, and the Guest Private League state
  no longer presents a duplicate sign-up button.
- **Known exclusions:** Guest-only Profile and Private League states could not
  be rendered with the available member session; their conditional copy and
  action removal were source-reviewed. Name-save success, duplicate, and limit
  states were not submitted to avoid mutating the real team-name state.
- **Verification:** in-app Browser DOM and computed-style inspection at Desktop
  and 360px; Thai/English rendered checks; followed by project type, lint,
  formatting, and production-build checks.

### 2026-09-03 — Auto-fill rule explanation

- **Route and task:** `/rules`; document the tier-first auto-fill behavior,
  likely first-choice goalkeeper preference, foreign-player target, and removal
  of projected points and overall rank from selection.
- **Language and responsive evidence:** Thai and English rendered in the in-app
  Browser at the normal Desktop viewport and 360px Mobile. The additional list
  item wraps within the existing reading card without clipping; measured
  document width equals client width at both sizes. The Guest preference was
  restored to Thai after review.
- **Accessibility:** the explanation remains a semantic list item under Squad
  selection with no new control, focus target, or color-dependent meaning.
- **Known exclusions:** no authenticated member preference or altered Fantasy
  lifecycle state was required because the rule content is shared and static.
- **Verification:** targeted responsive rendered inspection in Thai and
  English, followed by Fantasy tests, types, lint, formatting, and production
  build checks.

### 2026-09-03 — Auto-fill captaincy priority explanation

- **Route and task:** `/rules`; document that auto-fill preserves valid
  captaincy, fills only a missing role, and orders candidates by tier before
  forward, midfielder, defender, and goalkeeper preference.
- **Language and responsive evidence:** Thai and English rendered in the in-app
  Browser at the normal Desktop viewport and 360px Mobile. The additional
  sentence wraps inside the existing Squad selection card without clipping;
  Mobile document and client widths both measured 345px. The Guest preference
  and viewport were restored to Thai and Desktop after review.
- **Accessibility:** the explanation remains a semantic list item with no new
  control, focus target, or color-dependent meaning.
- **Known exclusions:** no authenticated member preference or Fantasy data
  mutation was required because the rule content is shared and static.
- **Verification:** targeted Thai/English responsive inspection, Fantasy and
  auth/email tests, types, lint, and production build passed. Repository-wide
  formatting remains blocked by pre-existing style drift outside this change;
  every file changed for this task passes targeted Prettier checks.

### 2026-09-03 — Auto-fill strongest-lineup explanation

- **Route and task:** `/rules`; explain that auto-fill rebuilds a valid starting
  eleven from all 15 selected players with better tiers first and orders the
  three outfield substitutes by the same rule.
- **Language and responsive evidence:** Thai and English rendered in the in-app
  Browser at the normal Desktop viewport and 360px Mobile. The expanded
  auto-fill list item remains contained in the Squad selection card; Mobile
  document and client widths both measured 345px. The Guest preference and
  viewport were restored to Thai and Desktop after review.
- **Accessibility:** the updated explanation remains one semantic list item
  with no new control, focus target, or color-dependent meaning.
- **Known exclusions:** the Auto-fill action was not submitted in the browser
  because that would replace the current unsaved draft; its complete-squad
  lineup behavior is covered by deterministic rule tests instead.
- **Verification:** responsive Thai/English rendered inspection, all Fantasy
  tests, auth/email tests, types, lint, and production build passed. The seven
  files changed for this task pass targeted Prettier checks; repository-wide
  formatting still reports the existing 168-file baseline drift.

### 2026-09-03 — Auto-fill vacancy-only explanation

- **Route and task:** `/rules`; replace the superseded strongest-lineup copy
  with the rule that Auto-fill preserves the current formation, starter and
  substitute roles, and bench order while filling only vacant slots.
- **Language and responsive evidence:** Thai and English rendered in the in-app
  Browser at the normal Desktop viewport and 360px Mobile. Both versions remain
  contained in the Squad selection card; Mobile document and client widths
  both measured 345px. The Guest preference and viewport were restored to Thai
  and Desktop after review.
- **Accessibility:** the formation guarantee is a separate semantic list item,
  with no new control, focus target, or color-dependent meaning.
- **Known exclusions:** the Auto-fill action was not submitted in the browser
  because that would modify the current unsaved draft. Deterministic Fantasy
  tests verify that every slot retains its lineup role and bench order.
- **Verification:** responsive Thai/English rendered inspection, all Fantasy,
  auth, and email tests, types, and production build passed. Targeted Prettier
  checks pass for every changed file. Repository-wide lint is blocked by the
  pre-existing `react-hooks/set-state-in-effect` error in
  `src/app/team/transfers-client.tsx`; repository-wide formatting reports the
  existing baseline drift outside this change.

### 2026-09-03 — Auto-fill quality-band explanation

- **Route and task:** `/rules`; explain that projected points and overall rank
  apply only after tier balance, likely first-choice goalkeeper, and foreign
  player priorities tie, restricting randomness to the best feasible quality
  band within the same position and Level.
- **Language and responsive evidence:** Thai and English rendered in the in-app
  Browser at 1280px Desktop and 360px Mobile. The longer explanation remains
  contained in the Squad selection card; document and client widths both
  measured 1265px on Desktop and 345px on Mobile. The Guest preference was
  restored to Thai after review.
- **Accessibility:** the quality-band rule is a separate semantic list item and
  preserves the existing heading, list, reading, and focus structure without
  introducing color-dependent meaning or a new control.
- **Known exclusions:** the Auto-fill action was not submitted because it would
  modify the current unsaved draft. Deterministic rule tests cover quality-band
  selection, fallback, foreign-player precedence, captaincy, and repeatable
  randomness without database or simulation writes.
- **Verification:** targeted Thai/English responsive rendered inspection, all
  92 Fantasy tests, auth/email tests, types, and production build passed.
  Targeted Prettier checks pass for every changed file. Repository-wide lint
  remains blocked by the pre-existing `react-hooks/set-state-in-effect` error
  in `src/app/team/transfers-client.tsx`; repository-wide formatting reports
  the existing 177-file baseline drift outside this change.

### 2026-09-03 — Twelve-player cumulative tier quota

- **Route and task:** `/team` and `/rules`; change the 2026/27 nominal tier
  allocation to 3/3/6/3, let Levels 1–3 total twelve players, align Auto-fill,
  and expand the Team quota meter from nine to twelve dots.
- **Language and responsive evidence:** Thai and English rule copy rendered
  with nominal limits 3/3/6/3 and cumulative limits 3/6/12/15. The Team quota
  meter and popover rendered in both languages at 360px Mobile and 1280px
  Desktop. DOM measurements at 360, 767/768, and 1279/1280px showed twelve
  dots with document width equal to client width and no horizontal overflow.
  The Guest preference and viewport were restored to Thai and the default
  viewport after review.
- **Accessibility:** the twelve-dot meter remains decorative behind the
  existing written live-region summary. The focusable help control retains its
  accessible name, and the popover states the 3, 6, and 12 cumulative limits
  without relying on color.
- **Known exclusions:** Auto-fill and a thirteen-player over-limit draft were
  not submitted in the browser because either action would modify the current
  draft. Deterministic Fantasy tests cover the exact 3/3/6/3 Auto-fill result,
  acceptance at twelve players, and rejection at thirteen.
- **Verification:** all 94 Fantasy tests, Email tests, types, targeted Prettier,
  production build, and development Fantasy database verification passed. No
  browser console error or Next.js error overlay appeared. Repository-wide
  lint remains blocked by the pre-existing `react-hooks/set-state-in-effect`
  error in `src/app/team/transfers-client.tsx` outside this task's diff.
  Repository-wide formatting reports the existing 175-file baseline drift;
  every file changed for this task passes targeted Prettier checks.

### 2026-09-03 — Six-dot Level 3 quota group

- **Route and task:** `/team`; retain the 3/3/6 quota structure visually by
  separating the first two three-dot groups and presenting the final six dots
  as one uninterrupted group.
- **Language and responsive evidence:** verified the complete twelve-dot meter
  in Thai at 360px Mobile and 1280px Desktop, plus English at 360px Mobile. The
  final six dots use the standard 5px spacing throughout, while the larger
  13px visual separation remains only after dots 3 and 6. Neither viewport
  introduced horizontal overflow.
- **Accessibility:** the change is presentation-only. The existing written
  live-region summary and focusable quota explanation remain unchanged.
- **Verification:** all 94 Fantasy tests, Email tests, types, targeted Prettier,
  and the production build passed with no browser console error. Repository-wide
  lint retains the pre-existing `react-hooks/set-state-in-effect` error in
  `src/app/team/transfers-client.tsx`; repository-wide formatting retains its
  existing baseline drift outside this change.

- `src/app/globals.css` currently contains foundations, shared multi-page
  styles, route-local sections, responsive rules, legacy selectors, and final
  cascade overrides in one file. Do not perform a speculative bulk split.
  Extract styles only alongside a proven component or route-pattern boundary.
- Existing shared classes on an Unreviewed route prove code reuse, not design
  quality.
- `PageHeader` currently provides semantic page identity and optional actions;
  visible hierarchy must be assessed within each route rather than assumed from
  the component name.
- The current localization system is recursive client-side replacement. Every
  review must verify the rendered English result instead of assuming dictionary
  coverage.

## Initial exclusions

This documentation baseline does not include a fresh rendered audit of the
Unreviewed routes, new screenshots, database mutations, or UI code changes. It
establishes the contract and inventory required for those bounded audits.

## 2026-09-04 — Dedicated admin workspace

- **Routes:** overview, participants, participant detail, Gameweeks, matches,
  player classification, and audit history under `/admin/fantasy`.
- **Evidence:** authorized local Chrome session; Thai and English source/display
  modes. Desktop 1280px and Mobile 360px were visually inspected; widths at 768,
  1279 and 1280px confirmed correct drawer/sidebar transitions and no document
  overflow. Table scrolling remains local to labelled regions.
- **Interactions:** player search, fixture-dependent player selection, saved
  tier/Thai values, Bot empty filter, participant details, historical audit
  records, confirmation/cancellation, unsaved-navigation warning, and both
  directions of player/admin mode switching. Confirmation was inspected without
  submitting stats, classifications, locks or finalization.
- **Data:** overview counts matched the read-only development participant
  report: 23 teams, 1 member, 22 Guests, 0 bots and 0 preserved Guests. No current
  saved squads were available in this development state. Counts are team counts,
  not claims about unique people or page visits.
- **Localization fixes:** recursive translation of lazy server rows initially
  caused hydration mismatches. Admin translation now waits until hydration using
  the shared Localized component's opt-in boundary. Date labels are formatted
  on the server in both languages. Confirmation uses explicit bilingual copy
  with protected player/fixture names. Hard reload after these fixes introduced
  no new application console errors in the inspected admin pages.
- **Access:** unauthenticated HTTP requests to all six primary admin routes
  returned redirects to sign-in. Every data reader and existing mutation retains
  its server-side admin check. No authorization bypass or simulation was added.
- **Exclusions:** successful/failed real database mutations, provisional/final
  transitions, populated historical squads, nonzero bot/activity states, and
  multi-page datasets were not manufactured for screenshots. Pending/result
  handling and atomic lifecycle audit writes were code-reviewed; broader database
  scenario coverage remains part of the operational audit backlog.
- **Verification:** Fantasy, email and auth tests; types, lint, repository
  formatting, production build and read-only participant reporting. The original
  Thai language preference and default viewport were restored after review.

### 2026-09-05 Audit fixes: public language, Points and League recovery

The public-route evidence below records the 2026-09-05 implementation. The
separate public root and `/en/…` document routes were retired on 2026-09-06;
Rules, Help, Privacy and Terms now use the database-backed game layout.

- Production build with an unreachable database: all four Thai and four English
  public pages returned 200, correct HTML language, localized titles, canonical
  alternatives and the configured security headers. Initial public scripts did
  not contain the game translation dictionary. Liveness remained 200 and the
  authenticated dependency-readiness probe returned 503; unauthenticated probes
  returned 401.
- Rules: English/Thai language selection navigated between `/en/rules` and
  `/rules`. The production page was checked at 360px with no document overflow.
  Desktop English and mobile Thai/English content retained the existing reading
  composition and shared shell. The public shell uses neutral account context.
- Points: Thai and English were checked in the authenticated development state;
  English desktop/360px showed the correct Bench and score labels, with no
  horizontal overflow or captured runtime exception while switching language.
- Leagues: the English Create form was tested with browser networking offline.
  It retained the entered name, focused the transport error and re-enabled
  submit/cancel. The Thai invite preview at 360px was checked with an invalid
  code; it retained the code, focused the validation error and allowed retry or
  cancellation. Owner operations and successful create/join writes were not
  performed against user data; their transport handlers now use the same
  catch/finally recovery pattern. Browser network overrides were removed.
- This is bounded regression evidence for selected audit findings, not a new
  full-route design review. Team/Points geometry, market pagination and provisional
  score communication remain outside the selected work. Existing formatting
  warnings remain in DATA_SOURCES.md and the moved Points player-token.tsx.

### 2026-09-07 — Per-team opening Gameweek transfers

- **Route and task:** `/team`; show unlimited transfers throughout each team's
  first playing Gameweek, including a team that joins after Gameweek 1 and
  revisions after its first complete save.
- **Rendered evidence:** the authenticated English development state at
  Gameweek 2 had an earlier locked complete squad and continued to show the
  normal numeric balance (`4`), confirming that the new condition does not
  grant unlimited transfers to every team in the active Gameweek.
- **Opening-state coverage:** the opening condition is derived from the absence
  of an earlier locked complete squad. Deterministic rule coverage verifies no
  previous squad, incomplete carried drafts, and a prior complete squad. The
  read, save, validation, and lifecycle-lock paths use that same condition.
- **Language and accessibility:** Thai source copy and the English dictionary
  describe the team's first playing Gameweek. The infinity value retains a
  written accessible label and does not rely on the symbol alone.
- **Known exclusions:** a second account and database history were not created
  solely for browser evidence. The rendered opening state therefore remains
  covered by deterministic rules and source inspection rather than a fabricated
  production-like participant record.

### 2026-09-08 — Admin best possible Gameweek team

- **Change:** Added the admin-only `/admin/fantasy/optimal-team` route, then
  distilled it to a compact shadcn Gameweek selector that loads immediately, one
  primary-orange total, and the shared scored pitch/bench player details.
- **Data/auth/Gameweek state:** Authorized local Chrome session on the confirmed
  development Neon branch. GW1 rendered from its 462-player reconstructed pool
  with a 91-point optimal team; open GW2 rendered the explicit unavailable state.
- **Viewport and language:** Checked the populated GW1 route in Thai and English
  at Desktop width. At 390px, the compact navigation and single-column selector,
  score, and pitch applied with `scrollWidth` equal to the viewport.
- **Accessibility and runtime:** Heading hierarchy, labelled Gameweek control,
  score-summary label, player-detail names, captain/vice labels, and status text
  were present in the accessibility tree. No application console errors were
  observed; listed warnings originated from a browser extension.
- **Known exclusions:** Missing-pool, missing-score, and impossible-pool states
  were not manufactured. Production migration/deployment was not performed.

### 2026-09-10 — Admin participant Gameweek points

- **Change:** Added the contextual
  `/admin/fantasy/participants/[id]/points` route and a link from participant
  detail. It reuses the optimal-team score card, pitch, bench and player-detail
  tokens while reading the selected team's historical selection snapshot.
- **Gameweek states:** The route defaults to the latest provisional or final
  Gameweek. An explicitly selected planned, open or locked Gameweek retains the
  saved squad, shows pending point labels and explains that scoring has not
  started. Empty selections and seasons without Gameweeks have written states.
- **Scoring behavior:** Persisted match points are aggregated across the chosen
  competition matchweek. Final missing appearances become zero; provisional
  missing results remain pending. Captain fallback, Triple Captain, Bench Boost
  and automatic substitutions use the same presentation behavior as Points.
- **Verification:** TypeScript, Fantasy rule tests, lint, formatting and the
  production build passed. The build emitted the new dynamic route. A local
  Guest browser session was correctly redirected away from the protected admin
  namespace, so populated Thai/English and responsive rendered evidence remains
  pending rather than weakening authentication or manufacturing admin data.

### 2026-09-11 — Team player actions across Tablet and Desktop

- **Route and task:** `/team`; extend the modal player-action spotlight through
  Tablet while keeping the established Tablet token geometry, and expose compact
  captaincy controls on Desktop starter tokens.
- **Responsive evidence:** verified the spotlight at 767px Mobile and 1279px
  Tablet, including the dark page overlay, selected-token cutout, vertical icon
  actions, dismissal from both the token and backdrop, and the handoff from More
  information to the shared player dialog. At the 1280px boundary, selecting a
  player continued to open the shared detail dialog directly.
- **Desktop interactions:** verified that captain, vice-captain, swap, and remove
  controls remain hidden until their token is hovered or contains keyboard
  focus. An unassigned starter exposed both captaincy controls; the current
  captain and vice-captain each exposed only the opposite role beside their
  persistent badge. Bench tokens exposed no captaincy controls.
- **Language and state:** verified the Mobile action names in Thai and the
  Tablet/Desktop flows in English. Captain and vice-captain changes were invoked
  through the new Desktop controls, then restored to the original draft; Save
  Team returned to its disabled state. No team save or database write was made.
  The language preference and viewport override were restored after review.
- **Runtime:** no console warning, error, or runtime exception was observed while
  exercising the responsive and captaincy flows.

### 2026-09-13 — Team market quota scoreboard

- **Scope:** Chrome review of the navy quota scoreboard on local `/team`, using
  the existing Guest session in open GW3: four free transfers, seven foreign
  players, and a complete 2/5/5/3 positional allocation.
- **Visual evidence:** inspected Thai and English at 360px Mobile and 1440px
  Desktop. Checked layout geometry at 767/768px and 1279/1280px; no horizontal
  page overflow occurred, and positional quotas retained their Mobile-only
  visibility. The navy surface, orange accent, white counts, and separators
  follow the selected mockup while preserving existing responsive behavior.
- **Fix:** the English Goalkeeper label broke before its final letter at 360px.
  Reduced positional-cell inline padding and removed arbitrary word breaking.
  Reloaded Chrome to verify the updated CSS; all four English labels then fit
  on one line, with Thai labels and numbers remaining readable.
- **Interaction/runtime:** verified keyboard market-tab selection and opening
  and dismissing the filter dialog. No app console errors were observed;
  warnings came from a browser extension. Restored Thai and the original
  viewport sizing. No squad mutations or team saves were made.
- **Checks/exclusions:** targeted formatting and diff checks passed. Unlimited
  transfers, points deductions, incomplete squads, and closed Gameweeks were
  not manufactured or browser-tested in this focused visual review.

### 2026-09-13 — Team market filters on Tablet

- **Change:** Tablet now uses the same `กรองนักเตะ` dialog entry point as
  Mobile. The quota scoreboard and filter action stay fixed beneath the compact
  workspace tabs while the market results scroll below them.
- **Rendered evidence:** checked local Chrome in Thai at 768px wide. The inline
  controls were replaced by the filter action, which opened the shared dialog
  with every filter available. After scrolling the market, the quota and action
  group remained anchored below the Top bar and workspace tabs.
- **Boundaries/runtime:** Mobile retains its existing dialog flow; Desktop keeps
  its inline filter controls. No player selection, filter save, or team save
  was performed during review.

## 2026-10-03 public discovery extension

Home explanatory content, /how-to-play and /thai-league/2026-27/fixtures reuse the current shell and reading archetype. Production-build checks covered anonymous rendered HTML, Thai/English metadata and copy, and 1440x1000 / 390x844 captures. Public links are native anchors. The finish reviewer requested compact matchweek navigation; native details/summary resolved it, with two fixtures visible in the first mobile viewport. The final verdict was ship for that fix only. Local captures use development scenario data and do not certify production fixture provenance. Evidence: ignored outputs/seo-audit/review/. Analytics consent is production-host-gated and requires the deployed-host check documented in SEO.md.

The 2026-10-04 production PageSpeed pass found the Guest button contrast and
homepage pitch-image discovery issues. The bounded follow-up uses existing
orange action tokens and an SSR high-priority image preload; the production
build and rendered preload/computed colors were verified. The owner exercised
consent in Incognito and GA4 Realtime received the public route labels. This
does not certify signup, team-save or consent withdrawal end-to-end.

## 2026-10-04 public navigation visibility

The shared AppShell now omits the Desktop sidebar and compact hamburger/drawer
when there is no manager identity. The public main canvas removes the 238px
sidebar offset; the compact brand remains. Started Guest and member sessions
retain the same navigation condition, independent of the current route.

Local Chrome checks covered `/how-to-play` without a session at 1440x900 and
390x844: no sidebar or hamburger nodes, zero main-canvas left offset, and no
Mobile horizontal overflow. The existing Guest session on `/rules` retained its
Desktop sidebar and opened/closed the Mobile drawer. Thai was rendered; no copy
or language-specific condition changed. Targeted ESLint and formatting passed.
No account sign-in/sign-out, team write, or production deployment was performed.

## 2026-10-04 consolidated Rules and compact Home

Removed the separate guide and lower Home introduction. Rules now begins with
three bilingual getting-started steps and retains the executable-rule reference.
Home keeps a short game description and compact links to Rules, fixtures and Help.
The retired `/how-to-play` URL returns HTTP 308 to `/rules` and is absent from
current public metadata, the sitemap and analytics route labels.

The local production build was reviewed without a session in Chrome. Home fit
1440x900 and 390x844 with all three authentication choices, in Thai and English.
A 360x640 viewport retained natural vertical scrolling and no horizontal overflow;
the Email form remained reachable. Rules was reviewed in Thai on Mobile and
English on Desktop, with three numbered steps, contents links and no sidebar.
The local server's process-only `AUTH_PRODUCTION_READY=true` enabled provider
choices for this read-only UI pass; no credentials, stored environment settings,
production configuration or database records changed. No OTP was sent and no
account was created. Keyboard display and successful authentication were excluded.

Verification passed: 145 rules/auth/SEO tests, five localization tests, TypeScript,
ESLint, formatting, final production build and the anonymous HTTP SEO check
(six public pages, retired-guide redirect, private headers, sitemap and robots).

## 2026-10-04 shared public fixture browser

`/thai-league/2026-27/fixtures` now uses the same `FixturesBrowser`, Gameweek
bar, date groups, club colors, fixture rows and responsive geometry as
`/fixtures`. Both initialize from the existing current-Gameweek read model;
previous/next browsing stays in local state. Public season/timezone/source notes
and discovery links follow the list. The semantic heading remains in initial
HTML. Anonymous visitors retain the public shell without sidebar or hamburger.

Anonymous browser review covered Thai and English at 1440x900 and 360x800,
current GW3 kickoff times, recorded GW1 results including 0-0, previous/next
interaction, and the disabled first-Gameweek control. Document width matched
client width. Captures: `shared-fixtures-desktop.png`,
`shared-fixtures-mobile-th.png`, and `shared-fixtures-mobile-en.png` in the
2026-10-03 Codex visualization directory for this task. These are existing
development scenario records, not production result verification.

Ten temporary in-memory SSR assertions checked Thai/English TBC, zero scores,
postponement, initial-week fallback and empty results without adding simulation
routes or changing the database. Rules/SEO tests (138), localization tests (5),
types, lint, formatting and production build passed. Anonymous HTTP SEO checks
covered public metadata and private-route headers. Signed-in rendering uses the
same extracted browser; no new authenticated account or session was created
for this review. The supplied signed-in screenshot is the visual reference.

## 2026-10-10 beginner-friendly Rules reference

`/rules` now defines Gameweek and deadline in the introduction, explains normal
captaincy and automatic substitutions in a dedicated section, and exposes
postponed results and ranking tiebreakers in the contents. Thai and English
copy use short explanations and worked tier, transfer and scoring examples.
Reset guidance explicitly distinguishes an unsaved draft from the confirmed
team. Guest naming and Private League guidance now identify member-only actions.
No Fantasy behavior or database state changed.

Auto-fill has one essential instruction with its selection priorities in a
native disclosure. Cumulative tier limits and all player scoring events use
captioned tables with row/column headers. The scoring table scrolls locally,
retains its event column, and supports keyboard focus and horizontal scrolling.
Compact anchor offsets keep section headings below the fixed top bar.

Local in-app browser review used the existing Guest session at 1440x900,
900x900 and 360x800. Thai and English desktop/mobile screenshots, the English
tablet layout, contents destinations, disclosure keyboard activation, scoring
table keyboard scrolling and language switching were inspected. Document width
matched the viewport's client width; scoring-table overflow remained inside its
own region. No session was created and no team mutation was performed. Account
and Gameweek states do not alter this static rules content and were not simulated.

Verification passed: all 139 Fantasy tests, including four new checks comparing
both languages' published scoring and tier tables with the executable rules;
TypeScript, ESLint, repository formatting and production build. The build needed
to run outside the Windows sandbox after SWC was denied workspace-path access.

## 2026-10-11 player club and availability corrections

Team resolves fresh club eligibility before presenting saved members and the
market. Retained unavailable players remain on the pitch with a text status and
a replacement warning, and are excluded from purchase candidates. The existing
club-quota warning uses the refreshed clubs. Points and its highest-scoring-team
dialog, plus admin team points, use the viewed Gameweek's deadline pool for club
names and kit colors; players without a pool reference retain the saved club.

A temporary development-only props fixture covered a moved captain, retained
unavailable goalkeeper, an over-quota club, disabled Save, removal to a position
vacancy and local saved-player restore. Chrome review covered Thai/English text,
desktop 1440x900 and mobile 360x800; mobile document scroll width matched its
345px client width. English captures are `club-fixes-desktop-en.png` and
`club-fixes-mobile-en-removed.png` in this task's Codex visualization directory.
Thai status and warnings were verified in the rendered accessibility tree.
No team mutation or authentication change was made for UI testing. The fixture
route was removed and absent from the final production build. Historical source
and score invariants are checked separately against production, not simulated
through this fixture.

Verification passed: 144 Fantasy tests, localization tests, types, lint,
formatting and production build. Development database regressions exercised
fresh-club save/restore, unavailable save rejection and audited deadline-club
refresh while preserving revisions; all test writes rolled back. Production
correction and independent all-player audit evidence are in `PRODUCTION.md`.

## 2026-12-09 consent bar and signed-out legal navigation

The analytics consent prompt is now a full-width orange bar, sticky to the
bottom edge, with ink text on the left and a single Allow button on the right;
Decline appears only in the Privacy/Settings choice editor. Signed-out
`/privacy` and `/terms` keep the sidebar and compact menu, like `/help`.

The in-app browser checked signed-out `/privacy` at 1440x900 and `/terms` at
375x812 in Thai, plus the English bar copy. The sidebar or hamburger rendered,
the bar sat at the viewport bottom without hiding the last page links, and
mobile scroll width matched the viewport. Allow stored the choice without
loading the GA tag on localhost, and the editor exposed Decline. The Next.js
development indicator overlaps the bar's right edge in `next dev` only.

### 2026-12-09 consent bar redesign

The bar now uses the shared `Button`, a cookie icon, white text on an
`--orange-action` to `--orange-deep` gradient (both above 4.5:1), a white Allow
button and a content-width inner row; it slides up once unless reduced motion
is requested. Copy names analytics cookies and states the site works without
consent. The in-app browser checked Thai at the pane's desktop width and
375x812 (bar 165px, no horizontal overflow), the Privacy editor's Decline and
Allow pair, and the English copy.

### 2026-12-09 consent bar Decline

The first-visit bar shows Decline beside Allow at the same size: a translucent
white outline button next to the solid white Allow. On 375x812 the pair splits
the full width below the copy without adding height (bar 165px, no horizontal
overflow). Decline in the in-app browser removed the bar, stored `denied` and
loaded no tag.

### 2026-12-09 reading and account page refresh

Rules, Help, Privacy, Terms, Profile and Settings now share `PageHero` and,
for long documents, `DocumentToc` with a scroll-tracked current section. Rules
gained numbered step cards, a callout for the independence note and framed
tables; legal pages gained section numbers, a date pill and a contact footer;
Help became contact cards plus a guide list; Profile gained a navy identity
summary and a Guest benefit list; Settings gained a purpose line and a status
icon. The in-app browser rendered, with a local Guest session: at 1440x900
Rules, Help and Privacy in Thai and Rules and Profile in English; at 375x812
Rules, Help, Terms, Profile and Settings in Thai and Settings in English. Terms
at 375px had no document-level horizontal overflow. The contents highlight
followed scrolling on Privacy and a `#scoring` link on Rules. Not rendered:
Terms, Profile and Settings in Thai at Desktop, member Profile (email and
enabled rename), Help's old-site recovery card, and Tablet widths.

### 2026-12-09 centered account column

Profile and Settings center a single 760px column (`box-sizing: content-box`
on `.account-page`, so each breakpoint's padding sits outside it) instead of
left-aligning it inside a 1080px area. Measured in the in-app browser with a
local Guest session: equal gaps of 294px at 1600px, 34px at 768px and 12px at
375px, with the hero icon aligned to the card edge and no horizontal
overflow. The email unsubscribe page shares the class but was not rendered.
