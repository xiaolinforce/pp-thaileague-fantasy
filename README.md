# PP Thai League Fantasy

PP Thai League Fantasy is a Thai-first, responsive Thai League 1 Fantasy
Football prototype built with Next.js 16, Drizzle ORM, and Neon Postgres. It
reads reviewed competition data from PostgreSQL, provisions an empty opening
draft for each account, applies the agreed Fantasy rules, calculates
provisional/final Gameweek scores, and presents Classic league standings.

## Current scope

- Thai League 1 season 2026/27.
- Passwordless Email OTP, Google OAuth, and device-bound Guest accounts through Better Auth.
- One manager identity per account, with one automatically provisioned empty team draft per season.
- Landing, team selection, transfers, points, leagues, fixtures, standings, profile,
  settings, public rules/help, and internal Fantasy administration screens.
- Visitors can browse the home summary, Thai League fixtures, match details, and
  the league table before signing in. Start playing opens `/start-fantasy`. Team,
  Points, and Leagues appear in the navigation once a Guest or member session
  starts. Direct links to those pages also offer the sign-in choices.
- Thai source interface with an English display preference persisted per member
  account and stored on the current device for Guests.
- Fifteen-player squads, valid FPL-style formations, two player tiers with at
  most five Level 1 players, Thai-player limits, automatic substitutions, captain/vice-captain, Triple Captain, Bench
  Boost, Wildcard, free transfers, and transfer-point deductions capped at 12
  points per Gameweek.
- Tier-guided squad auto-fill that completes vacant slots without changing the
  current formation or lineup roles, targets five Level 1 players when feasible, prefers
  likely first-choice goalkeepers and foreign players, then randomizes among
  high-quality players from the published projection, using persisted player
  popularity as a final preference after 30 human teams are counted, while
  preserving captaincy and keeping the result editable until the manager saves.
- Persisted per-Gameweek player popularity for direct Player Market reads,
  transactional save/restore updates, and reconciliation every six hours.
- Real Overall and invite-only Private Classic leagues with owner controls,
  membership limits, audit history, and persisted latest Overall ranks.
- Internally marked bot managers with saved auto-filled squads, normal Overall
  participation and scoring, and separate internal participant counts.
- FPL-inspired scoring without bonus/BPS or Defensive Contributions, with a
  Thai Fantasy-specific 10 points for a goalkeeper goal.
- Read-only access to the final team, points, fixtures, and standings after the
  last Gameweek closes.
- Reviewed competition and player data persisted in Neon before runtime, with
  the official Thai League roster owning current eligibility.

Authentication and server-side admin roles are implemented. The verified
Production domain now has Google and Email OTP enabled with public privacy and
terms pages. See [Production operations](PRODUCTION.md) and
[Roadmap](ROADMAP.md) for the remaining controls required before public entries
open.

## Routes

Admins use `/admin/fantasy/match-operations` to import results and finalize scores.
The Gameweek report is available at `/admin/fantasy/match-operations/report`.
Deployments can optionally enable password sign-in to a dedicated admin
account via the form at `/admin/fantasy/login` or its `p` query parameter.
See [Development](DEVELOPMENT.md#reviewing-the-admin-workspace).
Existing `/match-operations` and `/match-operations/report` links redirect to
the corresponding admin pages with the selected Gameweek and fixture.
Use `/admin/fantasy/match-operations` to publish full-time Thai League 1 scores
and import match statistics and Fantasy points.

| Route                          | Purpose                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `/`                            | Public home: Fantasy deadline, fixtures, next Thai football day, top six, and news.         |
| `/start-fantasy`               | Account/Guest onboarding and sign-in.                                                       |
| `/upgrade`                     | Upgrade the current Guest while preserving its team when possible.                          |
| `/team`                        | Lineup, captaincy, chips, player discovery, and squad revisions.                            |
| `/points`                      | Gameweek score and category breakdown.                                                      |
| `/leagues`                     | Overall standings plus Private League creation and joining.                                 |
| `/leagues/[id]`                | Member-only standings and owner/member League controls.                                     |
| `/fixtures`                    | Thai League 1 fixtures by Gameweek, with live scores for supported matches.                 |
| `/thai-football`               | Thai football fixtures and results by Bangkok month, with live scores where available.      |
| `/standings`                   | Featured standings by default and a selector for published competitions and seasons.        |
| `/news`                        | Public bilingual news with search, multi-team filters, and scrolling results.               |
| `/news/[slug]`                 | Published article with team tags, an optional image, and source links.                      |
| `/profile`                     | Account details, the public team name, or Guest upgrade.                                    |
| `/settings`                    | Interface language preference for the current identity/device.                              |
| `/rules`                       | Public beginner introduction and rules generated from the executable Fantasy configuration. |
| `/help`                        | Public Facebook and email support, plus privacy and terms links.                            |
| `/privacy`                     | Public bilingual privacy policy and data-rights contact.                                    |
| `/terms`                       | Public bilingual service and fair-play terms.                                               |
| `/admin/fantasy`               | Admin overview with season-team counts and pending operations.                              |
| `/admin/fantasy/live-scores`   | Enable live score providers for both calendars in fallback order.                           |
| `/admin/fantasy/participants`  | Team directory, read-only details at `/[id]`, and Gameweek player points at `/[id]/points`. |
| `/admin/fantasy/gameweeks`     | Gameweek status, locking, and finalization.                                                 |
| `/admin/fantasy/reminders`     | Admin-only recipient preview, frozen campaign, and guarded manual batches.                  |
| `/admin/fantasy/optimal-team`  | Best possible legal team from each completed Gameweek's results.                            |
| `/admin/fantasy/matches`       | Edit kickoff times, correct player statistics, and manage highlights links by fixture.      |
| `/admin/fantasy/standings`     | Edit tables for any competition and season, publish them, and set the website default.      |
| `/admin/fantasy/news`          | Create, preview, edit, publish, and unpublish bilingual news.                               |
| `/admin/fantasy/thai-football` | Add, edit, and import Thai football matches with audit history.                             |
| `/admin/fantasy/players`       | Current player search, effective tiers and Thai status.                                     |
| `/admin/fantasy/audit`         | Paginated administrative operation history.                                                 |

Manage provider team identities at `/admin/fantasy/live-scores/teams`.

## Getting started

Use the Node.js and npm versions pinned in `package.json`, then install
dependencies and create the local environment file:

```powershell
npm ci
Copy-Item .env.example .env.local
```

Add the pooled connection string for the populated Neon `development` branch,
apply any schema migrations, verify its data, and start the application:

```bash
npm run db:check
npm run db:migrate
npm run db:verify:competition
npm run db:verify:fantasy
npm run dev
```

Open [http://localhost:3006](http://localhost:3006). `.env.local` is excluded
from Git. A schema-only database is intentionally not populated by repository
scripts; competition or Fantasy data changes use a reviewed task-scoped
operation against the intended Neon branch.

## Database workflow

- Production uses the `PP Prod` Neon organization and development uses
  `PP Dev`. Each environment has its own project and default root branch.
  See `PRODUCTION.md` for the project and branch IDs and recovery evidence.
  Temporary QA branches must be removed after testing.
- Local development uses the Neon `development` branch.
- Vercel Production must use a separate Neon `production` branch through
  `DATABASE_URL`.
- Add Drizzle table definitions to `src/db/schema.ts`.
- Generate and review migrations with `npm run db:generate`.
- Apply committed migrations with `npm run db:migrate`, testing development
  before production.
- Inspect the configured database with `npm run db:studio`.
- Use the guarded `npm run db:scenario -- <name>` runner on a disposable Neon
  branch for fast, repeatable Gameweek and Private League UI states; see the
  [Development guide](DEVELOPMENT.md#fantasy-qa-scenarios).
- Use `npm run db:scenario -- --advance` to lock and score the primary tester's
  saved team, preserve its transfer history, and carry it into the next
  Gameweek draft without replacing it with a preset squad.

Competition rosters, classifications, effective tiers, ranking versions, and
season setup are maintained in the database with source provenance and audit
context. Repository scripts do not rebuild or overwrite that source data. A
real account or Guest receives an empty opening draft and chooses all 15
players before the first save. Standings include account-owned teams,
historically preserved Guest teams, and explicitly provisioned bot teams.
Bot identities are tracked internally; saved squads use the same scoring
and Gameweek lifecycle.
The League ranking command backfills current Overall standings only after a
provisional or final Gameweek exists; normal scoring recalculation keeps those
latest rows current afterward. Runtime Overall reads fetch the current team's
stored rank and the Top 100 rather than aggregating the full season.
All player mutations derive the team from the current server session; admin
mutations additionally require `role=admin`.

## Authentication setup

Copy `.env.example`, generate the Better Auth secrets, and apply migration
`0003` to the confirmed development branch. Email OTP is enabled only when
`AUTH_EMAIL_ENABLED=true`, both Turnstile keys exist, and at least one email
provider is configured. Delivery preference is Resend, then Mailjet; the server
moves to Mailjet when Resend is near quota or returns a safely retryable hard
failure. Google is enabled separately with
`AUTH_GOOGLE_ENABLED=true` and its OAuth credentials.

If delivery fails, the website shows a temporary email-unavailable message
instead of asking for an unsent OTP. Sentry owns operational email alerts.
See `PRODUCTION.md` for sender verification, shared-account budgets, and the
alert rule; local and Preview share the development database budget.

Keep `AUTH_PRODUCTION_READY=false` until the public domain, OAuth verification,
privacy policy, and terms have been reviewed. The production gate disables
both Email OTP and Google even if their individual flags are set.

## Deadline email preview

Run `npm run email:dev` and open `http://localhost:3007` to inspect the
Thai-first/English deadline-reminder template with editable sample props. Run
`npm run email:preview` to write HTML, plain text, and metadata to the ignored
`outputs/email-preview` directory. These Phase 1 commands use sample values only;
they do not read the database or send email.

Authorized admins can also open `/admin/fantasy/reminders` to choose a
Gameweek and a built-in audience, inspect privacy-masked candidates from that
deployment's database, and preview the shared bilingual message. The page
can send one controlled test to the signed-in admin's verified address,
then freeze a recipient snapshot and, after explicit confirmation,
send up to five reminders per click. Sending is disabled unless the Production
deployment has `REMINDER_SEND_ENABLED=true` and all required sender/webhook
secrets. It never uses cron. Use the Production deployment for Production counts;
local and Preview deployments read their own configured `DATABASE_URL` and
cannot send reminders. See `PRODUCTION.md` for the rollout checklist; committing
this code alone does not migrate Production or turn on sending.

## Quality checks

```bash
npm run test:rules
npm run test:email
npm run test:email-template
npm run test:auth
npm run types
npm run lint
npm run format:check
npm run build
```

## Project documentation

- [Product](PRODUCT.md) — users, purpose, positioning, constraints, principles, and brand commitments.
- [Architecture](ARCHITECTURE.md) — routes, boundaries, data/write flow, and persistence.
- [Fantasy domain](DOMAIN.md) — vocabulary, squad rules, transfers, chips, scoring, and lifecycle.
- [Data sources](DATA_SOURCES.md) — provenance, identifiers, import order, and verification.
- [Design guide](DESIGN.md) — stable product-wide UI, localization, responsive, and accessibility rules.
- [UI patterns](UI_PATTERNS.md) — reusable compositions and the Team/Points reference contracts.
- [UI review status](UI_REVIEW.md) — route maturity, state inventory, evidence, and audit backlog.
- [Development guide](DEVELOPMENT.md) — setup, commands, database workflow, and checks.
- [Roadmap](ROADMAP.md) — current prototype, production blockers, next steps, and exclusions.
- [Production operations](PRODUCTION.md) — releases, recovery, retention, monitoring, and incidents.
- [Decision log](DECISIONS.md) — durable choices and their consequences.
- [Agent instructions](AGENTS.md) — non-negotiable contribution rules for coding agents.

## Deployment note

Configure `DATABASE_URL` and all auth secrets separately for every Vercel
environment. Never expose server secrets with a `NEXT_PUBLIC_` prefix; the
Turnstile site key is the intentional exception because it is public by design.

Rules, Help, Privacy and Terms use the same database-backed `(app)` layout as the
game routes so their shell receives the current manager identity and navigation
state in the initial render. Interface language follows the account or device
preference; separate `/en/…` document routes are not published.

## Search and measurement

See [SEO.md](SEO.md) for public search routes, Search Console, consented GA4 events, and verification commands.
