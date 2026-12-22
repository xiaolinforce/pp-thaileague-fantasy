# Production operations

## Current deployment

| Concern             | Production configuration                                   |
| ------------------- | ---------------------------------------------------------- |
| Public site         | `https://ppthaileague.com` on Vercel                       |
| Source branch       | GitHub `main`                                              |
| Database            | Neon `production` root in the `PP Prod` project            |
| Member sign-in      | Google OAuth and passwordless Email OTP                    |
| Bot protection      | Cloudflare Turnstile for Email OTP requests                |
| Transactional email | Resend → Mailjet from `no-reply@auth.ppfootball.net`       |
| User support        | `support@ppthaileague.com`, forwarded to the product owner |
| Monitoring          | Sentry Developer Free plus Vercel Runtime Logs             |

Development uses a separate project in `PP Dev`. Never copy member, session,
team, selection, score, league, or audit rows between environments.

### Domain cutover and recovery

Keep `ppthaileague.com`, `www.ppthaileague.com` and `fantasy.ppfootball.net`
as direct Production aliases. A Vercel wildcard redirect would bypass the
Guest handoff and legacy unsubscribe endpoint. Set both `BETTER_AUTH_URL`
and `NEXT_PUBLIC_SITE_URL` to `https://ppthaileague.com` without a trailing
slash. Keep the same Neon branch, auth secret and Google web client. Allow
both origins and their `/api/auth/callback/google` URLs in Google and both
hostnames in Turnstile during the transition. Keep the existing mail sender.

Check the new site's health and both sign-in methods. Verify old and www
links preserve the path and query, and check the old Guest session in its
original browser before starting a new Guest. See [SEO](SEO.md) for indexing.
If sign-in or handoff fails, promote the last known healthy deployment with
its original environment, check the old host directly, and restore both
Production URL variables before rebuilding. Never redirect the new host back
while the old one still forwards. Keep DNS verification and both API hosts.

### Public media storage

Connect the public `pp-thaileague-media-production` Vercel Blob store in
Singapore (`sin1`) to the application's Production environment with OIDC.
Vercel supplies `BLOB_STORE_ID` and the runtime OIDC token to new deployments.
Use separate stores for nonproduction news uploads. The build reads the same
`BLOB_STORE_ID` to let the Next.js image optimizer serve that store's
`images/news/` uploads; no extra variable is needed. A deployment built without
it loads uploads at their original size. Public news pages load other saved
image URLs directly.

The Home portrait manifest uses the original 50 WebPs under
`images/home-players-2026-27-v1/` and 35 additional WebPs under
`images/home-players-2026-27-v3/` in this public store. Development, Preview,
and Production read the same Blob URLs. Publish replacements under a new
versioned prefix and verify the files before updating the manifest. The app's
news upload and cleanup paths stay under `images/news/`.

News edits remove replaced files from the linked store after saving and
checking current image and source links on all news articles, including
drafts. The `news-media` schedule retries cleanup each day at 03:13 Bangkok time.
It checks files under `images/news/` and `videos/news/` that were uploaded more
than an hour ago. It also keeps motion for only the 200 newest articles with
video and returns older articles to their still cover. An original and its card
copy count as one and are deleted together, so up to 400 video files can remain.
Run the Production schedule on demand from Vercel's Schedules dashboard and
verify the `news_media_maintenance_completed` runtime log. Besides inspected,
deleted, and deleted-byte counts, it reports:

- `articlesWithVideo` before the run and `articleVideosRemoved`;
- `videosBefore`, `videosDeleted`, `videoBytesDeleted`, `videosRemaining`, and
  `videoBytesRemaining`, counted per file from the Blob listing;
- `videoSetsRemaining`, which counts an original and its card copy once;
- `videosPending` for recent uploads no ranked article uses, and
  `videosBlocked` for files another reference still needs or the app did not
  generate; and
- `videoLimitMet`, which is false with a warning-level log while more than 200
  video sets remain.

A `news_media_maintenance_failed` log may follow a committed removal. Those
articles already show their still cover, and the next run deletes the leftover
files. Historical audit URLs may refer to a deleted file.

## 2026-11-05 — Sentry incident follow-up

- Resolved `PP-THAILEAGUE-FANTASY-13` after the production Home multipart
  guard returned HTTP 400 with `Cache-Control: no-store`; no recurrence was
  recorded after 2026-10-21. Production runs `34c80cd`, which includes the fix.
- Resolved `1A` and `R`, the correlated database/render failures from the
  failed Dev cutover Previews. The stable `dev` alias still targets
  `dpl_6yknhvXUonim8ZZTGHSnARKYvMsp`; its public
  `/thai-league/2026-27/fixtures` route returned HTTP 200 with eight Gameweek 11
  fixtures. Unauthenticated `/fixtures` correctly redirected to onboarding.
- Resolved `17` and `18` after a read-only check on
  `br-late-block-a1ewumjr` confirmed `fantasy_gameweeks.tier_rules_version`,
  `fantasy_tier_reliefs`, and 25 applied migrations.
- Keep `1B` and `1C` open for recurrence: the session and database failures
  share a development trace from 2026-11-04; the current connection and schema
  checks pass. No retry or error-suppression change is justified yet.
- Keep development-only `12` and `G` open; their latest events are from
  2026-10-25, with no demonstrated production failure.
- `19` is a Facebook iOS injected-script failure, confirmed by its replay
  (Facebook 584.1.0, iOS 27.0.1). The new exact-signature filter and regression
  tests are prepared locally. Keep the issue open until deployment and an
  affected-browser check; desktop success alone does not prove recovery.
- The ten latest `auth-maintenance` check-ins passed, through
  2026-11-05 02:42 Bangkok time. The previous timeout issue and simulated
  test issue `15` were already resolved.

## 2026-11-04 — Separate Neon organizations

| Environment | Neon organization  | Project ID                     | Default branch ID            |
| ----------- | ------------------ | ------------------------------ | ---------------------------- |
| Production  | `PP Prod` (Launch) | `lingering-butterfly-08105579` | `br-floral-silence-azzesg4n` |
| Development | `PP Dev` (Free)    | `frosty-band-65544074`         | `br-late-block-a1ewumjr`     |

Both projects are in Singapore. The GitHub Production environment's
`NEON_PRODUCTION_BRANCH_ID` matches the existing Neon root and the public
Fixtures page returned HTTP 200 after the Dev switch.

Development was restored from its previous root with PostgreSQL 18.6. Counts
and row fingerprints matched across 50 tables, including the Drizzle journal.
The release verifier matched all 25 applied migrations to the repository with
zero pending. Sequence state matched, and `db:check` and a rollback-only write
probe passed through the pooled connection on the new root.

Local `DATABASE_URL` points to the new Dev root. The Vercel Preview secret
scoped to `dev` was updated to the same URL. Both Preview redeployments built
successfully, but the Fixtures route failed at runtime when the Neon HTTP
driver reported `TypeError: fetch failed`. The stable `dev` Preview alias was
reassigned to the previous deployment, `dpl_6cY1t2Ktcxb1h2egMCq4m1GTT45L`.
That deployment retains its original environment values and uses the old
`development` root `br-broad-recipe-azz9hbkx` in `PP Prod` while the new
Dev connection was investigated.

An isolated Preview later passed after the known-good `DATABASE_URL` was
written directly through the Vercel API. A Vercel Authentication and token
protected network probe reached the Neon HTTPS SQL endpoint. Before assigning
the stable `dev` alias to `dpl_6yknhvXUonim8ZZTGHSnARKYvMsp`, the public
Fixtures page displayed eight Gameweek 10 kickoff times matching a read-only
query on `br-late-block-a1ewumjr`. The stable alias displayed the same data
after assignment.

A manual snapshot of the old Dev root was captured at 2026-11-03 19:12:11 UTC
with no expiry. Multi-step restore created rehearsal branch
`br-still-dew-az6yazsk`. A read-only comparison matched 25 migration records,
240 fixtures, 30 gameweeks, and the fingerprint of all fixture rows between the
restored and original branches.

Twenty-eight pre-cutover Git Previews and the owner-approved unaliased CLI
Preview `dpl_6vs2NMTCaAkuwGU6xWSfX9YxcxYQ` were retired. Vercel listed no
remaining ready pre-cutover deployments for `dev`. The legacy database showed
only Neon service connections, the SQL Editor, and idle pooler sessions during
the final check.

The legacy Dev root and restore rehearsal branch were deleted. The `PP Prod`
project lists only the production root. The tested manual snapshot remains
available under Backup & Restore with no expiry. For recovery, use multi-step
restore to create a separate branch. Fixtures returned HTTP 200 in both Dev
Preview and Production after cleanup.

## 2026-10-26 — Tier-change allowance release and recovery

Owner-approved commit `856742a` was pushed to `main` and `dev`. Production
release [40224071991](https://github.com/xiaolinforce/pp-thaileague-fantasy/actions/runs/40224071991)
passed CI, staged production deployment `dpl_3sGdPjgyjcRtrxTmSAzcUqTmefWk`,
applied compatible migration `0024` on `br-floral-silence-azzesg4n`, and
verified 25 applied / zero pending migrations. Candidate and production
checks passed for liveness, database readiness, Rules and Privacy before and
after promotion. The existing optimal-team backfill was a no-op. The
pre-migration recovery reference is `2026-10-25 19:05:10.436 UTC`, subject to
Neon's retention window rather than a durable backup.

The authenticated Neon SQL Editor then recovered the 23 squads from source
review audit `99473d43-320c-4bf8-ad5a-1405f3eef88c`. A complete rollback
rehearsal passed; independent readback confirmed zero remaining rehearsal
events, relief rows and audits. The identical guarded operation committed at
`2026-10-25 19:08:21.846064 UTC` (26 October 02:08 Asia/Bangkok), creating
event `b4d3d636-7e9a-4acb-ad2d-1e95aa53c6b8`, 23 relief rows and 24 audits.
Batch audit `9700f483-c046-414c-976e-59c494ea31a4` retains the source reference,
per-team counts and all 23 protected-table fingerprints.

The operation asserted the production branch/database, open GW7 and future
deadline, unchanged 730 classifications, exact original/current 15-player
membership, valid pre-review Level 1 counts, no post-review saved revisions,
and agreement with the source audit's changed-member snapshots. It acquired
the season lock before Gameweek and selection locks. This maintenance batch
refuses changed squads rather than guessing their eligibility, and an existing
source event makes a retry a no-op. The reusable application recovery service
also handles subsequent saved removals using revision history.

All 23 squads (22 human/Guest and one bot) received relief: 13 have six Level 1
players, seven have seven, ItsMePP has eight, and two have nine. Independent
readback found zero grant/roster mismatches and zero unauthorized over-quota
GW7 squads. Every protected-table fingerprint matched, including player tiers,
draft and locked selections, transfer revisions, scores, standings and ranking
history. Only the event, relief and audit tables received data writes.

The actual production ItsMePP page displayed 8/5 with the allowance notice
after reload; its unchanged-team Save button no longer reported a quota error.
No production squad was edited for this check. Liveness returned HTTP 200 and
the new deployment's error-log scan through `2026-10-25 19:09 UTC` returned no
matching errors. This is bounded post-release evidence, not ongoing monitoring.

## 2026-10-13 — Independent Neon environment roots

The owner authorized replacing the three-branch ancestry with exactly two
independent roots in project `lingering-butterfly-08105579`, Singapore:

| Environment | Current branch ID            | Parent | Default | Preserved compute        |
| ----------- | ---------------------------- | ------ | ------- | ------------------------ |
| Production  | `br-floral-silence-azzesg4n` | None   | Yes     | `ep-empty-pine-azpofr24` |
| Development | `br-broad-recipe-azz9hbkx`   | None   | No      | `ep-rough-math-az3vmrh0` |

Schema-only roots were provisioned from each environment's own schema. Full
PostgreSQL backups were restored and rehearsed before cutover. Each final copy
used direct connections while all 48 application/journal tables were locked
against writes; the original compute was moved only after schema, per-table
data, sequence state, ownership and application ACL comparisons passed.
Production retained 48,734 rows and development retained 34,284 rows, with the
same aggregate data/sequence fingerprints before and after each compute move.
Accounts, sessions, selections, transfer revisions, scores, audit records and all
23 applied migrations were preserved separately for each environment.

CHECK constraint comparisons normalized only the equivalent PostgreSQL
varchar-array-to-text cast representations. The two provider-owned
`cloud_admin` default ACL entries were inherited from Neon rather than replayed
by `neondb_owner`; new roots use Neon's current system default grants, while
application/object privileges and ownership matched the source. The compute
move API was rehearsed on disposable branches and preserves endpoint hostnames,
role passwords and autoscaling settings. Its `branch_id` update field is
deprecated; this was a task-scoped operation, not a new runtime dependency.

The bounded write pauses/cutovers were 2026-10-12 18:03:11–18:04:27 UTC for
production and 18:05:00–18:06:14 UTC for development (2026-10-13 01:03–01:06
Asia/Bangkok). Vercel and local connection strings stayed valid. GitHub's
Production environment `NEON_PRODUCTION_BRANCH_ID` was updated to
`br-floral-silence-azzesg4n` after owner-confirmed GitHub Mobile reauthentication.
Migration `check` and `verify` confirmed 23 applied migrations and zero pending.
Competition verification passed on both roots; Fantasy verification passed on
production. Development's existing Optimal Team integrity issues remain:
one scored Gameweek has no result, and one stored result has a mismatched
status. All-table checksum equality with the pre-move inventory confirms these
persisted issues were preserved, not introduced by the root migration.
Production liveness and the database-backed public Rules page returned HTTP 200;
local Rules and the unchanged local database connection also passed.

Encrypted full backups and manifests are retained outside Git at
`C:/Users/piyaw/.codex/backups/pp-thaileague-fantasy/neon-root-20261013`.
The final `production-final-root.dump.dpapi` and
`development-final-root.dump.dpapi` were decrypted in memory and matched their
recorded SHA-256 hashes before deleting retired branches. Windows DPAPI binds
these backups to this Windows user profile; recover the custom-format dumps with
`ProtectedData.Unprotect(..., CurrentUser)` before `pg_restore`. Keep that
profile available for recovery. Neon also retains manual production snapshot
`snap-dry-fire-az3ca284` (`production-root-verified-20261013`), created at
2026-10-12 18:07:32 UTC; history retention remains six hours and no recurring
snapshot schedule was configured.

After verifying backups, new targets and endpoint ownership, the retired
`br-tiny-shape-azrvakql`, `br-green-queen-az934b4e` and
`br-nameless-salad-azzeaa2c` (`production_old_2026-09-03 00:13:32 +07:00`)
were deleted. Final Neon API inventory contains exactly the two roots above.
Historical operation entries below retain the branch IDs used at the time;
use the current IDs above for new operations.

## 2026-10-09 GW4 opening-match points

The owner approved importing Ratchaburi 6-0 Sukhothai, fixture `37441`, into
production. Batch `gw4-ratchaburi-sukhothai-20261009` asserted branch
`br-tiny-shape-azrvakql`, database `neondb`, the scheduled fixture with no
existing stats, unchanged player identities/locked positions, and the fresh
registered/selected player set. It took the season lock before fixture and
Gameweek locks. A complete rollback rehearsal passed before the commit.
The pre-write recovery reference is `2026-10-09 15:19:03.970678 UTC`, subject
to the branch's configured restore window.

The committed transaction marked the fixture finished, stored 60 reviewed
player-stat and point rows (32 appearances, 28 non-appearances), and retained
the event timeline, source references and one audit entry. Read-back checks
confirmed 101 total player points with no approved-preview/breakdown mismatch.
See `DATA_SOURCES.md` for source interpretation.

After the owner explicitly approved the remaining lifecycle operation, the
authenticated admin lock completed successfully. Production read-back verified
GW4 `provisional` with `score_complete=false`, 388 locked selections, 388
provisional team scores, and 388 refreshed Overall standings. GW5 is `open`
with 388 carried-forward drafts. GW4 average/highest points are 6/32. Team
score arithmetic and status checks found no mismatches; all 60 imported player
results and 101 player points remained unchanged. GW4 was not finalized while
its other fixtures remain unplayed. No development data or application code
was changed.

## 2026-10-09 GW4 schedule correction

The owner requested a production schedule review. Batch
`fixtures-gw4-schedule-20261009` corrected Ratchaburi–Sukhothai (`37441`)
from 19:00 to 18:00 and moved the open GW4 deadline from 17:30 to 16:30
on 2026-10-09 Asia/Bangkok, following the live official Thai League API.
The other seven GW4 fixtures and all eight GW5 fixtures already matched.

The authenticated Neon SQL Editor transaction asserted production branch
`br-tiny-shape-azrvakql`, database `neondb`, the exact old values, open GW4
state, a future corrected deadline, and absence of locked selections,
player-pool snapshots, or target match statistics. It acquired the existing
exclusive Fantasy season lock before the Gameweek and fixture locks. A complete
rehearsal passed and rolled back before the same operation was committed.

Three audit entries preserve full before/after values and the source URL.
Transaction hashes verified that unrelated competition and Fantasy history,
including frozen reminder snapshots, were unchanged. The competition and
Fantasy verification scripts passed against production after the commit.
The recovery reference in the batch audit is
`2026-10-09 08:53:33.643516 UTC` (15:53:33 Asia/Bangkok), subject to the
configured Neon history window. A fresh API comparison also confirmed all 16
GW4/GW5 kickoffs and both 90-minute deadlines.
Development was not changed. No deployment is required; direct maintenance
reaches the five-minute competition and fixture caches on their next refresh.
Live Production verification confirmed 18:00 on `/fixtures` and 16:30 on
`/team` after the caches refreshed.

The existing frozen GW4 reminder campaign retains its original 17:30 snapshot
and five recipients, with none marked sent. The sender rejects a campaign when
its deadline snapshot differs from the current Gameweek deadline, so that
campaign cannot continue after this correction. No reminder snapshots were
rewritten and no emails were sent by this maintenance operation.

## 2026-09-13 GW2 match scoring

The owner authorized a production-only import for fixtures `37420` and
`37421`: Chonburi 2-3 Rayong and PT Prachuap 1-0 Sukhothai. The transaction
asserted Neon production branch `br-tiny-shape-azrvakql`, database `neondb`,
the expected unplayed fixture state, provisional GW2 state, and absence of
existing target match statistics. A complete rehearsal passed and rolled back
before the identical transaction was committed.

Production now records 184 reviewed player-stat and point rows, 63 confirmed
appearances, and explicit zero-minute results for every other registered or
locked-selection player from the four clubs. Fixture point totals are 63 and 69. The batch wrote 184 row-level audit entries and one batch audit entry under
`gw2-sep13-two-matches-20260913`.

The import retained every existing Fantasy position. Official registration
`2026:3627` remains displayed as `เวโรจน์ ป้อมบุบผา`, retains his Fantasy
forward position, and receives one point for seven minutes. No goalkeeper was
substituted; the recorded save counts are Kevin Ray Mendoza 1, Wichaya
Ganthong 2, Wattanachai Srathongjan 1, and Kittipun Saensuk 3.

The authenticated admin finalization action recalculated all 279 locked GW2
team selections and marked every score row final at 2026-09-13 23:06
Asia/Bangkok. The resulting Gameweek summary is average 31 and highest 49;
stored team totals range from 0 to 49. GW3 remains open. Post-write verification
found no missing result among the 49 distinct selected player/fixture
combinations from the four clubs. Development was not changed and no
application deployment is required.

## 2026-09-12 GW2 match scoring

The owner authorized a production-only import for fixtures `37422`, `37423`,
and `37424`. The transaction asserted Neon production branch
`br-tiny-shape-azrvakql`, database `neondb`, the expected unplayed fixture
state, provisional GW2 state, and absence of existing target match statistics.
A complete rehearsal passed and rolled back before the identical transaction
was committed.

Production now records the three final scores, 224 reviewed player-stat and
point rows, 94 confirmed appearances, and explicit zero-minute results for the
remaining registered or selected players from the six clubs. The three fixture
point totals are 64, 67, and 75. The batch wrote 224 row-level audit entries and
one batch audit entry under `gw2-sep12-three-matches-20260912`.

The authenticated admin scoring action then recalculated all 279 locked GW2
team selections. All scores remain provisional because GW2 is still in
progress. The resulting Gameweek summary is average 27 and highest 49; the
stored team totals range from 0 to 49. Post-write SQL verification found no
selected player from the six clubs without a match result. Development was not
changed and no application deployment is required.

## 2026-09-12 official roster reconciliation

Production `br-tiny-shape-azrvakql` was reconciled in one transaction to the
645-player Thai League tournament 224 roster. The operation created 154 player
masters and 164 registrations, reused 13 reviewed identities, normalized three
temporary registration source IDs, and closed three registrations absent from
the latest official roster. It added 155 Fantasy players, reactivated nine, and
assigned Level 4 from GW3 to the 155 players without an effective tier.

GW3 remains open. Its player-pool snapshot was intentionally left empty so the
normal lock operation captures the final eligible roster at the deadline.
Historical player pools, rankings, selections, scores, and standings were not
changed. One removed player, Soffan Sanron, remains in two current GW3 drafts;
the maintenance operation marks him unavailable without editing either team.

Post-transaction checks found 645 active registrations and 645 available
Fantasy players, with every active registration using the official Thai League
source and no missing or stale official ID. `db:verify:competition` and
`db:verify:fantasy` passed against production. The operation wrote 662
administrative audit rows. No application deployment is required; the cached
competition dataset refreshes within five minutes. The source snapshot and
identity decisions are documented in `DATA_SOURCES.md`.

## 2026-09-04 ACL fixture schedule maintenance

The owner authorized `fixtures-acl-schedule-20260904` on both environments.
Development `br-green-queen-az934b4e` was updated and verified first; production
`br-tiny-shape-azrvakql` was then updated through the authenticated Neon SQL
Editor. Each atomic transaction asserted the branch ID, season, all 29 exact
old fixture values, planned Gameweek states, and absence of target match stats
before updating 29 kickoffs/statuses and four Gameweek deadlines. See
`DATA_SOURCES.md` for the reviewed announcement, affected matches, and deadlines.

Pre-write restore timestamps recorded in the audit log are
`2026-09-04 15:50:23.144208 UTC` for development and
`2026-09-04 15:52:47.337102 UTC` for production. These timestamps are recovery
references subject to the configured Neon history window, not separate backups.
Both branches have 34 batch audit records, including full before/after values
and the source links. Transaction assertions verified unchanged unrelated
fixture fields, Gameweek fields, selection snapshots, selections, team scores,
and player match stats. Original matchweek assignments are preserved.

Development passed `db:verify:competition` and `db:verify:fantasy`. Production
SQL verification at `2026-09-04 15:53:30 UTC` found zero target or deadline
mismatches and 240 fixtures with no unknown kickoffs. The full-season
external-ID/matchweek/UTC-kickoff/status fingerprint matched development:
`20f849d8488f7a0043dc280a1bc40620`. The npm database verifiers ran on development
only; production was checked through SQL and in-transaction assertions.
No application deployment is required. Existing competition caches refresh
within their five-minute lifetime.

## Transactional email operations (2026-09-04)

### Manual lineup reminders

GW3 operational record (18 September 2026, Bangkok): the Production
`previous-unsaved` audience was frozen at 16 eligible members. An admin-only
app self-test to the owner's verified address was delivered; its Reply-To and
signed unsubscribe confirmation page were checked. The live one-click POST
was not exercised to avoid opting the owner out; token verification passed
local tests and the POST route was code-reviewed. Four manually confirmed
batches (5 + 5 + 5 + 1) reached 16 `delivered` webhook statuses, with zero
pending, skipped, failed, uncertain, bounced, complained, or suppressed rows
at the final check. The Resend account showed no provider suppressions before
the send. `REMINDER_SEND_ENABLED` was set back to `false` in Production config;
verify the new deployment is promoted before treating bulk sending as disabled.

Migration `0022` adds recipient snapshots, opt-out/suppression state, and
delivery/webhook audit. Do not enable `REMINDER_SEND_ENABLED` until all steps
below are complete. Committing or deploying code does not send any reminder.

1. Confirm the intended Neon branch ID and backup/recovery point. Apply the
   reviewed compatible migration to development first, verify the admin page,
   then apply it to Production before deploying code that reads the new tables.
   Production's recorded Neon branch is `br-floral-silence-azzesg4n`; verify it
   again immediately before the migration. Never run `db:migrate` against an
   unconfirmed connection string.
2. Use a dedicated verified reminder sender/domain or subdomain in Resend,
   separate from `no-reply@auth.ppfootball.net`. Check Resend's current DKIM/SPF
   verification and a valid DMARC policy, correct branded HTTPS site URL,
   working `REMINDER_REPLY_TO`, and account quota/headroom. A paid plan or
   verified DNS does not guarantee inbox delivery. A separate API key in the
   same Resend account does not separate account-wide quotas; use a separate
   account if that isolation is needed. Do not change the OTP sender or its
   Resend/Mailjet fallback.
3. Configure a dedicated `REMINDER_RESEND_API_KEY`, `REMINDER_EMAIL_FROM`,
   `REMINDER_REPLY_TO`, a strong separate `REMINDER_UNSUBSCRIBE_SECRET`, and
   `RESEND_REMINDER_WEBHOOK_SECRET` in
   Production only. Register a Resend webhook for
   `https://ppthaileague.com/api/webhooks/resend-reminders` covering
   `email.delivered`, `email.bounced`, `email.complained`, `email.suppressed`,
   and `email.failed`. Check the signed endpoint, unsubscribe page, and
   one-click POST from a controlled test address. The Admin page can send one
   real `[TEST]` email only to the signed-in admin's freshly verified address,
   without creating a recipient campaign or requiring the bulk-send gate.
   Check that message's provider status, Reply-To, signed unsubscribe page,
   and one-click behavior before enabling the bulk-send gate. Keep
   `AUTH_EMAIL_HASH_SECRET` stable; changing it invalidates frozen email hashes.
4. Review the Production audience count and preview. Default is previous-GW
   explicit complete save without a target-GW save; Guest, bot, unverified,
   unsubscribed, and locally suppressed members are excluded. Confirm recipient
   expectation and applicable privacy/legal basis. Reconcile historical
   provider suppressions before the first campaign; local suppression rows are
   populated only from webhooks received after this feature is deployed.
5. Only after all checks, set `REMINDER_SEND_ENABLED=true` in Production and
   redeploy. Create the campaign snapshot on the Production admin page, verify
   its count, then use the `SEND GWn` confirmation for each five-recipient batch.
   No review checkbox is required; the checks above remain operational
   prerequisites. No cron exists. Watch provider acceptance, delivery,
   bounces, complaints, suppressions, and account quotas after each batch.
   `accepted` means Resend accepted the API request, not inbox placement.
   Stop if the deadline passes, complaint/bounce rates rise, or an `uncertain`
   or stale `sending` row appears. Check Resend by message ID before any manual
   recovery; this workflow intentionally does not auto-retry ambiguous sends.
6. To halt future batches, set `REMINDER_SEND_ENABLED=false` and redeploy.
   This does not recall messages already accepted by Resend. Retain campaign
   metadata only as long as operationally necessary and handle deletion
   requests under the privacy policy.

Always read the live Gameweek deadline from the Production Admin preview.
The workflow refuses to create or send a campaign after that deadline.

Mailjet sender `*@auth.ppfootball.net` is Active. Vercel DNS hosts its separate
Mailjet ownership TXT, `mailjet._domainkey.auth` DKIM and `auth` SPF records;
Mailjet's DNS check reports SPF/DKIM OK. Existing Resend and support-forwarding
records remain in place. Local, Preview `dev`, and Production are configured
with `AUTH_EMAIL_PROVIDERS=resend,mailjet` and the verified sender above.
Environment changes take effect only on a new deployment.

| Shared account allocation                  | Resend daily/monthly | Mailjet daily/monthly |
| ------------------------------------------ | -------------------- | --------------------- |
| Local + Preview `dev` (one development DB) | 10 / 100             | 20 / 200              |
| Production (separate DB)                   | 90 / 2,900           | 180 / 5,800           |

Warning starts at 80%; a provider is skipped at 90% of either allocation.
Budgets count app-accepted messages in UTC; they do not query provider billing
or reserve capacity atomically. Check provider dashboards for account-wide
usage, rejected messages and sends outside this app before raising limits.
The email option becomes unavailable only when every configured provider is
at its stop threshold or has recently failed. A request-time failure shows
the same temporary message; Google remains an alternative. After a failure,
availability can retry after 60 seconds; quota resets follow UTC boundaries.

Sentry alert `3945024` ("Notify ItsMePP") listens to captured events in this
project across all environments, filtered by `area=transactional_email`.
It notifies the owner's existing Sentry account at `piyawach.p@hotmail.com`,
throttled to once per issue per hour. Events cover near quota, quota stop,
provider failure, fallback, total unavailability, recovery, and audit-write
failure. Notifications use Sentry's mail service, independently of app email
providers. Keep Sentry ingestion/notification quotas and account email enabled.
This is request-driven detection, not a scheduled provider-quota poll.

Local Mailjet OTP delivery was observed in the owner's Gmail inbox. The
synthetic `notification_test` event triggered the Sentry rule on 2026-09-04;
Sentry history confirms the action, while Hotmail inbox receipt was not inspected.

## 2026-09-04 bot participant maintenance

Migration `0015` and batch `opening-2026-27-20260904` were applied to Neon
`production` (`br-tiny-shape-azrvakql`) for open GW1 before its
2026-09-04 17:30 Asia/Bangkok deadline. The batch created 100 bot managers and
teams, 100 distinct valid auto-filled squads, 1,500 selection-player snapshots,
100 initial revisions, 100 Overall memberships, and 100 `create_bot_team` audit
entries. The post-import report counted 158 season teams: 58 human/Guest teams
and 100 bots. These are team counts, not active-user counts.

The development rehearsal verified idempotency, scoring, rankings, and
carryover and rolled back all test participants. Production import verification
passed for the bot records, identities, squads, revisions, and memberships;
the health endpoint remained healthy. No scores or historical selections were
created. GW1 had not been scored, so Overall ranks remain pending under the
existing ranking lifecycle. Bot squads remain unchanged unless separately
requested, apart from the normal Gameweek carryover.

The pre-migration restore timestamp was 2026-09-04 05:00:28 UTC, within the
then-configured six-hour Neon history window. Runtime deployment remained at
`1134cd2821be783301a1d3513373c6b88965c512`; this additive schema/data operation
does not require a UI deployment. Bot support source is recorded in commit
`82108a9`.

**Resolved configuration mismatch:** Following explicit owner authorization,
the two stale production `fantasy_tier_definitions` rows were corrected on
2026-09-04 at 05:06 UTC: Level 3 from 3 to 6 slots and Level 4 from 6 to 3.
The resulting 3/3/6/3 allocation matches the deployed executable rules and the
2026-09-03 decision. Both changes and their `reconcile_tier_slot_metadata`
audit entries committed in one transaction; the pre-change restore timestamp
was 2026-09-04 05:06:18 UTC. Full `db:verify:fantasy` checks then passed on
both production and development, and the production health endpoint remained
healthy. Production retained 158 teams, including the 100 bot participants.

## 2026-09-04 player display-name maintenance

The owner explicitly authorized two Thai player-name corrections on development
and production. Production branch `br-tiny-shape-azrvakql` was confirmed in the
Neon console and with `current_setting('neon.branch_id', true)`; the pre-write
restore timestamp was `2026-09-04 10:27:19.708656 UTC`.

The atomic operation changed only `players.full_name_th` and `updated_at` for
Jude Soonsup-Bell and Hugo Boutsingkham and inserted two
`correct_player_thai_name` audit entries. Stable IDs, English names, Thai short
names, registrations, rankings, and historical Fantasy records were preserved.
See `DATA_SOURCES.md` for the approved names and batch identifier.

Development passed `db:verify:competition` and `db:verify:fantasy`. Production
was updated through the authenticated Neon SQL Editor because the Vercel
production environment pull redacts its sensitive database connection value.
Production verification read back both new names and two audit entries and
confirmed 550 players, 462 active registrations, 240 fixtures, 16 clubs, and
30 Gameweeks. The hash of every player's ID, English full name, Thai full/short
names, and active flag matched the expected roster with exactly the two name
changes. The full npm database verifiers were run on development only.

The owner subsequently approved the review's six character-data corrections
and eight common-name changes. Batch `player-thai-names-20260904-review14`
was applied atomically to each branch with stable-ID and exact old-value
guards, adding fourteen audit entries per environment. Three Thai short names
were also corrected. The production pre-write restore timestamp was
`2026-09-04 10:46:12.33492 UTC`.

Both development database verifiers passed again. Production SQL verification
at `2026-09-04 10:49:05.3662 UTC` read back all fourteen names and audit entries;
the roster fingerprint was `f0d6bdc424ebc1af25e762c17b342bbf`, matching the
expected development result. A separate hash of all player fields except Thai
full/short names and `updated_at` was unchanged before and after the operation.
The counts remained 550 players, 462 active players/registrations, 240 fixtures,
16 clubs, and 30 Gameweeks. The two historical inactive players stayed inactive.

## 2026-09-04 GW1 first-match scoring and GW2 opening

The owner authorized batch `gw1-pattani-bg-20260904` on both Neon branches.
Development `br-green-queen-az934b4e` and production
`br-tiny-shape-azrvakql` were checked before writes. The operation was first
rehearsed in rollback transactions, then committed independently in each
environment. Production used the authenticated Neon SQL Editor. The
pre-write restore timestamp was `2026-09-04 15:15:03.11773 UTC`, within the
then-configured six-hour history window.

Each branch received 46 reviewed match-stat and points records, the 0-0
finished fixture result, Matheus Costa's official registration and Level 3
effective GW2, and 49 import audit entries. Sources and owner decisions are
recorded in `DATA_SOURCES.md`. The authenticated existing admin lock action
then locked GW1, recalculated team scores and Overall standings, opened GW2,
carried squads and transfer entitlements forward, and recorded `lock_gameweek`.
GW1 remains provisional (`score_complete=false`); seven fixtures are scheduled.

Production verification through `2026-09-04 15:26:30.7104 UTC` confirmed:

- 197 locked GW1 selections with 197 provisional scores and Overall standings;
- 113 nonempty squads and 84 empty selections, with 197 GW2 drafts carried over;
- all original GW1 player snapshots unchanged and no carryover mismatch;
- zero player-stat, score-breakdown, team-score, or standing mismatches;
- 413 total team points, a rounded average of 4 among nonempty squads, and a
  highest score of 15; and
- GW2 open with deadline `2026-09-11 16:30 Asia/Bangkok`.

Development had 23 empty squads and therefore 23 zero-point provisional scores.
Its competition and Fantasy database verifiers passed, as did all 97 Fantasy
rule tests. The complete 46-player scoring fingerprint matched both branches:
`916e49e745534ef79a8e04a1bbe1e32a`. Production SQL checks independently verified
team lineup, bench, captain, transfer, and total points against persisted match
results, and standings against team scores. Full npm database verifiers were
run on development only. The production Team page showed GW2, the deadline,
and Costa as Level 3 with one GW1 point. The minimum-appearance convention is
documented in `DOMAIN.md` and the bilingual rule content.

**Opening-transfer correction:** End-to-end verification found that the lock
action had deducted 44 points from one production team despite the existing
GW1 unlimited-transfer rule. `settleTransfers` did not receive the
`openingGameweek` flag already used by draft allowance and validation. The
source fix now passes that flag when saving and locking selections, with a
regression test for 13 transfers against two free transfers. Rule tests, types,
lint, format checks, and the production build passed. These source changes are
in the workspace and have not been deployed by this maintenance task.

Batch `gw1-opening-transfer-settlement-20260904` corrected the affected locked
selection's transfer deduction, its team score, its Overall standing, and the
GW1 average atomically, retaining before/after audit data. Its restore timestamp
was `2026-09-04 15:25:38.713956 UTC`. The team's total changed from -44 to 0;
rank 197 remained correct because all other teams had positive scores or tied
at zero with fewer counted transfers. Net transfer counts, historical
revisions, free-transfer entitlements, player snapshots, and GW2 drafts were
preserved. Development had no affected deductions. Both branches now have zero
GW1 transfer deductions, and the production Points page shows the corrected
team total and average. Subsequent score recalculation reads the corrected
locked selection; this data correction does not depend on deploying the patch.

## 2026-09-05 GW1 four-match scoring

The owner authorized batch `gw1-sep5-four-matches-20260905` for development
`br-green-queen-az934b4e` and production `br-tiny-shape-azrvakql`. Both branch
IDs and target fixture pre-states were checked before writes. The development
write was rehearsed in a rollback transaction, committed, and verified before
the production transaction ran through the authenticated Neon SQL Editor. The
production pre-write state was recorded in Neon query history at approximately
`2026-09-05 15:35 UTC`, inside the configured recovery window.

Each branch now has finished results and 179 reviewed player-stat and point
records across fixtures `37415`–`37418`: 126 appearances, 53 unused substitutes,
and 289 total player points. Fixture totals are `37415`=77, `37416`=66,
`37417`=70, and `37418`=76. Score breakdown checks returned zero mismatches.
Douglas Souza has 60 minutes and seven points; Patrick Valverde has a penalty
goal, a straight red card, and three points. Source decisions, the three
unresolved Rasisalai lineup identities, and the scoring fingerprint are
recorded in `DATA_SOURCES.md` and the database batch audit.

The authenticated admin scoring action recalculated GW1 teams and Overall
standings after the import. Development has 200 provisional team scores, an
average of 12, and a high score of 20. Production has 197 provisional team
scores, an average of 19, and a high score of 36. Production verification read
back branch `br-tiny-shape-azrvakql`, all four finished results, 179 rows, 126
appearances, 289 points, zero breakdown mismatches, and one batch audit. The
development competition and Fantasy database verifiers passed, as did all 100
Fantasy rule tests. GW1 remains provisional while the remaining three fixtures
are unplayed, and GW2 remains open for team changes.

## 2026-09-07 GW1 completion and finalization

The owner authorized a production-only roster reconciliation and the final
three GW1 match imports. The transaction ran through the authenticated Neon SQL
Editor after asserting production branch `br-tiny-shape-azrvakql`, GW1's
provisional state, and the absence of existing target stats. It committed 135
reviewed match-stat rows and matching point breakdowns, 18 official registration
changes, ten Level 4 assignments effective from GW2, eight guarded shirt-number
changes, and 172 administrative audit entries. Eight previously absent official
identities were added to the player master. The three fixture point totals are
77, 64, and 65, or 206 player points. `DATA_SOURCES.md` records the source pages,
events, save counts, and owner-reviewed scoring decisions.

The roster reconciliation also made the three previously unmatched Rasisalai
entries from fixture `37416` resolvable. A guarded follow-up added their three
zero-point match rows and four audit entries: Chotika Mueanta and Paripan Wongsa
were unused, while Piyawat Petra played 22 minutes and received one yellow card.
An assertion confirmed that none belonged to a GW1 Fantasy selection, so the
already finalized team scores and standings required no recalculation.

A second completeness check covered every locked GW1 selection, rather than
only the reviewed match sheets. It found 20 selected players without a match
row, including Airfan Doloh and Jirawat Thongsaengphrao. Production records them
as reviewed zero-minute, zero-point results. The write added one audit entry per
player plus a batch entry; zero missing selected-player results remained, and
team scores, automatic substitutions, captaincy, and standings were unchanged.

The authenticated Gameweek action then recalculated every locked GW1 selection,
applied automatic substitutions and captain fallback, rebuilt Overall standings,
and finalized GW1 at `2026-09-07 09:55:12.65 UTC`. Production verification
confirmed:

- GW1 is `final` with `score_complete=true`, an average of 34, and a high score
  of 59; GW2 remains `open`;
- all eight fixtures are finished, with 383 player-stat rows for the Gameweek;
- all 197 team scores are Final;
- 158 automatic substitutions were applied across 94 teams, and one team used
  its vice-captain because the captain did not play;
- the official active-registration count is 481, and all ten new Level 4 players
  are available from GW2; and
- the reviewed edge cases read back as Nuttee -1, Sanrawat -1, Bhumchanok +1,
  and Atikhun -2. Goalkeeper save totals also matched the official feed.

The development database was not changed. The database operation requires no
schema migration. A separate source change makes the Points dialog show the
zero-point appearance row together with card or other scoring rows for a player
whose recorded minutes are zero; deployment follows the normal release flow.

## Release checklist

The guarded Actions workflow is active. Use [RELEASE.md](RELEASE.md) for normal
`main` releases, migration compatibility reviews, verification and recovery.
The manual checklist below is reserved for a deliberately coordinated release;
do not independently deploy/promote around the Actions migration/readiness gate.

1. Merge and verify the target commit on `dev`.
2. Confirm the intended migration is already committed and tested against the
   Neon `development` branch.
3. Take or identify a Neon restore point before a Production schema or source-data write.
4. Apply each forward migration to the Neon `production` branch before promoting
   code that depends on it. If it breaks older writers, prepare the replacement
   deployment first and pause writes across the migration/promotion interval.
   Never rewrite migration history.
5. Fast-forward or merge the reviewed commit to `main` and wait for the Vercel
   Production deployment to become Ready.
6. Check `/`, `/api/health`, `/privacy`, `/terms`, authenticated `/team`, Google
   sign-in, Email OTP, Vercel runtime logs, and Sentry for release/source-map
   errors. Confirm `ppthaileague.com` points to the new Current deployment.
7. If a release fails, check schema compatibility before promoting a previous
   Vercel deployment. For a migration that breaks older writers, coordinate a
   write pause and the application/schema transition; an application rollback
   alone is insufficient. Preserve logs and restore or forward-fix Neon only
   after identifying the exact affected interval.

## Account support and recovery

- Email OTP and Google are the recovery methods; the product stores no passwords.
- Ask the user to retry the same verified email first. Never request an OTP,
  Google password, session cookie, or recovery code through support.
- Confirm only the minimum information needed to locate an account. Do not send
  database IDs, IP addresses, user agents, or provider tokens to the requester.
- For a suspected takeover, preserve auth and audit evidence, revoke active
  sessions for the exact account, and document the reason before making any
  identity change.
- Privacy, deletion, abuse, and access requests go to
  `support@ppthaileague.com`. The product owner is the current escalation owner.
- ImprovMX forwards the `support` alias on `ppthaileague.com` to the product
  owner's inbox. Verify forwarding from an external account before publishing
  a support address change, and set the Production `REMINDER_REPLY_TO` to the
  same address when an override is configured.

## Daily automation and retention

Vercel Schedules calls `GET /api/cron/auth-maintenance` daily at 02:17
Asia/Bangkok, subject to the plan's jitter window. The route requires the
Production-only `CRON_SECRET` and deletes only:

- expired sessions;
- expired OTP verification rows;
- rate-limit rows whose last request is more than two days old; and
- privacy-safe email delivery metadata older than 90 days.

Accounts and every Fantasy manager, team, selection, score, transfer, league,
and audit row are intentionally preserved. Sentry receives an
`auth-maintenance` check-in for every authorized execution. Review it weekly and
investigate any failed or missing run alongside the Vercel Schedules execution
history and Runtime Logs.

The `fantasy-ownership` entry in Vercel Schedules calls
`POST /api/cron/fantasy-ownership` with the Production `CRON_SECRET` as a
bearer header. The `43 2,8,14,20 * * *` schedule uses Asia/Bangkok and
matches 02:43, 08:43, 14:43, and 20:43, subject to the plan's jitter window.

The route reconciles persisted player ownership for open Gameweeks from
complete active Guest/member teams, excluding bots, abandoned identities,
and incomplete drafts. Selection saves and restores keep those rows updated
transactionally between runs. A successful run invalidates the ownership
cache and logs `fantasy_ownership_refreshed` in Vercel.

Execution failures return HTTP 500 and send a Sentry exception tagged
`job=fantasy-ownership`. The [Production alert](https://itsmepp.sentry.io/monitors/alerts/6411865/)
emails the owner for new or regressed issues with this tag. Check the Vercel
Schedules execution history for missing or failed runs, and use Vercel Runtime
Logs to investigate requests that reached the app.

For cutover, use **Run Schedule** for the Production schedule outside the
scheduled window. Verify a successful run in the schedule's history and the
`fantasy_ownership_refreshed` log with `scheduler=vercel`. Then delete the
[legacy cron-job.org job](https://console.cron-job.org/jobs/8976068). The
route accepts the optional `OWNERSHIP_CRON_SECRET` during cutover so the legacy
job can keep running until Vercel is verified.

## Monitoring cadence

Browser, Node and Edge share the static trace lifecycle so Sentry SDK 11
applies the transaction scrubber to the entire event, including child spans.
When upgrading the SDK, verify a local transport with synthetic sensitive
fields before enabling a different trace mode. After release, check runtime
logs for warnings about ignored transaction callbacks.

Sentry #13 investigation (2026-10-23): seven new `POST /` failures occurred on
2026-10-21 at 14:40:10–20 UTC on release `d3834c7`, deployed on 2026-10-19 at
16:58 UTC. The exact Next.js error is emitted while decoding native multipart
forms containing unknown action references. Home only invokes actions through
the JavaScript client, so its proxy now rejects unsupported multipart POSTs
without `Next-Action` with 400 before rendering. Historical request logs had
expired under Hobby retention; automated traffic versus a stale client remains
unconfirmed. Do not suppress this error in Sentry or resolve #13 before the
guard is deployed and checked. Sentry #15 was resolved as an intentional local
`pending-qa` simulated failure.
Local production-build verification returned 400 with `no-store` for a native
multipart `$ACTION_ID_missing` submission, 200 for Home GET, and Next's normal
404 with `x-nextjs-action-not-found: 1` for an unknown fetch-action ID. Request
guard tests, Fantasy/observability tests, types, lint, formatting and build passed.

Sentry monitors `https://ppthaileague.com/api/health` for application
availability, groups uncaught errors by release, and emails the account owner
for high-priority new issues, regressions, failed/missed Cron runs, and outages.
Production events are isolated with the `production` environment tag. Session
Replay is error-only, buffers 10% of Production sessions, and masks text,
inputs, and media; the SDK does not collect
cookies, request/response bodies, query values, headers, database values, user
details, or local variables.

Daily during an open Gameweek:

- Sentry error/outage issues, auth-maintenance monitor status, and sampled traces;
- Vercel function errors, latency, structured timing logs, and recent 5xx responses;
- successful Google and Email OTP sign-in from a non-admin test session;
- Resend delivery failures, suppressions, and quota consumption; and
- Neon compute/database availability and connection errors.

Before each deadline:

- verify the next Gameweek deadline and fixture coverage in Production;
- run the read-only competition and Fantasy verification commands against the
  confirmed Production branch;
- confirm the published ranking/tier version and player availability changes;
  and
- verify that support email forwarding is operating.

Stop sending OTP email and investigate abuse if request volume, failure rate,
or Turnstile rejection rises unexpectedly. Keep configured provider limits
below the provider plan allowance; add a reviewed fallback provider before
raising the limit.

## Competition-data maintenance

The official Thai League roster and fixtures remain authoritative. Runtime
pages never fetch live source data. The product owner is the current operational
owner and reviews updates before every Gameweek, plus after a postponement,
registration change, or correction.

If the official source is unavailable or structurally changed, do not publish a
partial import. Keep the last verified snapshot, record the freshness date,
delay the update, and tell users when deadlines or scoring may be affected.
Follow the stable-ID, preview, transaction, provenance, and verification
workflow in `DATA_SOURCES.md`; Production writes always require explicit target
confirmation and authorization.

## Admin access and audit retention

- The default role is `member`; no public UI may grant `admin`.
- An existing administrator may promote a specific verified account only after
  confirming its normalized email and recording who approved the change.
- Use a narrowly scoped Production transaction and verify the resulting role.
  Never promote by display name or provider account ID.
- Remove admin access when it is no longer required.
- Preserve Fantasy admin and League audit records for the full season and at
  least one year after the season closes. A future deletion policy must retain
  enough history to reproduce standings and investigate corrections.

## Incident response

1. Classify the impact: availability, authentication/email, data integrity,
   unauthorized access, or source-data correctness.
2. Stop the smallest affected write path. Preserve Sentry issue/event and
   release links, Vercel logs, Neon evidence, deployment IDs, timestamps, and
   the responsible commit.
3. Restore service by promoting a known-good deployment or applying a reviewed
   forward fix. Do not experiment directly on Production.
4. For database incidents, use Neon point-in-time restore to a separate branch
   first, compare the affected rows, and only then decide whether to restore or
   repair Production.
5. Notify affected users through the public site/support channel when impact is
   material. Never include secrets or personal data in status text.
6. Record the root cause, affected interval, recovery, and preventive action.

## Still required before public entries open

- Product-owner acceptance and freeze of the 2026/27 rules, tiers, deadlines,
  chip limits, and season configuration.
- Review of competition/player/club data usage and the published legal text by
  an appropriately qualified reviewer.
- A decision on the production Thai/English URL and SEO model.
- More automated database, Server Action, source-adapter, and end-to-end tests.
- A named backup drill and incident rehearsal before the first live deadline.

## Production release: audit hardening (2026-09-05)

The owner pushed commit `98581cd69d89a85860297072eeffe577da9c7464` to `main`.
Vercel deployment `dpl_7RNLFxBrF6k87tAKptP5tpCmvqNX` was Ready and assigned to
`fantasy.ppfootball.net`, but production still had migration 0015. The owner then
authorized production migration and verification. Development had already passed
migration 0016 and the full persistence rollback rehearsal.

Neon production `br-tiny-shape-azrvakql`, database `neondb`, was confirmed through
SQL. Preflight found no invalid season references, invalid bench assignments,
duplicate bench orders, or duplicate captains. The authenticated Neon SQL Editor
applied the exact committed `0016_medical_carnage.sql`, its Drizzle journal entry,
and a `schema.migration.0016` admin audit record in one atomic DO statement. The
wrapper asserted the branch and previous migration, locked the season rows and
affected tables, and checked original row counts and checksums before completion.
The migration statement completed in 358 ms; post-migration verification was at
`2026-09-05 12:04:33.120521 UTC`.

The pre-write restore timestamp is `2026-09-05 12:04:32.820992 UTC`, subject to
the six-hour Neon history retention verified in Backup & Restore. This is a
time-limited recovery reference, not a separate permanent backup. The migration
SHA-256 recorded in Drizzle and the audit log is
`a849f85db8280491956842e2b673f86aa2e5b76a7192efd7963d2a8bb3ebc78f`.

All 394 selections and 3,390 selection members were preserved; checksums of all
pre-existing columns matched before and after. Both required season columns,
six migration indexes, and six validated constraints were present, with zero
selection/member season mismatches. A separate production transaction verified
a compatible member insert, rejection of null/invalid seasons, null bench order,
and duplicate bench order. All test writes rolled back, and the member checksum
remained identical. Existing scores and revisions numbered 197 and 232.

Authenticated browser checks loaded Team, Points, the highest-scoring squad,
Leagues, the top-100 standings, and Fixtures. No browser exceptions or failed
requests were observed during the instrumented Points/Leagues/Fixtures flows.
Vercel returned no error/warning logs for this production deployment from
`2026-09-05 12:04:33 UTC` through `12:12:08 UTC`.
All eight public Thai/English document URLs
returned 200 with localized titles and security headers. `/api/health` returned
200; an unauthenticated readiness request correctly returned 401. These checks
did not submit a real squad change, create a league, send an OTP, or repeat a
fresh OAuth sign-in. No additional application deployment was needed to activate
the migration, and no environment variables or production feature gates changed.

`/api/health` remains the public liveness monitor. Operators can
probe `/api/health/ready` using the existing CRON_SECRET Bearer credential for
database readiness. Expect 401 without authorization, 200 when the dependency
responds, and 503 when unavailable. Configure such a monitor separately; do not
place the credential in a URL. Since 2026-09-06 the document routes use the same
database-backed layout as the game and may be unavailable during a database
outage. CSP includes the current Turnstile, Google and Sentry browser requirements;
recheck it when adding external browser integrations.

## 2026-10-03 SEO measurement setup

Search Console sc-domain:ppfootball.net was DNS-verified in the owner's existing Google account and registered in GSC Wizard. Keep the Vercel TXT verification record. GA4 property PP Thai League Fantasy (557241764), web stream Fantasy production web (16010183369), measurement ID G-BRD4T65GNK uses Thailand reporting time and THB. Enhanced measurement is disabled; the application sends explicitly filtered events after consent. See SEO.md for indexability, measurement and post-release checks.

The foundation shipped as `4c66600` through Production release #106 and passed
the production HTTP SEO checks. The Fantasy URL-prefix Search Console property
is linked to GA4, the sitemap was accepted, and a consented Incognito visit was
visible in GA4 Realtime on 2026-10-04. `SEO.md` records measurement limits and
the PageSpeed baseline. No database migration accompanied this release.

## 2026-10-11 player club data maintenance

The owner authorized all proposed player club fixes and a code commit.
Production Neon branch `br-tiny-shape-azrvakql`, database `neondb`, was confirmed
before rehearsal and commit through the authenticated SQL Editor. Batch
`player-club-corrections-20261011` changed 22 Zulj GW5 draft clubs and one
verified Anucha GW1 deadline-pool club. There was no schema migration.

The guarded transaction locked the season and affected Gameweeks, checked
official registration evidence, the exact expected row counts, the complete
GW1 optimizer input and persisted optimal team. A rollback rehearsal passed;
the same transaction then committed. Its pre-write recovery reference is
`2026-10-10 17:29:02.756198 UTC`, subject to Neon history retention, not a
permanent backup. All 23 audit entries retain the original row and corrected
row for review or targeted reversal.

Checksums preserved scores, standings, revisions, locked selections, player
stats, other pool rows and team metadata. The canonical GW1 optimizer remained
identical at 110 points. Independent readback confirmed 23 Ratchaburi Zulj GW5
members (22 corrected plus one already correct), zero Buriram GW5 members and
the Rasisalai Anucha pool row. A production-wide selected-player audit found
zero active draft club mismatches, ambiguous active clubs or missing complete
deadline pools. The 44 GW3/GW4 raw Zulj snapshots and 48 retained unavailable
references are intentional historical/replacement cases; see `DATA_SOURCES.md`.

The application changes were verified locally with 144 Fantasy tests,
localization tests, types, lint, formatting, production build and a development
database rollback regression for save, restore and deadline locking. A removed
development-only UI fixture covered both languages and desktop/mobile states.
No application deployment or push accompanied this maintenance: historical
pool-based kit display and the availability fixes require deploying the code.
