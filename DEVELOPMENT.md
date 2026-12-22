# Development guide

## Requirements

- Node.js 26.13.1 and npm 12.2.3, pinned through Volta in `package.json`.
- A populated PostgreSQL-compatible Neon database branch.

This project uses Next.js 16. Before changing framework code, read the
relevant bundled guide under `node_modules/next/dist/docs/`; APIs and conventions
may differ from older Next.js versions.

The production release workflow installs Vercel CLI from
`.github/release-cli/package-lock.json` into the runner's temporary directory.
Review its transitive overrides with the dependency security checks below.

## Environment setup

Use the owner's admin account in Nene's browser to access
`/admin/fantasy/match-operations`. Actions appear in the audit history under
the signed-in admin account. Assign the recurring matchday task in Nene's chat.
Nene sends the end-of-week report and waits for the owner's instruction
before selecting Final for the named Gameweek.

Install dependencies and create the local environment file:

```powershell
npm ci
Copy-Item .env.example .env.local
```

Set the pooled Neon connection string for the intended development branch:

| Variable                                                        | Purpose                                                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                  | Server runtime, Drizzle Kit, migration, maintenance, and verification connection.           |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`                         | Better Auth origin and signing/encryption secret.                                           |
| `AUTH_EMAIL_HASH_SECRET`                                        | Separate salt for privacy-safe recipient hashes in delivery logs.                           |
| `AUTH_EMAIL_ENABLED`, `AUTH_GOOGLE_ENABLED`                     | Opt each sign-in method into the current environment.                                       |
| `AUTH_PRODUCTION_READY`                                         | Additional production-only gate; keep false until domain/legal/provider review is complete. |
| `CRON_SECRET`                                                   | Production-only bearer secret for Vercel auth and ownership maintenance.                    |
| `OWNERSHIP_CRON_SECRET`                                         | Optional legacy bearer secret for the ownership scheduler cutover.                          |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                      | Google OAuth web application credentials.                                                   |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`        | Required pair for every Email OTP request.                                                  |
| `AUTH_EMAIL_PROVIDERS`, `EMAIL_FROM`, provider keys/limits      | Resend → Mailjet delivery routing and quota headroom.                                       |
| `NEXT_PUBLIC_SITE_URL`                                          | Optional public metadata base URL; local fallback is `http://localhost:3006`.               |
| `FANTASY_SCENARIO_BRANCH_ID`                                    | Exact disposable Neon branch ID required by the destructive QA scenario runner.             |
| `FANTASY_SCENARIO_SEASON_SLUG`, `FANTASY_SCENARIO_PRIMARY_TEAM` | Optional scenario target overrides when more than one season or tester team exists.         |
| `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`      | Public Sentry ingestion endpoint and `development`/`preview`/`production` event tag.        |
| `SENTRY_AUTH_TOKEN`                                             | Secret build-only token for Sentry release and source-map uploads; never expose to clients. |

Never commit a real connection string, auth secret, OAuth credential, email API
key, or Turnstile secret. The Turnstile site key is intentionally public; do
not expose any other secret with a `NEXT_PUBLIC_` prefix.

For local news media upload testing, connect a separate public Vercel Blob
store to Development. The SDK uses the linked store's `BLOB_STORE_ID` and
short-lived `VERCEL_OIDC_TOKEN`, or a development-only
`BLOB_READ_WRITE_TOKEN`. Keep credentials in the local environment. The
editor can preview local still images and convert an image sequence before
upload. Saving a new article requires the linked store even for a still cover.
`next.config.ts` reads the store ID when the server starts or builds, so restart
`npm run dev` after linking a store. Without one, uploaded images load at their
original size instead of through the image optimizer.

`scripts/tests/news-media-maintenance.test.ts` runs the `news-media` route, its
queries, and the Blob SDK against an in-memory database and a local Blob API.
It covers the 200-video limit, card copies, recovery after failures, and route
authorization. `scripts/tests/news-video-upload.test.ts` stages real clips and
checks that a card copy stays with its original. Run both after changing news
media storage or cleanup:

```bash
node --conditions react-server --require ./scripts/windows-node-user-info-shim.cjs --import tsx --test scripts/tests/news-media-maintenance.test.ts scripts/tests/news-video-upload.test.ts
```

The route rejects requests outside Production. To rehearse cleanup on real
files, call the functions in `src/data/news-media.ts` from a task-scoped script
against the development branch and its Blob store. The sweep removes every
unreferenced news file in the linked store, so the database and store must
belong to the same environment.

Better Auth 1.7.3 and later look up accounts by provider ID and account ID.
Migration `0025_auth_account_provider_identity` makes the legacy `issuer`
column optional and adds a unique provider/account index. It retains the
old issuer values and index so the previous application can still use them
during the database-first rollout. A duplicate provider/account pair aborts
the migration without changing stored identities. Resolve any conflicts
before retrying.
Better Auth cookies use the fixed `pp-thaileague-fantasy` prefix. Keep it unique
among applications running on `localhost`; browser cookies are scoped by host
and path, not by port.

For local Email OTP testing, configure Turnstile test keys plus one email
provider and a permitted sender. For public production, use a verified sending
domain, configure the Google callback at `/api/auth/callback/google`, publish
reviewed privacy/terms pages, and only then set `AUTH_PRODUCTION_READY=true`.

Connect to and verify the populated development database:

```bash
npm run db:check
npm run db:migrate
npm run db:verify:competition
npm run db:verify:fantasy
npm run dev
```

Open `http://localhost:3006`.

### Live-score tests

Run `npm run test:live-scores` when editing the public calendars' source
adapters, fixture matching, score reconciliation, or diagnostics. The tests use
local provider samples so they can also run between matches.

In Sentry Logs, filter on `feature:live-scores` and the deployment environment.
`score-disappeared` records a visible live overlay dropping out after a poll.
`score-missing` records three or more consecutive misses. Scheduled fixtures
get five minutes from kickoff before a missing warning. Canceled polls,
background tabs, and expired match windows are excluded. A browser tab sends
each warning type once per fixture and kickoff and at most ten warnings in five
minutes. The log contains the public fixture ID, calendar page, poll timing,
provider outcomes and available score/phase evidence. Diagnostics omit raw
errors, provider URLs and response bodies, account information, and cookies.

### Production runtime locality and performance

`vercel.json` pins Vercel Functions to `sin1`, matching the production Neon
region in Singapore. Confirm both sides before changing either region. A region
mismatch adds network latency to every SQL round trip and is especially costly
for authenticated Server Component routes.

Runtime data loaders emit JSON `server_timing` log entries for Fantasy profile,
team state, League overview, fixture, and competition reads. Use Vercel Runtime
Logs to compare `durationMs` after deployment. Test cold and warm requests
separately: competition data, the fixture-only model and public news reads
have five-minute tagged caches. In-app Fantasy mutations and news saves
invalidate those tags; direct data maintenance may remain visible for at most the
cache lifetime.

### Error monitoring

`npm run test:requests` verifies Home's unsupported multipart submission guard
and preserves JavaScript action calls and native forms on other routes. If Home
gains a native Server Action form, update this route-specific contract first.

Sentry receives uncaught browser, Server Component, Route Handler, Server
Action, and Edge errors through the Next.js instrumentation hooks. Keep the DSN
in `.env.local` for local verification and set the environment tag to
`development`; Vercel Preview and Production use their matching tags. The
ignored `.env.sentry-build-plugin` file may be used for a one-off local
source-map test, but the persistent build token belongs in Vercel environment
variables.

Do not attach email addresses, OTPs, cookies, session values, OAuth tokens,
Turnstile responses, request/response bodies, raw database values, or invite
codes to Sentry events or logs. The shared SDK configuration disables those
automatic data categories and fully masks error-only Session Replays. Use
`Sentry.logger` only for bounded operational events with field names reviewed
for the same privacy rule.

Keep the shared Sentry privacy hooks enabled in Browser, Node and Edge configs.
SDK data-collection switches alone do not scrub SQL parameters embedded in
exception messages. `test:observability` checks redaction and the strict
Facebook bridge-noise boundary: only verified bridge messages whose exception
stacks each contain an injected `app://` frame are dropped. Sentry may mark
those injected frames as `in_app` and may retain application callers below the
error source. Missing bridge frames and mixed exceptions remain reportable.
The Facebook iOS `window._META.IABInnerFrame` filter is narrower: its exact
TypeError and browser `onerror` mechanism require a Facebook user agent and
only `app:///` frames in every exception. Regression tests retain other
browsers, missing or mixed stacks, other messages/types/mechanisms, and chained
application failures.
The Obscura runtime filter requires the exact observed `toLowerCase` TypeError,
the browser unhandled-rejection mechanism, both verified runtime markers, and
no application or unknown stack frames. The same observability tests ensure
incomplete stacks, other errors/mechanisms and mixed exception chains remain
visible and privacy-scrubbed.
`test:maintenance` exercises the actual Drizzle HTTP batch through a fake
transport (including failure propagation), without loading `.env.local` or
contacting Neon.

`test:i18n` checks that opaque/lazy and resolved server children emit identical
source HTML for both language preferences, while direct consumers receive the
member language. Browser regression checks must also reload English Points
with a populated bench and exercise Thai/English switching after hydration.

When reviewing incidents, separate `development` from `production` and compare
the event release with the deployed release. After shipping a maintenance fix,
verify a successful `auth-maintenance` check-in before resolving its monitor
issue. Hydration and Facebook-browser incidents require a check on the affected
mobile browser; a clean desktop reload alone does not establish recovery.

## Commands

| Command                          | Purpose                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------- |
| `npm run dev`                    | Start the development server on port 3006.                                        |
| `npm run build`                  | Create a production Next.js build.                                                |
| `npm run start`                  | Serve an existing production build.                                               |
| `npm run email:dev`              | Preview React Email templates locally on port 3007.                               |
| `npm run email:preview`          | Render the sample deadline email to ignored HTML, text, and metadata artifacts.   |
| `npm run lint`                   | Run ESLint.                                                                       |
| `npm run types`                  | Run TypeScript without emitting files.                                            |
| `npm run test:email`             | Run transactional email routing and fallback tests.                               |
| `npm run test:email-template`    | Check bilingual reminder content, links, escaping, and preview text.              |
| `npm run test:email:integration` | Exercise real delivery orchestration with fake provider/database HTTP transports. |
| `npm run test:auth`              | Run authentication preference parsing tests.                                      |
| `npm run test:rules`             | Run squad, transfer, deadline, scoring, and substitution tests.                   |
| `npm run test:e2e`               | Run the mobile Chromium tests against a disposable Neon branch.                   |
| `npm run format:check`           | Check repository formatting with Prettier.                                        |
| `npm run format`                 | Rewrite formatting across the repository; use intentionally.                      |
| `npm run db:check`               | Verify that the configured database can be reached.                               |
| `npm run db:generate`            | Generate a new Drizzle migration from schema changes.                             |
| `npm run db:review -- <mode>`    | Hash and register the latest migration with an explicit rollout mode.             |
| `npm run db:migrate`             | Apply committed Drizzle migrations.                                               |
| `npm run db:studio`              | Open Drizzle Studio for the configured database.                                  |
| `npm run db:rank:leagues`        | Backfill the latest persisted Overall standings after scoring exists.             |
| `npm run db:report:participants` | Report human and bot season-team totals without identity details.                 |
| `npm run db:scenario -- <name>`  | Apply one fast, guarded Fantasy QA database scenario.                             |
| `npm run db:verify:competition`  | Assert expected source/import structure.                                          |
| `npm run db:verify:fantasy`      | Verify Fantasy, ranking, Gameweek, and League invariants.                         |
| `npm run db:verify:player-stats` | Verify stored official current-season player-stat rows.                           |
| `npm run db:verify:transaction`  | Prove rollback on a disposable PP Dev branch.                                     |

Vercel Schedules calls `GET /api/cron/auth-maintenance` daily at 02:17
Asia/Bangkok with `CRON_SECRET` as a bearer token. The Sentry monitor retains
its 60-minute check-in margin and five-minute runtime limit. The monitor
configuration is code-managed and takes effect at the next check-in after
deployment.
The job deletes only expired sessions and OTP verification rows, rate-limit rows
older than two days, and privacy-safe email delivery records older than 90
days. It must never delete accounts, Fantasy managers, teams, selections,
scores, transfers, league history, or audit records.

Vercel Schedules calls `POST /api/cron/fantasy-ownership` with `CRON_SECRET`
at 02:43, 08:43, 14:43, and 20:43 Asia/Bangkok, subject to Vercel's jitter
window. The route
locks the active Fantasy season against concurrent selection writes and
rebuilds persisted ownership only for open Gameweeks. Normal selection
saves and restores update the affected rows transactionally.
`test:readiness` covers the POST's authorization before database access and
the Sentry exception reported when reconciliation fails.

Database commands use a small Windows Node user-info compatibility shim. Keep
the wrapper in package scripts unless the underlying Windows issue is confirmed
resolved for the pinned toolchain.

Prettier excludes generated migration history under `drizzle/` so formatting
does not rewrite committed SQL, snapshots, or the migration journal.
`.gitattributes` keeps text-file checkouts on LF line endings across platforms,
matching Prettier and preventing Windows `core.autocrlf` from reintroducing
format-check failures.

## Database workflow

Migration 0043 requires at most one published ranking per season and an
invite code for each private league. Before rollout check for existing
duplicates and missing codes on the intended branch. Resolve conflicts
explicitly before retrying. The migration never rewrites old records.

`npm run db:verify:tier-relief -- --branch-id=<qa-branch>` runs
rollback-only integration scenarios for tier events, gradual saves, forbidden
new elites, stale revisions, restore protection and future-event carryover.
The command checks the disposable QA target and verifies fingerprints after rollback.
Use the server-only `publishTierChange` service for reviewed batch changes;
planned changes must remain pending events until their Gameweek opens.

After migration `0024`, recover an audited pre-feature review with
`node --conditions react-server --require ./scripts/windows-node-user-info-shim.cjs --import tsx scripts/recover-tier-relief.ts --branch-id=<confirmed-branch> --audit-id=<review-audit> --actor=<operator>`.
The default rehearses the complete transaction and rolls it back; add `--apply`
only for the approved target after reviewing the rehearsal. Recovery verifies
the still-open Gameweek, unchanged classifications, original membership from
revisions and every subsequent saved removal. Repeating the same source audit
never restores consumed identities. It does not rewrite tiers, team snapshots,
transfer revisions or scores. Release the application with the compatible
migration before enabling this behavior; recovery is a separate reviewed data
operation, not a schema migration or an automatic grant to every over-quota team.

Local development uses the `development` root (`br-late-block-a1ewumjr`) in
project `frosty-band-65544074` under `PP Dev`. See `PRODUCTION.md` for the
`dev` Vercel Preview cutover status. Vercel Production uses the
`production` root (`br-floral-silence-azzesg4n`) in project
`lingering-butterfly-08105579` under `PP Prod`. Confirm the intended branch
with `db:check` before maintenance. Never reset one environment from the other.
Create disposable QA branches in the Dev project and remove them after testing.

1. Change `src/db/schema.ts`.
2. Run `npm run db:generate`.
3. Review the generated SQL and snapshot under `drizzle`.
4. Register the reviewed migration with
   `npm run db:review -- <compatible|app-first|coordinated>`. Use `compatible`
   when the deployed application tolerates the new schema, `app-first` when the
   candidate tolerates the old schema and must be promoted before SQL, and
   `coordinated` when neither ordering is safe.
5. Run `npm run test:release`; a migration and its compatibility review belong
   in the same commit.
6. Apply the migration to the Neon development branch with
   `npm run db:migrate`.
7. Run both structural verification and the affected application checks.
8. Test development before applying the same committed migration to production.

Do not edit or replace a migration that may already have been applied. Create a
new migration for follow-up changes. Do not use production as a schema or data
experimentation environment.

The project currently uses one `DATABASE_URL` for runtime and migrations.
Environment isolation therefore depends on selecting the correct Neon branch.
Confirm the target before any migration or direct data-maintenance operation.

The guarded production Actions workflow, migration compatibility policy and
activation status are documented in [RELEASE.md](RELEASE.md). Run
`npm run test:release` for every migration and whenever modifying release guards.
Building the application alone does not migrate the database; production
automation requires the documented GitHub and Vercel configuration before
activation.

`READINESS_SECRET` optionally authorizes `/api/health/ready` for CI and monitors.
Store it server-only in Vercel Production and GitHub's Production environment.
It provides no maintenance permission. Existing `CRON_SECRET` readiness probes
continue to work; the Cron route still accepts only `CRON_SECRET`.

### Source-data maintenance

Competition rosters, fixtures, player facts, classifications, and ranking
versions are database-managed records. The repository does not contain scripts
that rebuild or overwrite this source data. For a requested change:

1. confirm the exact Neon branch ID and inspect fresh state;
2. create a narrowly scoped temporary operation with stable-ID targeting,
   preview output, transaction safety, and audit context;
3. apply it to development only unless production is explicitly requested;
4. run the relevant read-only database verification; and
5. remove the temporary tool and generated artifacts after success.

Never commit source payloads, spreadsheets, CSV exports, screenshots, database
exports, or task-local maintenance scripts. See `DATA_SOURCES.md` for the
current source authority and persisted snapshot.

### Bot participants and internal reporting

Bot provisioning is a separate owner-authorized, task-scoped maintenance
operation, not a QA scenario. Confirm the branch, preview all squads using the
published candidate pool, validate fresh eligibility and the open deadline in
the write transaction, and preserve snapshots, revisions, Overall membership,
and audit context. Use unique bot keys and a batch key so retries cannot add
duplicate participants or replace existing squads. Rehearse with rollback on
development before production. Never copy human or bot team rows between
environments. Remove temporary import tools and plans after verification.

`db:report:participants` is read-only and reports season teams, including
preserved Guests, rather than unique humans or active users. Run `db:check`
against the intended environment first. `db:verify:fantasy` additionally checks
bot identity invariants while continuing to reject obsolete seeded managers.

Run `npm run db:audit:player-clubs -- <confirmed-Neon-branch-id>` after roster
maintenance and before locking a Gameweek. This command is read-only and refuses
an unmatched branch. It reports ambiguous eligible clubs, stale draft clubs,
historical raw-snapshot differences and missing references separately. Historical
differences can be expected because Points reads the deadline pool. An unavailable
retained player can legitimately have no pool reference; an entirely missing
deadline pool is reported separately. Ambiguous clubs, draft mismatches and missing
deadline pools return a nonzero exit code. Verify dated source evidence before
correcting a pool, and recompute the optimal team from the corrected candidate
pool before deciding whether its persisted result needs updating.

`verify-fantasy-persistence.ts` also rehearses real-world club changes through save
and baseline restore, no additional Fantasy transfer, and unavailable-save
rejection. An expired development fixture deadline is extended only inside its
rolled-back transaction. The fingerprint includes registrations so the rehearsal
must leave both Fantasy history and source registrations unchanged.

### Fantasy QA scenarios

Use a disposable Neon branch for lifecycle and League UI testing. Set
`DATABASE_URL` to that branch and set `FANTASY_SCENARIO_BRANCH_ID` to its exact
Neon branch ID. Scenarios, browser setup and rollback checks share
`scripts/database-target.ts`. They require an exact ID, the PP Dev project and
`neondb`. Both shared roots and `NODE_ENV=production` are refused. Pass
`--branch-id=<qa-branch>` to each rollback verification. Each reset runs in one transaction. A failed postcondition
rolls the whole scenario back.

Named resets generate two-tier squads and revisions from the first week.
Synthetic completed fixtures include unused players. Scored weeks receive a
synthetic deadline pool and optimal team. Ownership refreshes for both open
and scored weeks. These generated pools cannot repair real historical data.

List the available scenarios or apply one directly:

```bash
npm run db:scenario -- --list
npm run db:scenario -- gw1-before
npm run db:scenario -- gw1-live
npm run db:scenario -- gw1-final
npm run db:scenario -- gw2-live
npm run db:scenario -- gw2-final
npm run db:scenario -- gw30-live
npm run db:scenario -- gw30-final
npm run db:scenario -- league-empty
npm run db:scenario -- league-populated
npm run db:scenario -- --advance
npm run db:scenario -- --refresh --primary-team=<team-name> --primary-chip=triple_captain
```

Gameweek scenarios rebuild deterministic fixtures, selections, revisions,
player match points, team scores, and Overall standings for exactly 200 active
teams. Eight distinct valid squad templates provide varied player ownership
without regenerating 200 squads on every switch; deterministic lineup and
captain variations keep teams using the same template from producing identical
results. Fixture kickoff times, deadlines, statuses, scorelines, player minutes,
goals, assists, cards, saves, team totals, summaries, and persisted Overall
ranking are kept mutually consistent. A live scenario scores only players from
the one fixture already in progress and verifies that the target Gameweek
contains both zero-point and positive provisional team totals. Final scenarios
score every completed fixture, and locked selections carry the implemented
free-transfer balance into the open successor. Gameweek scenarios also clear
Private Leagues so each lifecycle baseline is repeatable.
`league-empty` and `league-populated` are fast overlays: they preserve the
current Gameweek/scoring state and only replace Private League data. Apply the
desired Gameweek scenario first, then a League overlay when testing a combined
state. The signed-in tester's most recently active team is selected by default;
use `--primary-team=<team name>` when an explicit signed-in team is needed.
The populated League state gives that tester four memberships (two owned and
two joined), uses member identities for every owner, and preserves realistic
creation and join order.
Before committing, each League overlay compares protected row counts, score
totals, Overall membership/standings, and a Gameweek summary checksum inside
the same transaction. Any unexpected lifecycle or scoring change rolls the
entire overlay back.

If a retained selection contains a retired tier or exceeds the current
Level 1 quota, preservation stops before writing. Use a named reset only on
a disposable QA branch where discarding that history is intended.

Named Gameweek scenarios are reset presets: they rebuild every team's Fantasy
history for a repeatable baseline. `--advance` is the progression mode. It
infers the next lifecycle transition from the database, prioritizing a
provisional Gameweek before the already-open successor:

```text
open GW N -> provisional GW N + open GW N+1 -> final GW N
```

Progression preserves the primary tester's saved selection for every existing
Gameweek, including lineup, bench order, captaincy, chip, transfer settlement,
and transfer revisions. Passing the deadline locks the current saved draft;
the resulting squad is carried into a new draft for the following Gameweek.
Scores are regenerated from the preserved locked selection, while the other
199 teams continue to use deterministic QA squads. Only changes already saved
through the Team screen are in PostgreSQL and can be preserved; an unsaved
browser draft is intentionally invisible to the runner. Use
`--primary-team=<team name>` when automatic signed-in-team detection could be
ambiguous. If that team joined after earlier Gameweeks, progression records an
empty locked selection and zero points for those missing weeks instead of
backdating its current squad. Like named Gameweek presets, progression clears
Private Leagues; apply the desired League overlay afterward when needed.

`--refresh` regenerates fixtures, player points, team scores, and standings for
the current lifecycle state without moving its Gameweek forward. It uses the
same primary-team preservation rules as `--advance`. For chip-specific QA,
`--primary-chip=triple_captain|bench_boost|wildcard|none` overrides the primary
team's target-Gameweek chip and updates its latest transfer revision. A Triple
Captain refresh prefers a live fixture involving the saved captain so the
multiplier is observable in the resulting score.

The scenario runner is intentionally destructive inside the selected Fantasy
season on its disposable branch. Do not point it at the shared development or
production branch. Use `npm run db:verify:fantasy` only when full invariant
verification is useful; routine scenario switching already performs the narrow
checks needed for fast UI iteration.

### Fantasy browser tests

Install Chromium once with `npx playwright install chromium`. Create a
disposable branch from the PP Dev `development` branch. Set
`E2E_DATABASE_URL` to the disposable branch's `neondb` connection URL and
`E2E_NEON_BRANCH_ID` to its exact branch ID in the shell. Run
`npm run test:e2e` and delete the disposable branch after testing.

Playwright verifies the project, disposable branch ID and database name, applies pending
workspace migrations to that branch, and loads `gw1-before` through the guarded
scenario runner. The test Gameweek uses the current tier rules so that squad
auto-fill and save validation agree. Playwright starts its own Next.js server
on port 3016 with build output under `.next-e2e`. The regular development
server can stay open, and `next build` can clean `.next` without deleting
the running test server's webpack cache.
The mobile Chromium suite covers captain persistence after reload, rejection
of a stale Team edit after the server deadline, and historical Gameweek Points
with a persisted English language preference. It checks that purchase guidance
disappears after a full squad is saved and that a closed season still shows
GW30 points and Overall ranks 1–100 without edit controls. Scored scenarios
use `gw2-final` and `gw30-final` and restore `gw1-before` after each test. The suite runs with one worker
because it changes shared Gameweek data on its disposable branch.
Open a failed run's `test-results/**/trace.zip` with
`npx playwright show-trace <path>`.
Use `npm run test:e2e -- --list` to check discovery without a database.

Add a Neon API key scoped to the PP Dev project as the GitHub Actions secret
`E2E_NEON_API_KEY` to enable the **Fantasy browser tests** workflow. Same-repo
pull requests and manual runs provision their own branch and delete it in
cleanup. Fork and Dependabot pull requests skip the job. When the secret is
absent, the workflow reports that the browser test was skipped. Failure traces
are retained for seven days.

### Optimal-team persistence workflow

Gameweek lock, finalization, and later score corrections persist the current
best possible legal team in the scoring transaction. After deploying the schema
that introduces this read model, run `npm run db:backfill:optimal-teams -- --branch-id=<confirmed-branch>`
for the configured season. Add `--gameweek=1` to limit a repair to one week.
Release automation uses the configured production branch ID. Status mismatches
are included. Missing pools, invalid rosters or inconsistent results roll back
the affected week and fail the command. Investigate the original deadline
snapshot before retrying. Never substitute current registrations.
The command logs each Gameweek before optimization. Solver attempts are bounded,
so an unexpectedly difficult pool fails the maintenance step instead of leaving
the release waiting indefinitely. It also refreshes saved results whose
algorithm-version marker is stale; bump `OPTIMAL_TEAM_ALGORITHM_VERSION`
whenever persisted output can change. The admin page reads only the saved result
and never runs the optimizer.

### Public football standings workflow

For public football standings, open `/admin/fantasy/standings`, select a
competition and season, and edit its tables. Link a table to a fixture season
to get club suggestions and counts from finished results. Save replaces the
full set for the selected season. Publish after saving, then select a published
season as the public default. Set a new default before unpublishing the current
one. Agents performing requested maintenance can call the server-only
`importStandingsTable` service after confirming the intended database branch.
Public reads may take up to five minutes to reflect a direct maintenance write.
The admin action invalidates the public cache immediately.

The development catalog includes Thai League 2 2025/26 and ACL Elite 2025/26
and 2026/27, with East and West tables under each ACL Elite season. Older
public `acl-elite-west` links open the combined ACL Elite view for that season
when there is no separately published West entry.

Migration `0036_single_table_standings` requires a coordinated release. It
adds revision tokens and removes source metadata and dedicated snapshot update
times. Migration `0037_grouped_standings` introduces grouped imports, and
`0038_remove_standings_table_limit` removes the upper limit on table count.
The admin form still uses the application's Server Action request size limit.
Complete the application rollout before importing snapshots with more than
twelve tables into a shared environment.

Coordinate migration `0039_unified_standings_editor` with the application
rollout. Pause edits while it copies the fixture-backed Thai League 1 table from
`competition_standings` into the shared snapshot. It also sets Thai League 1
2026/27 as the initial public default. Resume table edits after the application
uses the unified editor.

### Fantasy league standings workflow

Gameweek lock, finalization, and later score corrections rebuild current
Overall standings in the scoring transaction. A new schema deployment can run
`npm run db:rank:leagues -- --branch-id=<confirmed-branch>` for the configured
season after confirming the Neon branch. Seasons without
a provisional or final Gameweek are intentionally skipped. Run
`npm run db:verify:fantasy` afterward to verify membership, season, contiguous
rank, and Gameweek-marker invariants. The command stores every current Overall
rank, not only the Top 100 returned by the dialog.

## Working conventions

- Read `AGENTS.md` and the relevant project context document before changing an
  unfamiliar area.
- Keep database and external-source access server-only.
- Use `src/data` for reusable read models and `src/lib/fantasy` for deterministic
  domain calculations.
- Validate Server Actions against current database state and preserve selection
  snapshots, revisions, and audit context.
- Add or update tests whenever squad, lineup, transfer, chip, deadline, points,
  substitution, or auto-fill behavior changes.
- Keep user-facing Thai and English behavior aligned. The current translation
  system uses Thai source copy and a client-side dictionary; update both in the
  same change.
- Do not use `src/lib/fantasy-data.ts` as a new runtime source; it is legacy
  prototype data.
- Derive player ownership from `requireFantasyProfile`; never accept manager or
  team ownership from a client payload. Require `requireAdmin` on every admin
  read and mutation.
- Preserve expired/abandoned Guest Fantasy rows. Session or auth cleanup must
  not cascade into managers, teams, selections, scores, or standings.

## Verification checklist

Run the narrowest relevant check first, followed by the appropriate project
checks before handoff:

```bash
npm run test:rules
npm run test:email
npm run test:email-template
npm run test:auth
npm run test:maintenance
npm run test:observability
npm run types
npm run lint
npm run format:check
npm run build
```

Also confirm as applicable:

- database imports pass `db:verify:competition` and Fantasy counts are sensible;
- team and transfer changes reject invalid squads, expired deadlines, and
  exhausted chip uses;
- Gameweek recalculation handles zero-minute starters, captain fallback, Bench
  Boost, Triple Captain, and transfer deductions;
- optimal-team tests cover a legal 15-player result, normal captain scoring,
  score-ordered captain and vice-captain roles, the strongest legal bench,
  deterministic ties, upper-bound verification, and production-shaped sparse
  scoring across a full-sized player pool;
- loading, empty, error, pending, and success states remain understandable;
- Thai and English display modes work after a reload;
- Mobile below 768px, Tablet at 768–1279px, Desktop from 1280px, and a narrow
  360px viewport remain usable without document-level horizontal overflow;
- keyboard focus is visible and interactive controls have accessible names; and
- a production build passes after route, server, metadata, or integration work.

## Documentation ownership

| File              | Update when                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `README.md`       | Product orientation, current scope, routes, quick start, or documentation links change.       |
| `PRODUCT.md`      | Users, purpose, positioning, constraints, principles, or brand commitments change.            |
| `ARCHITECTURE.md` | Boundaries, routes, data flow, persistence, or security posture changes.                      |
| `DOMAIN.md`       | Fantasy vocabulary, rules, lifecycle, scoring, or ranking changes.                            |
| `DATA_SOURCES.md` | Source IDs, mappings, normalization, import, or verification changes.                         |
| `DESIGN.md`       | Product-wide brand, hierarchy, localization, accessibility, or responsive rules change.       |
| `UI_PATTERNS.md`  | A reusable composition or a Team/Points reference interaction changes.                        |
| `UI_REVIEW.md`    | Route maturity, reachable-state coverage, evidence, exclusions, or audit priority changes.    |
| `DEVELOPMENT.md`  | Toolchain, environment, commands, migration, verification, or documentation workflow changes. |
| `ROADMAP.md`      | Current scope, production blockers, next steps, or out-of-scope decisions change.             |
| `DECISIONS.md`    | A durable choice is made whose alternatives are likely to be reconsidered.                    |

## Reviewing the admin workspace

To update the Fantasy fixture schedule, open `/admin/fantasy/matches`, select a
Gameweek and a fixture, then choose **Edit kickoff**. Enter the changed kickoff
in Thailand time or select a status awaiting a confirmed kickoff. Record a
reason and the announcement link when available. Review the kickoff and
deadline preview before saving, then verify the fixture on `/fixtures` and the
change history on `/admin/fantasy/audit`. If an existing reminder campaign is
listed in the preview, recheck the gameweek in `/admin/fantasy/reminders`.

To publish a verified full-time Thai League 1 score, select the fixture in
`/admin/fantasy/match-operations`, enter both goal totals and choose **Publish
full-time score**. Check `/fixtures` for the selected competition round and check
the audit entry. When the Gameweek is provisional and the event data is ready,
use the whole-match JSON editor. The preview flags any change to the public
score before confirmation.

The Thai football calendar has a separate editor at `/admin/fantasy/thai-football`
with the existing admin sign-in and role. Local and deployed edits use that
environment's database and appear at `/thai-football`. Add or edit matches
by month, enter the competition as text, and record a source URL and a
highlights video URL when available. Publish the compatible calendar migrations through the normal
production release pipeline. The 2026 seed is development data.

Select a saved fixture and open **Check match score** to see what each enabled
source found before it checks score coverage. When it shows a possible name
mismatch, verify the fixture and publisher identity, then follow **Edit team
aliases** to save through the existing team alias editor. A matched fixture
with an unsupported competition needs score-reader coverage. Check the
fixture again after an alias change, then reload the public calendar to verify
the display. The diagnostic itself does not save a fixture, team alias, or
result.

Open **Import matches in bulk** at `/admin/fantasy/thai-football/import` to
paste JSON or open a UTF-8 JSON file. Use the example in the editor to prepare
a batch. Review new, changed, and duplicate rows, correct reported issues,
and confirm the preview. The import is limited to 300 matches and 500 KB per
batch. Existing match edits made since previewing require a fresh preview.

The calendar seed is in `neondb` on development branch `br-late-block-a1ewumjr`.
If a local Next.js process uses a QA database override, point a separate test
process at the seeded database to review the calendar with real matches.

The optional `/admin/fantasy/login` entry reads `FANTASY_ADMIN_PASSWORD` and
`FANTASY_ADMIN_PASSWORD_USER_ID` from that environment. Set the user ID to the
dedicated non-Guest `admin` account with a verified email in that environment's
database. Configure the password as a server secret. Keep the dedicated mailbox
eligible for the reminder test and keep provider and campaign gates in place.
Leave either variable empty to disable password sign-in. Rotating the password
or replacing the account ID invalidates existing password sessions after the new
configuration is deployed. Account-based admin sign-in is also supported.

The canonical `/admin/fantasy/login?p=…` URL accepts the same
`FANTASY_ADMIN_PASSWORD` as the form. URL-encode the value when building a
link. For example, encode a literal plus as `%2B`. The link works while the
password remains current, and failed attempts count toward the form's rate
limit. Treat the whole URL as a password. Browser history, infrastructure
access logs, and link preview services can expose it from the initial request.
Exclude the credential from any external access logs or analytics you configure.

Use the local `/admin/fantasy` workspace with an existing authorized admin
session. Check mode switching, URL-backed filters, loaded current values and
confirmation cancellation before exercising any mutation. Compare participant
counts with `npm run db:report:participants`. Full mutation/scoring scenarios
still require a confirmed disposable development branch; do not lock a real
Gameweek or change player stats merely to capture UI evidence.

The `/admin/fantasy/reminders` page reads the deployment's `DATABASE_URL`, lets
an admin choose the target Gameweek and an allowlisted audience, and renders at
most 50 masked candidates plus the shared bilingual preview. Verify the
environment badge before treating totals as Production counts. A campaign
snapshot is a database write. The administrator can send a single controlled
`TEST GWn` message to their own verified address before opening bulk delivery.
Manual five-recipient sends require a Production
deployment, the reminder-specific feature gate and secrets, a matching `SEND GWn`
confirmation, but no pre-send review checkbox. Sender/domain, unsubscribe, and
recipient-expectation checks remain operational prerequisites, not a per-batch
form acknowledgement. Never use a development/Preview
recipient count as the basis for a Production send. `src/lib/email` owns the
server-only idempotency, opt-out, suppression, and status transitions.

Admin operation buttons share `AdminActionButton` pending feedback. Use it inside
native Server Action forms, or pass a controlled `pending` state for transitions.
`AdminFilters` provides pending context for search/load buttons; `autoSubmit=false`
preserves submit-only filtering where needed. Run `npm run test:admin` for the
render-only idle, disabled, bilingual pending, and filter-context checks. Browser
QA of actual submissions must use read-only navigation or development-only fake
actions, never send mail or mutate Fantasy data merely to inspect a spinner.

## Fantasy persistence verification

After confirming the development branch, run:

```bash
node --conditions react-server --require ./scripts/windows-node-user-info-shim.cjs --import tsx ./scripts/verify-fantasy-persistence.ts --branch-id=<qa-branch>
```

This requires a complete squad in an open Gameweek and reviewed scored match data.
It rejects malformed/unknown-player saves, stale revisions, expired and locked
selections; verifies concurrent lock exclusion and database constraints; injects a
scoring failure; and rehearses classification and batched lock/carryover/scoring.
Every transaction rolls back and checksums verify all affected Fantasy tables.
It does not reset QA scenarios. On 2026-09-05, branch `br-green-queen-az934b4e`
passed; the 200-team lifecycle rehearsal used 41 SQL statements including
transaction and verification reads. Production migration was applied separately
on 2026-09-05 after the owner deployed the matching application release; see
`PRODUCTION.md` for the branch, journal, recovery reference, and verification.
Older writers do not supply its required season keys, so rollback must account
for application/schema compatibility.

## Dependency security checks

Audit both lockfiles with `npm audit`, `npm audit --omit=dev` and
`npm audit --prefix .github/release-cli`. On 2026-12-13 all three reported zero
known advisories after updating the locks, including cross-spawn 7.1.2. Review
the scoped ws and Vercel CLI config overrides as upstream pins change. The
isolated release environment uses Vercel CLI 69.1.0. Its optional support
packages require overrides including tar 8, undici 6 and minimatch 11. Check
the native CLI, the locked install and the candidate dry run before rollout.

### Historical fixes (2026-09-05)

The lockfile resolves `fast-uri` 3.1.7 and `qs` 6.16.0. A scoped override moves
`@esbuild-kit/core-utils` to esbuild 0.25.12, matching Drizzle Kit’s existing
esbuild generation instead of accepting the audit suggestion to downgrade
Drizzle Kit. `db:generate` still reads the schema successfully with no changes.
Both the complete dependency audit and production audit report zero known
vulnerabilities at verification time. Review/remove the scoped override when
Drizzle Kit drops the legacy loader.

Upstream advisories: [fast-uri](https://github.com/fastify/fast-uri/security/advisories/GHSA-f65p-4m7j-42xc),
[qs](https://github.com/ljharb/qs/security/advisories/GHSA-4mjr-xmp4-gh2g), and
[esbuild](https://github.com/evanw/esbuild/security/advisories/GHSA-67mh-4wv8-2f99).

## SEO verification

Run `node --experimental-strip-types --test scripts/tests/seo.test.ts` and
`node scripts/check-seo.mjs <origin>` for metadata/indexability changes. The
release workflow also runs the SEO unit tests. The HTTP check requires a running
server and performs no authenticated writes. `SEO.md` owns search and measurement
behavior.

### Two-tier rule versions

Migration `0023` adds `fantasy_gameweeks.tier_rules_version`. Confirm the target
Neon branch before applying it. Existing open/planned weeks adopt the two-tier
five-player allowance; closed weeks retain historical four-tier rules. The
migration is compatible with the previous application and preserves all team
and source records. Deploy the new application after the migration. Rolling
back application code after managers save under the new rules requires a
reviewed recovery plan because previous code enforces the old three-player cap.
Do not rewrite or rerun historical ranking publications to convert tiers.

Run `npm run db:verify:tiers -- --branch-id=<qa-branch>`
for the rollback-only integration check. It exercises real candidate reads,
a five-Level-1 save, rejection of a sixth, restoring a legacy baseline, locking,
scoring and carryover. It rejects the production branch, temporarily extends an
expired test deadline inside the transaction, then proves that every test write
rolled back using a database fingerprint.
