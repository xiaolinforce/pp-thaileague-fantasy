# Roadmap

## Current prototype

- Thai League 1 2026/27 competition data imported into Neon Postgres.
- Thai-first responsive landing, squad, transfers, points, leagues, fixtures,
  profile, settings, public rules/help, and internal Fantasy administration screens.
- Client-side Thai/English display preference persisted per member manager and
  stored on the current device for Guests.
- Email OTP, Google, and device-bound Guest identities with 30-day sliding sessions.
- Provider-neutral Thai-first/English deadline-reminder email presentation with
  local React Email preview and deterministic HTML/plain-text rendering.
- Admin-only deadline-reminder review with Gameweek selection, four server-owned
  audience definitions, masked candidates, a frozen recipient snapshot,
  unsubscribe/suppression tracking, and guarded manual batches. Production
  migration and sender/webhook activation are separate operational steps.
- Account-owned managers and season teams; new teams begin with an empty opening draft and choose all 15 players.
- Fifteen-player squad, two tiers (up to five Level 1 players), formation, club, nationality, deadline, transfer,
  captaincy, and chip validation.
- Published-ranking-weighted, randomized auto-fill for vacant squad slots.
- Internally marked bot teams with one-time owner-requested auto-fill, normal
  Overall/scoring participation, permanent history, and separate internal counts.
  Later bot team changes require explicit owner instructions; no scheduler is enabled.
- Pure player-points and team-score engines with automatic substitutions.
- Provisional and final Gameweek recalculation.
- Admin-only persisted best possible legal team for scored Gameweeks, backed by
  deadline player-pool snapshots and a Production GW1 reconstruction.
- Effective tier changes, Thai-status corrections, reviewed Fantasy assists,
  stat overrides, transfer revisions, and application-level admin audit entries.
- Identity-based tier-change relief, progressive removal and scheduled
  reclassification events, with unchanged transfer charges and historical scores.
- Versioned preseason player ranking with contiguous overall/position ranks,
  source confidence, reviewed tier edits, and preserved publication history.
- Persisted latest Overall ranks with a Top 100 read model, plus invite-only
  Private Classic standings with transactional owner/member limits, owner
  controls, and audit history.
- Verified database-backed competition and Fantasy data with source provenance.
- Published Thai-football tables by competition and season at `/standings`,
  with a configurable default, shared table editor, and manual update history.
- Public bilingual Thai football news and a manual editorial workflow for
  authorized admins.

## Production readiness blockers

These are required before the prototype can safely become a public, writable
Fantasy service:

1. Completed 2026-09-03: verified the Production and sending domains, published
   privacy/terms pages, configured Google OAuth, and approved
   `AUTH_PRODUCTION_READY`.
2. Account recovery/support, abuse response, retention, and daily expired-auth
   cleanup are documented and implemented. Sentry now provides external error,
   Cron, and uptime notifications; provider quota alerts and broader auth/email
   business-event observability remain.
3. Review the admin role assignment process and audit retention policy.
4. The maintenance schedule, upstream failure behavior, and current operational
   owner are documented. Source terms review, automated freshness reporting,
   and external alerting remain.
5. Backup/recovery, migration promotion, rollback, monitoring, and incident
   procedures are documented, and Sentry supplies application alerts. A named
   recovery drill remains.
6. The mobile Chromium suite covers saving a captain, saving across the
   deadline, and historical Gameweek Points in Thai and English. Expand
   automated coverage to other Server Actions, database invariants, and
   source-data maintenance.
7. Public SEO metadata, beginner guidance, season fixtures, shared-shell keys and
   server-translated Points are implemented. English remains a same-URL display mode, not separate SEO routes. Continue migrating the remaining
   game screens from the compatibility translation boundary to explicit keys.
8. Review privacy, terms of play, competition/player data usage, club identity,
   and abuse controls.
9. Run a full rules acceptance review with the product owner and freeze the
   season configuration before opening entries.

Better Auth session checks and the admin role boundary are implemented. The
production-readiness environment gate is an intentional launch control, not a
substitute for those authorization checks.

## Prepared next steps

- Move season/tournament IDs and Fantasy season selection into a central season
  registry rather than repeating a slug or identifier across scripts/actions.
- Extend database-backed integration coverage for concurrent Private League
  create/join/remove/delete workflows.
- Review low-confidence preseason projections and add stable-ID source matches
  or approved manual adjustments before production entry opens.
- Add import fixtures and adapter tests so upstream schema drift fails before a
  database write.
- Separate admin correction services from the App Router action file as the
  operational surface grows.
- Make Gameweek transitions explicit, including whether the currently unused
  `locked` status becomes a real phase.
- Reconcile prototype price/form/watchlist presentation with a documented,
  persisted product model.
- Extend explicit localization to further game surfaces when they become
  public/shareable experiences.
- Add observability around imports, recalculation, admin correction, and failed
  mutations.

## Later capabilities

- Persisted recipient snapshots, Production-backed manual delivery, unsubscribe
  persistence, provider suppression filtering, idempotency, and delivery audit for
  deadline reminders; notifications for player availability and reviewed score
  changes.
- Structured player availability, suspension, and injury data.
- Approved live or scheduled match-stat ingestion and score review workflows.
- Historical seasons and season rollover without rewriting prior records.
- Additional Thai competitions through reusable competition and Fantasy season
  configuration.
- Public team, player, fixture, and league share pages where privacy permits.

## Out of scope for now

- Payments, prizes, gambling, or cash competitions.
- Live minute-by-minute match commentary.
- Head-to-head or cup Fantasy formats.
- Automated player price changes without an approved pricing model.
- Native mobile applications.
- Writing corrections back to Thai League or Transfermarkt.

## Admin workspace delivered 2026-09-04

- Dedicated admin sidebar and six operational pages with participant/team
  browsing, seven-day save/revert activity, current data editors and audit history.
- Explicit confirmations and transactional audit records for lock/finalize.
- Bot and account management remain read-only; online-user tracking, bot
  scheduling, and automatic source ingestion are not part of this workspace.
