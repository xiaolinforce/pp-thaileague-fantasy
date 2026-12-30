# Architecture

## Overview

PP Thaileague Fantasy is a Next.js 16 App Router application backed by Neon
Postgres through Drizzle ORM. Server Components load competition and fantasy
state, focused Client Components own interactive team-management screens, and
Server Actions validate authenticated player and administrative changes.

Vercel Functions run in `sin1` so the application runtime is colocated with the
production Neon compute in Singapore. Keep this deployment affinity aligned if
the database region changes; cross-region SQL round trips multiply quickly on
authenticated pages.

Production and development persist in separate Neon projects and organizations
with independent billing. Each environment owns its accounts and Fantasy
history. Apply schema migrations independently and confirm the current project
and branch before source-data maintenance. Current targets and recovery evidence
are recorded in `PRODUCTION.md`.

```text
Thai League + reviewed external sources
                         |
                         v
           task-scoped data maintenance
                         |
                         v
                    Neon Postgres
                         |
                         v
          Better Auth + Drizzle server-only queries
                         |
              +----------+-----------+
              |                      |
              v                      v
       Server Component pages   Server Actions
              |                      |
              +----------+-----------+
                         |
                         v
                 interactive clients
```

Better Auth owns passwordless Email OTP, Google OAuth, anonymous Guest users,
30-day sliding sessions, and database-backed rate limiting. Fantasy managers
reference auth users without making historical teams dependent on the auth row.
Auth cookies use the application-specific `pp-thaileague-fantasy` prefix so
local sessions do not collide with other applications served from `localhost`.
League standings contain only provisioned Guest or member teams; seeds do not
create synthetic manager identities.

## Main boundaries

`src/proxy.ts` matches Home, retired paths and page requests on the two
redirect hosts. Home has no native multipart forms and
its JavaScript Server Action calls carry `Next-Action`. Multipart POSTs without
that header return a non-cacheable 400 before Next decodes unsupported action
references. Other routes and fetch actions retain normal framework handling.
This is a request-shape guard, not authentication or an action-ID allowlist.

In Production with `NEXT_PUBLIC_SITE_URL=https://ppthaileague.com`, GET and
HEAD requests to `fantasy.ppfootball.net` and `www.ppthaileague.com` redirect
permanently to the apex with the original query and current path. APIs,
framework assets and mutations stay on the requested host, including old
one-click unsubscribe POSTs. All three hosts must reach the same deployment.

On legacy HTML navigation a session cookie triggers a private, uncached
handoff via `/api/guest-migration/start`. Only a live anonymous member session
can be transferred to an empty destination session. Two short-lived host-only
cookies bind the challenge to the browser. The old host checks the signed
state against its session before recording a two-minute, single-use grant
in `auth_verifications`. The new host consumes it by atomic deletion,
rechecks the anonymous role and expiry and signs the same session token.
No team rows are copied. Members sign in again and analytics consent remains
local to each origin.

| Area                  | Location                             | Responsibility                                                                                   |
| --------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Routes and screens    | `src/app`                            | App Router pages, layouts, loading/error boundaries, and fantasy Server Actions.                 |
| Fantasy UI            | `src/components/fantasy`             | Shared shell, player identity, kit, position, gameweek, localization, and data-state components. |
| UI primitives         | `src/components/ui`                  | Reusable Base UI/shadcn interaction primitives.                                                  |
| Read models           | `src/data`                           | Server-only competition, squad, points, league, admin, and reminder-audience queries.            |
| Game rules            | `src/lib/fantasy/rules.ts`           | Squad, lineup, transfer, chip, and deadline validation.                                          |
| Squad auto-fill       | `src/lib/fantasy/auto-fill.ts`       | Pure constrained, ranking-weighted, randomized completion of vacant draft slots.                 |
| Authentication        | `src/lib/auth`                       | Better Auth configuration, session identity, account linking, and name policy.                   |
| Observability         | `src/instrumentation*.ts`, Sentry    | Privacy-minimized client/server/edge errors, sampled traces, masked error replays, and releases. |
| Account provisioning  | `src/lib/fantasy/provisioning.ts`    | Manager/team creation, empty opening draft, Overall membership, and Guest upgrade behavior.      |
| League operations     | `src/lib/fantasy/league-service.ts`  | Transactional Private League limits, ownership, membership, invite rotation, and audit writes.   |
| Email presentation    | `src/emails`                         | Provider-neutral React Email templates, preview props, subjects, HTML, and plain-text rendering. |
| Transactional email   | `src/lib/email`                      | OTP delivery routing, provider quota headroom, and privacy-safe delivery logs.                   |
| Auth maintenance      | `/api/cron/auth-maintenance`         | Secret-protected daily cleanup of expired auth artifacts without deleting Fantasy history.       |
| Ownership maintenance | `/api/cron/fantasy-ownership`        | Authenticated POST from Vercel Schedules for persisted open-Gameweek player ownership.           |
| Match detail read     | `/api/fixtures/[id]/details`         | Public GET of one finished fixture's player events and points for the Fixtures dialog.           |
| Scoring               | `src/lib/fantasy/scoring.ts`         | Pure player-points and team-score calculation.                                                   |
| Score persistence     | `src/lib/fantasy/scoring-service.ts` | Server-only Gameweek recalculation and score upserts.                                            |
| Persistence           | `src/db`                             | Drizzle client and the PostgreSQL schema source of truth.                                        |
| Migrations            | `drizzle`                            | Generated, ordered SQL migrations and Drizzle snapshots.                                         |
| Database operations   | `scripts`                            | Read-only verification, guarded QA scenarios, transaction checks, and standings maintenance.     |

Runtime routes read from `src/data` and PostgreSQL. The legacy static Fantasy
dataset has been removed and must not be reintroduced as a runtime fallback.

`/thai-football` reads `thai_football_matches` by Bangkok calendar month. Each
match carries its competition label, localized team names, schedule, result,
and optional source and highlights video links. A Thai club can reference a Thai League club for its
existing visual identity. Match records have no Fantasy scoring relationship.
`/admin/fantasy/thai-football` uses the existing admin role in each environment.
Its Server Action validates match fields and linked clubs, checks the edit
revision, and saves the match and its audit entry in one transaction.
The bulk import at `/admin/fantasy/thai-football/import` plans changes from
JSON using the same field validation. Confirmation checks the plan against
current calendar records and commits the match and audit writes together.

Deadline-reminder presentation remains separate from delivery. Templates under
`src/emails` receive explicit values and perform no database/provider access.
The role-protected `/admin/fantasy/reminders` route reads candidates from the
deployment database and exposes only masked addresses. Admin actions freeze a
recipient-ID/email-hash snapshot, then claim at most five rows per confirmed
manual batch. The claim checks the open Gameweek and deadline under a shared
lock. Each send rechecks eligibility after rendering and compares the deadline
with the snapshot. If it changes, unsent claims return to pending. The provider
call runs outside the database lock. Batch notices distinguish provider
acceptance from delivery, partial, deferred, skipped and uncertain results.
The reminders page matches an opaque redirect token against the latest action's
90-second HttpOnly cookie, scoped to the reminders path. Feedback also requires
the same Gameweek, audience and, when supplied, campaign. The cookie carries
no recipient data. Unsubscribe confirmation comes from the form action after
the preference update succeeds. A GET query cannot confirm the change.
Server-only delivery rechecks member/email/opt-out/deadline state,
uses Resend idempotency keys, and stores status without plaintext recipient
addresses. Signed unsubscribe links and verified Resend webhooks update
preferences, suppressions, and delivery status. The separate Production-only
feature gate is off by default and does not affect OTP routing. A separate
admin-only self-test reuses the production sender and signed opt-out path but
addresses only the signed-in administrator's freshly verified email; it does
not create a campaign or require the bulk-send gate.

The sign-in widget clears expired or failed Turnstile tokens. A failed script
load or a 12-second load timeout exposes a localized retry action. OTP requests
still require a fresh token.

## Season and navigation

`src/lib/fantasy/season.ts` owns the configured Fantasy slug, competition ID
and season label. Read models, mutations, readiness and maintenance share
those values without loading profile provisioning. The shell checks the cached
session before querying Points availability for signed-in navigation.

## Route model

| Route                        | Rendering and data                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| `/`                          | Server-renders independent previews of the Gameweek, both fixture calendars, the table, and news.   |
| `/start-fantasy`             | Email OTP, Google, and Guest onboarding; validated internal return targets survive sign-in.         |
| `/upgrade`                   | Authenticated Guest upgrade through Email OTP or Google, preserving a validated return target.      |
| `/team`                      | Server-loads data, then hands lineup and transfer management to Client Components.                  |
| `/points`                    | Server-renders the selected Gameweek score and its breakdown.                                       |
| `/leagues`                   | Server-loads summaries, opens Overall standings, and links each Private League to its detail route. |
| `/leagues/[id]`              | Authorizes membership, then renders paginated standings, invite details, and role controls.         |
| `/fixtures`                  | Server-loads a fixture-only read model, then delegates interactive browsing to a Client Component.  |
| `/standings`                 | Loads the published catalog and selected tables, defaulting to the featured season.                 |
| `/profile`                   | Authenticated account/team identity, member naming, and Guest upgrade.                              |
| `/settings`                  | Authenticated language preference; member value persists on the manager row.                        |
| `/rules`                     | Public long-form rules built from shared executable rule and scoring constants.                     |
| `/help`                      | Public support destinations and legal links; no account data is required.                           |
| `/admin/fantasy`             | Role-protected controls for stats, classification, locking, and finalization.                       |
| `/admin/fantasy/live-scores` | Role-protected shared source settings with revision checks and an audit trail.                      |
| `/admin/fantasy/reminders`   | Role-protected masked preview, recipient snapshot, and manual guarded batches.                      |
| `/admin/fantasy/standings`   | Role-protected competition catalog, season publication, and manual table updates.                   |
| `/email/unsubscribe`         | Public signed-link confirmation for opting out of reminder emails.                                  |

Unmatched paths bypass the route group via Next.js `globalNotFound`.
`src/app/global-not-found.tsx` uses the shared root document and the language
cookie for a localized HTTP 404 with a home link. It shares `NotFoundState`
with the missing-article and missing-league pages.

The `(app)` root layout resolves identity, language and navigation for game and
document routes, and provides Mitr, shared tooltips and toast feedback. The
public Home route works for visitors and signed-in players. Start playing opens
`/start-fantasy`, and a legacy root URL with a valid sign-in destination passes
that destination to the same entry route. Team,
Points, and Leagues render the shared sign-in choices for visitors before
loading account-owned data. Fixtures and Standings read public competition
data. Guest and Email OTP sign-in complete account provisioning through a Server Action before
client navigation so the application shell receives the new identity immediately.
Invite links carry a validated app-local return target through Email OTP, Google,
Guest creation, and Guest upgrade. External, malformed, authentication, and admin
targets fall back to `/team` before either server or client navigation.
Pages are dynamically rendered because the shared layout reads PostgreSQL-backed
session and navigation state; their data modules remain server-only and call the
current Next.js connection API before querying.

Authentication and Fantasy profile readers use React request memoization so a
layout and its page share one session/identity lookup. Existing complete
profiles take a read-only path; provisioning writes run only when account state
may need creation or repair. The full competition read model and the smaller
fixture-only model used by Home and `/fixtures` are shared through tagged
five-minute server caches. The fixture reader groups make-up matches into
display rounds before caching and selects the current round per request.
Each fixture retains its stored matchweek for details and Fantasy scoring.
Fantasy mutations invalidate the relevant tags, and so does
the admin highlights link on a fixture, which is presentation only and never
enters results, statistics, or scoring. The full-time score action writes the
existing fixture and an audit entry in one transaction under the Fantasy season
lock, then expires both dataset tags. The audit entry identifies a fixture
awaiting the whole-match import, which ends that state in its scoring
transaction. The per-fixture
match detail read model (`src/data/match-details.ts`) carries both the
`fixtures-dataset` and `competition-dataset` tags, so score, lifecycle, and stat
corrections all refresh it. It attributes each player to the club from the
Gameweek pool snapshot, then the registration valid on match day, so later
transfers never rewrite a past match.
Main navigation does not automatically prefetch these authenticated database
routes, avoiding duplicate hidden-sidebar requests and speculative SQL work.

Sentry initializes through the Next.js instrumentation conventions for the
browser, Node.js, and Edge runtimes. Environments are tagged as `development`,
`preview`, or `production`; errors remain fully sampled while traces are
sampled at 5% in Production, except browser page loads at 25% so the Sentry Web
Vitals dashboard has enough real-user samples. Session Replay records only
sessions containing an error and masks all text, inputs, and media. In
Production it buffers a replay for 10% of sessions, because buffering
snapshots the whole DOM on each page load and blocked mid-range phones for
150-250 ms. The browser loads the replay integration after the page is idle, so
errors before then, and errors in unbuffered sessions, are reported without a
replay. Cookies, headers, query values,
HTTP bodies, database values, user details, and local variables are disabled at
the SDK boundary. Vercel Runtime Logs remain the short-term raw operational log
source, while Sentry owns longer-lived error correlation, releases, source maps,
the daily auth-maintenance check-in, and public uptime monitoring.
Vercel Schedules calls the ownership reconciliation POST every six hours with
the Production `CRON_SECRET`. The route reports execution failures to Sentry
with `job=fantasy-ownership`. Vercel Schedules records delivery and response
status in its execution history.

Shared Sentry hooks under `src/lib/observability/sentry.ts` also scrub exception
messages, breadcrumbs, structured logs, and transaction events. In particular,
Drizzle's `Failed query` message contains bound values independently of SDK
database instrumentation, so its query text and parameters are replaced while
the chained database cause and stack locations remain available. Recognized
Facebook native-bridge errors receive `error_origin=facebook_browser_bridge`.
A Facebook event is discarded only when every exception matches a verified bridge
message and includes a frame from Facebook's injected `app://` navigation
logger. Sentry's `in_app` classification and caller frames do not determine the
exception source. Missing bridge frames and mixed errors remain observable.

Issue `PP-THAILEAGUE-FANTASY-19` has a separate, stricter filter for Facebook's
injected `window._META.IABInnerFrame` failure, confirmed by its Facebook iOS
replay. It requires a Facebook user agent, the exact TypeError and browser
`onerror` mechanism, and a nonempty stack containing only `app:///` frames
for every exception. Missing/unknown/application frames and mixed chains stay
reportable.

The browser hook also discards the verified Obscura runtime `toLowerCase`
rejection from issue `PP-THAILEAGUE-FANTASY-Y`: every exception must match the
exact TypeError and unhandled-rejection mechanism, contain both
`<obscura:bootstrap>` and `ext:core/01_core.js`, and use only those filenames or
`<script>`. Application/unknown frames, incomplete stacks, other messages and
mixed exception chains remain reportable regardless of `in_app` labels.

Team deadline labels are formatted once on the server in both supported
languages and serialized into the Client Component. This avoids depending on
identical Node/browser ICU date abbreviations during hydration. Root metadata
disables automatic phone/date/email/address link detection on iOS.

The shared `Localized` boundary uses a hydration-aware external-store snapshot
to keep source text unchanged during SSR and initial hydration, including late
Suspense boundaries. Recursive translation runs afterward over resolved props;
independently streamed content needs its own boundary around its source copy.
Admin uses the same shared behavior.
Explicit `useLanguage` consumers retain the language supplied by their owning
layout. A small preference cookie supplies Guest language during SSR; an existing
localStorage-only preference migrates after the first mount. Member settings
remain authoritative outside the development language tester.

## Read flow

Tier reclassification is a server-only transaction under the exclusive season
lock. `fantasy_tier_change_events` stores reviewed changes and their activation;
`fantasy_tier_reliefs` stores remaining allowed Level 1 identities per selection.
The shared pure rule validates client previews, saves, restores and auto-fill;
only server-loaded allowance rows authorize persistence. Saves shrink rights
under the existing selection lock and revision check. Carryover copies remaining
rights without modifying the locked selection, then activates scheduled events.
Direct tier maintenance must use this event path or an explicitly reviewed
audit-backed recovery; writing only `fantasy_player_tiers` bypasses the contract.

1. A route resolves the Better Auth session and calls a server-only read model.
2. The server-only data module queries Drizzle using the shared client from
   `src/db/index.ts`.
3. Competition records are normalized into UI-facing club, player, fixture,
   and table shapes. Fantasy records are assembled around the current season,
   its open/planned Gameweek or latest read-only Gameweek after season end, and
   the current account's manager/team selection when one exists.
4. The page renders directly or passes serializable data to a focused Client
   Component.

External services are not called during normal page rendering. Competition and
Fantasy source data is maintained directly in PostgreSQL through reviewed,
task-scoped operations against a confirmed Neon branch. Those temporary tools,
source payloads, and database exports are not retained in the repository. The
current player pool is authoritative from the Thai League tournament roster;
other public sources are enrichment only.

The Team client may request an auto-fill suggestion through a read-only Server
Action. The action authenticates the current manager, reloads the published
ranking—including its projected-points and overall-rank snapshot—and current
player eligibility and persisted Gameweek ownership from PostgreSQL. The pure
rule layer forms quality bands from the ranking, then uses ownership only after
the sample reaches 30 counted human teams and only before otherwise tied random
choices. It returns a completed local draft without persisting a selection or
consuming transfers; the normal save action remains the only confirmation
boundary.

The competition read model fetches persisted per-player ownership separately
from the larger five-minute competition dataset. Market reads therefore perform
an indexed Gameweek lookup rather than aggregating selection rows. Only active
Guest/member teams with complete 15-player selections contribute; bots,
abandoned identities, and empty or partial drafts are excluded.

Gameweek recalculation combines the immutable player-pool snapshot captured at
lock with current derived player points, then uses an exact mixed-integer model
to select legal candidate squads. Each candidate squad is scored through the
canonical lineup, captaincy, and automatic-substitution rules; the solver's
lexicographic objective first maximizes the counted Gameweek score and then the
uncounted bench total. Its upper bounds and explicit squad exclusions establish
when both parts of the result are proven. Canonical evaluation also prefers
score-ordered captaincy, the strongest bench order, and fewer unnecessary
automatic substitutions. Recalculation persists one current optimal-team result
plus its 15 members. The admin read model fetches that result without running
the optimizer. An algorithm-version marker lets the release refresh historical
results once when persisted output changes, without recomputing them on every
deployment. Score corrections replace the stored result in the same transaction while
historical eligibility remains fixed; the result is not a manager-owned
selection.

## Write flow

1. Team, transfer, profile, settings, League, or admin UI invokes its owning Server Action.
2. The action resolves the account-owned team from the session; admin actions
   additionally reload and require the `admin` role.
3. The server reloads current database snapshots and validates deadlines,
   revisions, squad composition, lineup, chips, transfer settlement, and the
   per-Gameweek cap of three chargeable transfers before any selection write.
4. Drizzle writes selections, revisions, League memberships, stats,
   classifications, or Gameweek state. Gameweek locking first captures the
   eligible player pool. League and administrative operations append
   application-level audit rows.
5. A successful save updates the affected persisted ownership counts and
   percentages in the same transaction. Gameweek locking refreshes the
   final current snapshot and initializes ownership for the carried selection.
6. Affected fantasy routes are revalidated.

Ordinary reads and fixed query batches use the Neon HTTP client. Gameweek lock
and finalization use the transaction-capable Neon serverless client. Private
League mutations use the same client and lock the current team plus target
league with `FOR UPDATE`, so the 10-owned, 20-membership, and 100-team limits
remain valid under concurrent requests.

Auth maintenance uses one HTTP `db.batch` transaction for its four independent
expiry deletes. Do not use callback `db.transaction` with the HTTP client, and
do not replace the batch with separate awaited deletes: a failed statement must
roll back the whole cleanup. Retention cutoffs and the exclusion of Fantasy
history are unchanged.

Member team-name edits lock and reload the season team before writing the
normalized name and incrementing its seasonal rename count. A case-insensitive
database unique index prevents two teams in the same season from sharing a
name, including concurrent edits. Member language changes write
`fantasy_managers.preferred_language`; Guests never call either mutation and
use the local `thai-fantasy-language` preference instead.

Authentication providers are independently opt-in and also subject to
`AUTH_PRODUCTION_READY`. This deployment gate prevents accidental public use
before domain/legal/provider review; it complements rather than replaces the
session and role checks on each mutation.

## Account lifecycle

Anonymous users receive a 30-day sliding Better Auth session, a random unique
team name, and no naming controls. The team name is the only public Fantasy
display identity; Better Auth provider names remain internal authentication
metadata. Expiry removes access, not Fantasy rows;
the team remains in historical standings. Guest sign-out invalidates only the
current session, so the next anonymous sign-in creates a new Guest identity and
team instead of reclaiming the prior Guest. Linking a Guest to a new member
moves the manager ownership to the new auth user. Signing into an existing
account keeps that account's team and marks the Guest manager `abandoned`,
preserving both histories without merging selections. Initial account
provisioning takes a shared season lock and locks the auth users in a stable
order. It reads the current draft again inside the transaction. Guest abandonment
refreshes the open Gameweek’s ownership counts while keeping locked history.
Concurrent auth completion requests converge on one
manager and team, plus an empty selection while a Gameweek can still be
provisioned. After the last Gameweek closes, a new identity joins the season and
Overall without receiving a retroactive selection. Selection-player snapshots
and the opening transfer revision are created together only after the manager
first saves a valid 15-player squad. A team's opening Gameweek is derived from
the absence of an earlier locked complete squad, so a later entrant retains
unlimited transfers through the deadline even after saving its first squad.

Email OTP values are hashed in the verification table, expire after five
minutes, allow three attempts, and rotate on resend. Turnstile protects every
OTP request. Delivery logs store a salted recipient hash and provider metadata,
never the address or OTP. OTP delivery uses Resend first with Mailjet as the
only fallback; ambiguous delivery outcomes stop without retrying to avoid two
valid messages. Google may implicitly link only trusted, matching, verified
email identities; different-email linking is disabled.

Explicit OTP requests await delivery through a request-local Better Auth hook:
a provider rejection returns HTTP 503 with `EMAIL_DELIVERY_UNAVAILABLE`, rather
than advancing the client to code entry. Mailjet HTTP 200 responses must also
contain per-message success and a message ID. The landing and upgrade pages
read availability through a single query for all configured providers. It reads
the accepted totals for the current UTC day and month and each provider's last
delivery status together. The read-only retry action uses the same query. A
recent provider failure suppresses its availability for 60 seconds, and an
already displayed OTP verification form remains usable.

Accepted-message counts warn at 80% and stop routing to a provider at 90% of
either configured UTC daily/monthly budget. These counts are per database and
are advisory headroom, not atomic reservations or live provider billing usage.
Concurrent requests and sends outside this app may differ. Sentry receives
bounded quota, failure, fallback, recovery, and delivery-log events tagged
`area=transactional_email`; addresses, OTPs and provider response bodies are
excluded. An accepted email is not resent if writing its audit row fails.

## Gameweek and scoring flow

```text
planned -> open -> provisional -> final
             |          |          |
             |          |          +-- scoreComplete=true; recalculate final scores
             |          +------------- selections locked; calculate provisional scores
             +------------------------ accept lineup, transfer, and chip changes
```

The schema also permits a `locked` Gameweek status, but the current admin action
locks team selections and moves the Gameweek directly from `open` to
`provisional`. Treat the implemented action flow as current behavior until a
separate locked phase is deliberately introduced.

Player match stats are converted into per-match point breakdowns. The scoring
service aggregates all fixtures whose `matchweek` equals the Fantasy Gameweek,
then applies automatic substitutions, captaincy, chips, and transfer deductions
to every locked selection. Recalculation upserts the derived score, allowing
late or corrected match data to update the original Gameweek. The same
recalculation persists average and highest points on the Gameweek from every
scored selection that contains at least one player. Team reads the draft, members,
chip, relief and revision from a single repeatable-read snapshot. Points checks
leaderboard eligibility with an existence query and loads members only for
squads shown on the page, then limits match details to their players.
Points pages read those
stored summaries instead of aggregating every team on each request.

Provisional scoring distinguishes an absent player result from a recorded
zero-minute result: only the latter confirms a non-appearance for automatic
substitution and vice-captain fallback. Final scoring treats any still-absent
result as zero minutes. The Points and admin read models use that same captaincy
decision, while recalculation updates persisted team totals and standings.

The same scoring transaction rebuilds the current Overall Classic standings.
It aggregates season totals once, applies the deterministic Classic
tie-breakers, and persists one latest rank row for every ranked team. Overall
reads use the indexed stored rank directly: the overview fetches only the
current team's row and the dialog fetches ranks 1–100. Correcting an earlier
Gameweek retains the latest provisional/final Gameweek as the standings marker
while refreshing cumulative totals. Private League standings remain calculated
on read until they adopt the same persisted workflow.

The Fixtures and Stats read model keeps two datasets separate. Official
current-season player aggregates are imported into
`competition_player_season_stats` with source identifiers, payload, identity
match method, and import timestamp. Reviewed per-match Fantasy inputs and
derived points remain in the Fantasy scoring tables. Runtime requests read only
the database; they never fetch Thai League or synthesize leader values. The
client receives explicit availability metadata and renders a truthful empty
state until each dataset exists.

## Persistence model

Bot managers have `is_bot=true`, `status=bot`, a unique `bot_key`, and a
`bot_batch_key` for operational targeting. A database check requires these
markers together and disallows auth ownership for bots. Human managers default
to `is_bot=false` with null bot metadata. Bot creation uses a reviewed temporary
server-side operation, the shared database clients, the existing auto-fill
solver and lineup validation, and transactional selection snapshots, revision 1,
Overall membership, and admin audit writes. The candidate loader accepts a
transaction client so fresh eligibility can be validated within the write
transaction. No public bot mutation endpoint or scheduler exists.

Scoring, Gameweek carryover, and Overall standings include bots through the same
team/selection tables. Internal participant reporting groups teams by `is_bot`;
bot metadata is not added to public UI payloads or display components.

The schema is organized into four related groups:

- Authentication: users, sessions, provider accounts, OTP verifications,
  rate-limit state, and privacy-safe email delivery attempts.

- Competition: competitions, seasons, competition seasons, venues, clubs,
  visual identities, entries, players, registrations, fixtures, and sourced
  player season aggregates.
- Fantasy configuration and play: Fantasy seasons, Gameweeks, tier definitions,
  player classifications, versioned ranking runs and player projections,
  managers, teams, selections, selection snapshots, transfer revisions,
  leagues, memberships, latest League standings, and League audit history.
- Scoring and review: match stats, stat overrides, player match points, team
  Gameweek scores, persisted optimal Gameweek teams, and the fantasy admin audit
  log.

Selection-player rows intentionally snapshot club, position, tier, and Thai
status. Historical squads and scores must not silently change when the current
player classification changes.

Ranking is an explicit server-side operation, never a runtime page dependency.
The script fetches source data, builds a complete draft run, and validates open
draft squads. A final database batch updates effective tiers and current draft
snapshots, supersedes the prior published run, publishes the new run, and adds
audit context. Locked selections, calculated scores, and prior Gameweeks are
never rewritten.

## Architectural conventions

Release tooling under `scripts/release` runs outside the application runtime.
The active GitHub Actions workflow owns production build/migrate/check/promote;
its Neon Pool exists only for the guarded migration transaction. Compatible
expansions run database-first. Reviewed contractions whose candidate tolerates
the old schema run application-first: the exact candidate is checked, promoted,
and verified on the production alias before SQL can run. Mixed orders and
coordinated migrations stop automatically. Application access continues through
the shared Drizzle client. See `RELEASE.md` for activation status, environment
boundaries and recovery procedures.

- Keep database access and source imports server-only. On `/fixtures` and
  `/thai-football`, the browser can also read public match scores directly
  from enabled providers in the order documented in DATA_SOURCES.md. Each
  calendar reads the shared live_score_settings row during page load. The
  server loads live_score_team_aliases for the teams in that page's fixture
  data and the enabled sources. Only matching fields reach the browser. The
  same lookup serves HalaScore on the server with a five-minute cache for
  aliases, independent of the 20-second score snapshot. Alias edits take
  effect on the next page load and invalidate the cached HalaScore snapshot.
  Name normalization and checks of league, team sides and kickoff stay in
  the provider adapters. The browser tries providers sequentially per match
  and shares identical URLs
  across matches. The visible calendar starts a shared poll
  when a fixture reaches kickoff and pauses when the tab is hidden. Running
  scores exist in client memory. Accepted full-time scores can also be
  restored from bounded browser storage while a published result is pending.
  The opt-in HalaScore fallback uses a same-origin route that checks the
  settings before reading a fixed publisher host. It matches only current
  League Cup fixtures from the public calendar and caches normalized reports
  for 20 seconds. It sends no credentials and returns no upstream HTML.
  The browser sends bounded live-score
  failure diagnostics to Sentry Logs. The database owns published results,
  match details and every Fantasy calculation.
  The Thai football admin can manually inspect one saved fixture. The Server
  Action requires admin access, reloads the fixture, settings, and team aliases,
  then searches each enabled provider independently with a shared timeout.
  Admin searches can use date boards and listings outside the score reader's
  competition coverage. They return matching evidence and attempt to read a
  score only within that reader's coverage. The action performs no writes.
  Admin checks use server requests, so the public browser can encounter
  different network or caching behavior.
- Use the shared Drizzle client; do not create route-local clients.
- Keep deterministic business calculations in `src/lib/fantasy` and test them
  independently from React and the database.
- Validate mutations against fresh database snapshots, not client-supplied
  player classifications.
- Keep pages focused on composition. Put reusable reads in `src/data` and
  reusable domain behavior in `src/lib`.
- Treat `src/db/schema.ts` as the schema source of truth and committed Drizzle
  migrations as immutable history.
- Preserve selection snapshots and append audit/revision records when changing
  consequential fantasy state.

## Admin workspace

`/admin/fantasy/login` optionally accepts a server-configured password via the
form's POST Server Action or the `p` query parameter on a GET to the canonical
host. Both paths use the same server-side password check, verified account
lookup, and `auth_rate_limits` bucket. The link handler disables caching and
referrer forwarding, and leaves the credential out of the destination URL.
Failed link attempts open the form with a localized alert.
Successful sign-in issues a separate, signed admin cookie that expires 365
days after sign-in. Sessions issued earlier retain their signed expiration.
Each protected read or mutation resolves the configured verified
admin account in fresh database state. Explicit sign-out revokes that cookie's
session ID in `auth_verifications` until expiry. Auth maintenance removes the
expired revocations and rate limits. The dedicated account remains the actor
for record ownership. Free-text audit entries label both paths as password
login.

The seven primary pages under `/admin/fantasy`, plus contextual participant
detail and player-points pages, share a role-protected layout and route-aware
`AppShell`. Admin read models check the admin session before querying the shared
Drizzle client and do not provision a personal team. Gameweek controls depend
on the Gameweek itself, not the administrator's selection. Date labels are
formatted on the server in both languages to avoid Node/browser locale
differences during hydration.

The participant directory and audit log use 30-row pages. Team counts use the
season's managers and teams. Seven-day activity uses selection `confirmed_at`,
excluding bots and abandoned managers. Carryover revisions have no confirmation
timestamp and do not count as recent activity. Fifteen-player counts include
carryover on active teams; they do not imply validation against every current
squad rule. Audit display allowlists correction fields rather than serializing
arbitrary source or bot provisioning payloads. Lock and finalize append their
audit entry inside the lifecycle transaction. Mutations invalidate admin pages.
Participant player-points pages read the selected team's immutable selection
snapshots and aggregate the persisted match points for the chosen Gameweek.
They default to the latest provisional or final Gameweek, while planned and
open Gameweeks retain the saved squad with pending point labels.

Player filters use current active registrations and available Fantasy players.
Match editors use registrations for the chosen fixture's clubs, including
historical registrations for correction work, and load existing stored stats.
Server Actions retain their fresh session and database validation boundaries.

The schedule editor in `/admin/fantasy/matches` previews the fixture and
deadline changes from the current Fantasy season. Saving recomputes the
preview under the exclusive season lock and a Gameweek row lock, then checks
the preview revision. The fixture, any changed deadline, and the audit entries
commit together. The Gameweek row lock serializes reminder campaign creation
with deadline edits. A saved deadline change makes matching campaigns with a
different deadline snapshot ineligible for subsequent sends. Schedule saves
expire the `fixtures-dataset` and `competition-dataset` tags immediately.

The public football standings catalog stores stable URL slugs and bilingual
competition names in `standings_competitions`. Every `standings_seasons` entry
uses the same editor and ordered snapshot. Each table has its own rows, ranks,
and rank markers. A table can link to a competition season with fixtures for
club suggestions, counts from finished results, and public form. The
administrator controls the final row order for tie-breaks.

The save action validates every table and linked entry, derives matches played
and points, checks an opaque revision, and replaces the season atomically with
an audit entry. A bare `/standings` request reads the featured published season.
Published links can identify another competition and season. A database check
and a partial unique index restrict the featured flag to one published season.
Changing tables or the featured season invalidates the public cache.

Migration `0039` copies the legacy Thai League 1 table, its rank markers, and
its fixture link into the shared snapshot. The original
`competition_standings` rows and season markers preserve the migration source.

Admin pages defer recursive localization of server-authored content until
hydration. Lazy RSC table rows may not be traversable during server rendering;
translating them only on the client prevents a mismatched initial tree. Explicit
client labels and names continue using the shared language context. This keeps
the documented client-display localization boundary without adding route i18n.

## Transactional Fantasy persistence hardening (2026-09-05)

Squad saves execute through `selection-service.ts`; admin corrections and lifecycle
operations execute through `admin-service.ts`. Actions retain session/role checks
and cache invalidation. Every operation acquires the season row first: saves use
a shared lock, and classification, scoring and lifecycle changes use an exclusive
lock. Saves then lock their selection and team, validate current eligibility and
the deadline, and compare the submitted selection ID and revision. Conflicts
retain the client draft and offer an explicit reload; they never overwrite a newer
revision. Resetting a Team workspace only replaces its client-side draft with
the Gameweek baseline and never invokes a write action. A subsequent explicit
save is the sole path that persists its players, transfer state, revisions, and
ownership updates.

Stats, override records, player points, team scores, Gameweek summaries and Overall
standings commit together. Classification, effective tier, draft snapshots and audit
context also commit together. Locked snapshots remain unchanged. Carryover loads
all members once and writes in batches of 500; recalculation loads members once
and upserts scores in batches. This keeps synchronous publication atomic without
one SQL round trip per team.

Selections and members carry a redundant, non-null season key. Composite foreign
keys bind team/Gameweek/selection/player to the same season, including parent
updates. Partial unique indexes protect bench order and each captaincy role;
bench order must be non-null and substitutes cannot hold captaincy. Migration
0016 backfills only this season key and validates all existing records.

### Cache invalidation boundaries

Squad confirmation invalidates only `fantasy-ownership`; the roster, fixture and
statistics dataset remains warm. Ownership percentages are grouped in SQL, with
the numerator and distinct populated-squad denominator read in one statement.
Stats/classification changes invalidate `competition-dataset`; lifecycle changes
also invalidate fixtures and ownership. League-table saves invalidate only
`competition-standings`; the standings read model also carries the
`fixtures-dataset` tag so match imports refresh its recent-form column. Name changes refresh dynamic identity
data without invalidating shared datasets. Server Actions use `refresh()` for
the active router instead of expiring all page dependencies. Chip usage reads
only the current team and groups its locked selections in SQL.

### Browser security headers

All routes send an enforced CSP, frame denial, MIME-sniffing protection, a
strict-origin-when-cross-origin referrer policy, and disabled unused device/payment
permissions. CSP permits the current Turnstile script/frame, Google form
navigation, Sentry ingestion and replay workers. Inline scripts/styles remain
allowed for Next hydration and UI styles; production disallows eval. This is
a baseline CSP, not a claim that arbitrary inline-script injection is blocked.
Per-request nonces would add request-specific CSP plumbing across the application.
Recheck CSP whenever an external browser integration or Sentry region changes.

## Document rendering and localization boundaries (2026-09-06)

Rules, Help, Privacy and Terms use the `(app)` root layout and the same initial
identity, navigation availability and request language as game routes. Rules,
Help and the five primary game routes share player navigation with visitors.
The manager menu is available once a Guest or member identity exists. Privacy
and Terms use a full-width canvas for visitors. These document routes use the
database-backed layout. English content follows the account or device language
used throughout the application.

The lightweight common namespace and explicit message keys own shared-shell copy.
The compatibility game dictionary loads only with GameProviders; the admin
namespace loads only inside the protected admin layout. Document content and Points
do not recursively translate streamed children. Points resolves text on the
server from the same request language as its layout; remaining game screens keep
the hydration-safe compatibility boundary while they migrate incrementally.

`/api/health` remains liveness. `/api/health/ready` requires a
`READINESS_SECRET` or `CRON_SECRET` Bearer credential. It verifies that the
configured season joins to Gameweek 1 and the tier rules column is readable.
Missing data, schema errors and timeouts return 503 with no SQL or provider
details. Responses are never cached. The five-second deadline cannot cancel an
already dispatched driver request. No external monitor was created by this change.

## Gameweek club identity

`player-club-service.ts` owns fresh server-only club eligibility for squad reads,
saves, restores, carryover and auto-fill. It checks Fantasy availability, active
player/competition entry, registration status and Bangkok registration dates,
and rejects conflicting eligible clubs. Its pure companion refreshes only the
club snapshot, preserving player identity and every other selection field.

`src/data/fantasy.ts` and admin team points join the selected Gameweek's deadline
pool for historical names and kits. `src/data/team-players.ts` merges fresh club
eligibility with the cached competition data and resolves retained identities
missing from the active roster, including baseline players needed for restore.
Those identities stay outside the general competition dataset; the team market
excludes unavailable players. The lock transaction batches club updates and
records each changed draft member in the existing admin audit log. No schema
change or historical revision mutation is required.

## Public discovery and analytics

Public discovery routes share the existing dynamic application shell and language
preference. Rules combines the beginner introduction and rule reference. Home
links to the competition previews and to `/start-fantasy`, which uses the shared
Fantasy sign-in panel and application shell. Next.js permanently redirects
`/how-to-play` to `/rules` and `/thai-league/2026-27/fixtures` to `/fixtures`.
Metadata defaults to noindex; reviewed public routes opt in via `src/lib/seo.ts`.
Analytics is client-only, production-host-only and opt-in. Auth creation emits
a short-lived consented signup receipt, and the existing selection transaction
returns a first-save flag without changing rules or schema. See `SEO.md`.

News uses the shared app shell and request language at `/news` and
`/news/[slug]`. The server reads published articles only. Text search uses
the current language and the team filter matches any selected team through
repeated `tag` parameters. The first batch renders on the server. Subsequent
batches come from `/api/news` using the last article's publication timestamp
and ID as the cursor. Following a news card keeps the loaded results, cursor,
and scroll position in tab memory, keyed to the feed's browser history entry.
The tab retains up to eight of these entries.
The article's return link uses that history entry when opened from the feed and
otherwise opens the list URL with the article's search parameters. An article
owns one stable slug, Thai and English copy, and shared source URLs and
publication state. Club tags reference existing club
identities. Articles can also carry the men's or women's Thailand national
team categories. Other teams is a standalone article tag for stories with no
applicable club or national team tag. The old `tag=thailand` URL selects both
national-team categories. Legacy articles can still render without a cover or
with an HTTPS image. New and edited articles require a cover uploaded to the
article's own path in the linked Blob store. Moving a published article to
draft updates its publication state and revision while preserving its saved
content and media.
The authoring workflow requires admin authorization for reads and writes.
Article, tag, revision, and audit writes commit together.
Published articles, the unfiltered first feed page per language (also used by
Home) and the team filter options share a five-minute `public-news` server
cache. Saving an article invalidates that tag immediately. Searches, team
filters and later pages read the database directly so request parameters cannot
create unbounded cache entries. Club renames reach cached article tags within
the cache lifetime.

Server-only media storage under `src/lib/media` accepts JPEG, PNG, WebP, or AVIF
up to 3 MiB. It validates decoded image type and dimensions, removes metadata,
and produces a WebP within 1600 × 1600 pixels at quality 80. If that file exceeds
300 KB and can shrink further, the encoder tries a 1440-pixel limit from the
same upload at the same quality. Only the smaller result is stored. Feature
code selects the collection and owner ID. The first collection stores public
news images in Vercel Blob under `images/news/<article-id>/` with a unique name
per upload.
Pages request those uploads through the Next.js image optimizer at the width
the layout needs. `next.config.ts` reads the linked store ID at build time and
allows only that store's `images/news/` paths without a query string. It also
allows the shared `home-players-*` portrait folders of the versioned public
Blob collection, so the Home gallery downloads a layout-sized variant instead of
the original file each second it rotates. Other
hosts stay on direct browser loads, because an open optimizer would fetch
arbitrary URLs at the app's cost. Wikimedia, Pexels, and Unsplash images use
those CDNs' own resized variants. If an optimized request fails, the browser
retries the original file once before the fallback.
News stores the resulting HTTPS URL in its existing image field. The Blob
upload runs outside the database transaction. A definitive validation or
revision rejection triggers cleanup of the new upload. After an edit commits,
the writer checks all saved news, including drafts and source links, before
deleting any removed media from the linked store. A database advisory lock
serializes that check and deletion with news saves, which verify newly adopted
managed URLs. Audit entries retain the previous URL even after the file is
deleted. The authorized Production sweep retries failed deletions and removes
unreferenced app-generated news objects older than one hour, including uploads
left by an uncertain write.

The optional motion asset is a silent 16:9 H.264 MP4 in
`videos/news/<article-id>/`, with a generated 640 × 360 copy for cards. The admin editor can use an existing file or
encode 2–90 ordered images into a three-second MP4 in a browser worker.
Source frames stay in the editor session. A separate authorized upload
validates the file, stores it, and returns a short-lived token bound to the
article and editor. The revision-checked article save verifies and adopts the
staged asset. It records the upload method, duration, source frame count when
applicable, and size. The same media reference checks and scheduled sweep
cover motion assets.

After the editor accepts the original, a browser worker transcodes the card
copy with Mediabunny. It is skipped when the original is at most 640 pixels
wide or the copy would not be smaller, and it stops after 60 seconds or when
the editor skips it. The copy uploads separately against the original's token.
The server checks its codec, size, dimensions and duration, stores it as
`motion-<original suffix>-small-<suffix>.mp4`, and returns one token for the
pair with the original's expiry. If any of this fails, the article saves with
the original alone. `video_small_url` and `video_small_size_bytes` are written
in the article's transaction. Readers and cleanup accept a copy only when its
name matches the current original, so a copy left by an older app version is
never shown with a replaced video.

The scheduled sweep first limits stored motion to the 200 newest originals, ranked
by `publishedAt`, or `createdAt` for drafts, then by ID. Upload time has no
effect, articles sharing a file count once, and a card copy belongs to its
original instead of taking a place. Under the same advisory lock,
one transaction clears all video fields on older articles, increments
their revision so an open editor must reload, and writes an
`expire_news_article_video` audit entry. `updatedAt` stays because the editorial
content did not change. The route expires the public news cache, then the sweep
deletes the released files without the one-hour grace period. It checks current
references again and keeps a file that a source link or a newer save uses. The
store can exceed the limit between runs. Blob calls made while holding the
lock end at a fixed deadline, because the SDK retries through a timeout signal
and would otherwise block news saves.

The public news feed and Home carry one optional video URL with the still
cover. The server picks the card copy, or the original when there is none, for
the first page and appended batches. Articles use the original. Cards, articles and admin previews request motion
only after the page has loaded, the cover image has finished, a quarter of
the cover has stayed in view for 250 ms and playback is allowed, so motion
never competes with the largest image. A reader's Play skips the cover wait.
Home and the news feed also buffer, without playing, a clip whose loaded cover
has stayed within one screen below the viewport for 250 ms, unless the listing
is paused, the tab is hidden, or reduced motion or data saving applies. Each
listing shares one load queue: clips in view load at once, and clips below the
viewport wait for them, then load one at a time. A clip that stalls in view
holds the lookahead back; a failed one does not.
A Save-Data or 2G-class report from the browser's Network
Information API starts playback paused until the reader chooses Play; browsers
without that API keep the default. Home and the news feed each share an
in-memory playback state between the heading control and all of that listing's
cards, including appended batches. The article and preview
control playback per image. Social metadata uses the still cover.

## Versioned two-tier rules (2026-10-25)

`fantasy_gameweeks.tier_rules_version` selects the historical four-tier rules
or the current two-tier rules. The pure rule module owns both configurations
and `resolvePlayerTier`; server readers use the target Gameweek's version when
interpreting legacy effective-tier and selection/revision snapshots. The new
configuration allows five Level 1 players, with Level 2 filling all remaining
squad places. Existing source Levels 2–4 map to Level 2 without rewriting the
published ranking or effective-tier provenance.

Migration `0023` is a compatible expansion. It marks open/planned Gameweeks as
`two-tier-v1`, closed Gameweeks as `four-tier-v1`, and records the adoption in
the admin audit log. All existing team, revision, tier-history, pool, ranking,
score and standings rows remain intact. New writes normalize snapshots under
the target rules. Locking batches remaining draft tier normalization with audit
records, and carryover uses the next Gameweek's version. Optimal-team solving
receives explicit rules in both solver paths; persisted algorithm metadata
includes the rule version. Historical recalculation continues to use four tiers.

The legacy season tier-definition rows are retained as source provenance; they
are not the active runtime configuration. Data verification checks historical
source consistency and current Gameweek rule validity separately.
