# Guarded production release

## Database target — 2026-10-13

Production now uses independent Neon root `br-floral-silence-azzesg4n`.
GitHub's Production environment `NEON_PRODUCTION_BRANCH_ID` matches this ID;
the `DATABASE_URL` secret remains valid because its compute endpoint and role
password were preserved. Read-only migration `check` and `verify` confirmed all
23 applied migrations and zero pending after cutover. No deployment or migration
was applied as part of the root migration. See `PRODUCTION.md` for recovery and
data verification. The activation evidence below retains its historical IDs.

## Activation status — 2026-09-05

Automatic production releases are active. GitHub's default branch is `main`;
its `Production` environment permits only `main` and contains the required
variables and encrypted secrets. The approved Vercel token is scoped to this
project only and expires on 2027-09-06. Auto-assign Custom Production Domains
is disabled and the runner restores that setting after promotion.

[Production run 33972826869, attempt 2](https://github.com/xiaolinforce/pp-thaileague-fantasy/actions/runs/33972826869/attempts/2)
passed on 2026-09-05 at 14:59:25 UTC for application commit `4fd100d`.
It confirmed production `br-tiny-shape-azrvakql`, all 17 migration hashes and
zero pending migrations; apply and verification passed without new schema writes.
Candidate `dpl_5LHAjc39HnMKMHxCDNJBxb35grkE` passed liveness, authorized readiness
and Thai/English document checks, then promotion and the exact public alias
check passed. Team, Points, Leagues and Fixtures also loaded in the existing
authenticated browser session after promotion. No application browser errors
or Vercel runtime warnings/errors were found in the sampled verification window.

The first attempt stopped before promotion on readiness HTTP 401. Re-saving the
same approved readiness credential to both platforms resolved the mismatch;
the second attempt passed. Cron credentials and maintenance scheduling were
unchanged. Future token expiry/rotation must update the GitHub secret before
running another release.

Local release/rules/email/auth/observability/localization/readiness tests,
TypeScript, lint and production build passed. The development rollback rehearsal
confirmed that a second migration's SQL failure reverts prior DDL, data and the
first migration's journal insert. All 17 original journal rows were preserved;
the wrong-branch check also rejected a development connection with production
configured as its expected target. Repository-wide formatting still reports
pre-existing warnings in `DATA_SOURCES.md` and the Points `player-token.tsx`.

## One-time setup

1. In GitHub Settings → Environments → Production, allow only the branch `main`.
2. Set these environment variables:
   - `VERCEL_ORG_ID`: `team_DTmT5wZoWAHcAf3l2y8MzUW2`
   - `VERCEL_PROJECT_ID`: `prj_21PtanGKPn9ZhcX3C5DfUbaDQp6r`
   - `NEON_PRODUCTION_BRANCH_ID`: `br-floral-silence-azzesg4n`
3. Store these encrypted environment secrets, never repository files:
   - `DATABASE_URL`: Neon production `neondb` connection, confirmed by branch ID.
   - `READINESS_SECRET`: dedicated read-only readiness credential, also stored as
     a Secret in Vercel Production. The existing `CRON_SECRET` remains unchanged
     and can still authorize readiness; CI does not receive Cron credentials.
   - `VERCEL_TOKEN`: a dedicated token scoped to this project. Record its
     expiry and rotate it in GitHub before expiration.
   - `VERCEL_AUTOMATION_BYPASS_SECRET`: project deployment-protection automation
     bypass secret, used only for checking the staged candidate.
4. Push and verify the checks on `dev`. Set GitHub's default branch to `main`
   so the workflow is available for manual dispatch.
5. In Vercel Settings → Environments → Production, turn **Auto-assign Custom
   Production Domains** off. Keep production branch tracking on `main`.
6. Merge the verified workflow to `main`. `vercel.json` disables Git-triggered
   deployments only for `main`; Actions creates production deployments directly.
   Other branches retain Vercel Preview deployments.
7. Wait for the first Actions release to pass, verify the exact production alias,
   inspect runtime logs and authenticated game pages, then update this status.

Do not switch off the existing production deployment path until credentials and
checks are ready. No browser needs to remain open after activation.

## Normal release

`.github/workflows/production-release.yml` runs checks on `dev` and `main`.
Only `main` can enter the production environment. Its release job:

1. Verifies the current main commit, configuration, PP Prod Neon project,
   production branch, database name and migration history. It selects one
   reviewed migration order for the release. When migration `0043` is pending,
   it checks that each season has at most one published ranking and every
   private league has an invite code.
2. Uses the pinned Vercel CLI to build remotely with production configuration.
3. Creates a production candidate with `--prod --skip-domain`. Sensitive build
   credentials, including Sentry upload credentials, stay available inside
   Vercel; they are not pulled as redacted values into a local prebuilt build.
4. Confirms the candidate's project, target, exact commit and Ready state.
5. When `0043_ranking_publication_and_private_invites` is pending, checks
   `/api/health`, authorized `/api/health/ready`, `/rules` and `/privacy` on
   the staged deployment against the current schema. This extra check applies
   to `0043` because its candidate supports the preceding schema. Other
   database-first releases may need their new schema before readiness can pass.
6. For `compatible` migrations, applies SQL in one transaction, verifies the
   committed journal and runs the optimal-team backfill. The migration runner
   rechecks both data conditions and requires the successful preflight for
   the exact main SHA and deployment ID before applying `0043`.
7. Checks all four candidate paths with the deployment protection bypass.
   For `0043`, the runner requires proof of the full committed journal before
   recording this second check for the same SHA and deployment ID.
8. Promotes only the candidate that passed step 7 and verifies the production
   domain points to its deployment ID.
9. For `app-first` migrations, only then applies SQL in one transaction and
   verifies the journal. The exact production verification is persisted in the
   runner state and is required by the migration command. The optimal-team
   backfill follows journal verification.
10. Runs final production health checks. Coordinated or mixed-order migration
    batches stop before deployment.

Runs are serialized per branch and stale main commits cannot promote. No build
command runs migrations by itself. An up-to-date database performs no migration
writes. Promotion can reset Vercel's domain-assignment setting, so the runner
restores it even after an uncertain promotion response; disabling main's Git
deployments avoids a parallel Git release bypassing this sequence.

Manual **Run workflow** defaults to `dry_run=true`. On `main` this stages a
production candidate and checks the four paths once against the existing
schema. It skips migration, backfill and promotion. A candidate that requires
pending schema changes can fail these checks. A reviewed retry with
`dry_run=false` builds a fresh candidate and repeats the required checks.
Do not rerun an older commit after main has moved.

## New migrations

Generate a new forward migration from `src/db/schema.ts`, review it, and test it
on the confirmed development branch first. Never rewrite applied history. Then
register its canonical hash and explicit rollout mode:

```bash
npm run db:review -- compatible
npm run db:review -- app-first
npm run db:review -- coordinated
npm run test:release
```

The optional second argument selects an older migration tag. The helper updates
`scripts/release/migration-policy.json` in this form:

```json
{
  "0017_example": {
    "sha256": "<SHA-256 of reviewed SQL with LF line endings>",
    "compatibility": "compatible"
  }
}
```

`compatible` means the currently deployed application can still read and write
after the migration, so SQL runs before promotion. `app-first` means the new
candidate can run against the old schema and must be verified in production
before SQL runs; this is the normal contraction path for removing an unused
column. This declaration needs human/code review; the helper computes the hash
but does not infer compatibility. Missing entries or modified SQL hashes block
release. Pending migrations with different automatic orders must be split into
separate releases. Already applied migrations need no new policy entry.

Use `coordinated` when neither database-first nor application-first is safe, such
as a required cross-version invariant or another change requiring a write pause.
Automatic release stops before SQL.
Prepare the replacement build, confirm recovery options, pause affected writes,
apply and verify the reviewed migration on the confirmed production branch,
then rerun the guarded release and resume writes after verification. Never label
an incompatible migration `compatible` merely to unblock deployment. Prefer
separate compatible expansion, application transition and later cleanup releases.

The runner rejects empty or divergent databases, checks the complete journal
prefix and hashes, and locks both the release and journal during each transaction.
All pending SQL and journal inserts commit atomically; failure rolls them back.
After journal verification, the release checks the configured season's
provisional and final Gameweeks for a missing optimal team, a squad size
other than 15, a stale score status or a stale algorithm marker. The marker includes
the algorithm version and the Gameweek's tier rules. Historical results with
the bare `canonical-full-squad-v2` marker remain valid only for
`four-tier-v1`. The backfill rechecks the production target before writing and
uses the original deadline pool. An incomplete repair rolls back the affected
Gameweek and stops the release.
`CREATE INDEX CONCURRENTLY` and other non-transactional maintenance require a
separate reviewed procedure. Keep imports and source-data maintenance outside
this schema-only workflow.

## Verification and failure recovery

Run `npm run test:release` for release guard changes. With an explicitly confirmed
`DATABASE_URL` and `NEON_PRODUCTION_BRANCH_ID`, these commands inspect state:

```bash
node scripts/release/migrate.ts check
node scripts/release/migrate.ts verify
```

`verify` requires zero pending migrations. `apply-before` and `apply-after` are
restricted to the main GitHub Actions job; `apply-after` additionally requires
runner evidence that the exact candidate is already live and healthy. Never
print connection strings or secret values in logs.

If the build, migration or candidate checks fail, promotion does not run. A
committed migration is not automatically reversed if a later step fails. Inspect
the failed step and schema compatibility before retrying or rolling application
code back. If promotion/public verification fails, inspect the current alias;
production may already have switched. Preserve the Actions summary and logs.

The pre-migration timestamp in the run summary is subject to Neon's configured
history retention, not a permanent backup. Verify backup/recovery arrangements
before schema changes. Restore to a separate branch first when investigating a
data incident; do not automatically rewind production data.

Automated checks do not submit squads or exercise fresh OAuth/Email OTP. Perform
those checks separately when a release changes their behavior.
