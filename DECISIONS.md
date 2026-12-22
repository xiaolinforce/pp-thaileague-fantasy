# Decision log

## 2026-12-22 — Give news cards a generated small video

Cards downloaded the same 720p clip as the article. The editor's browser now
creates a 640 × 360 copy from the one uploaded file, so the editorial workflow
stays a single upload and needs no transcoding service. The copy is optional:
when it cannot be made, cards use the original. This replaces the single-file
part of the 2026-12-17 storage decision. The 2026-12-20 limit now counts 200
originals, and each may keep one smaller copy that is deleted with it.

## 2026-12-18 — Navigation progress replaces the sidebar spinner

The spinner that followed the clicked sidebar label took width from the label,
so long Thai and English labels wrapped while a page loaded. The clicked link
now takes the selected treatment with a pulsing edge marker, and a thin bar
grows across the top of the viewport. Both are absolutely positioned. The bar
is the only feedback that survives the compact drawer and manager menu closing
on click. It waits 150ms before appearing so fast navigations stay quiet, and
it clears when the next page mounts or after 15 seconds. The same state makes
the outgoing page content inert, so a slow navigation cannot be followed by a
click or form change on a page that is about to be replaced. The content dims
only after 300ms; blur was rejected for its mobile rendering cost and because
blurred Thai text reads as broken.

## 2026-12-17 — Buffer error replays for a tenth of Production sessions

Error-only Session Replay still records every sampled session in memory so a
later error can include the moments before it. That buffer starts with a full
DOM snapshot. On a 4x-throttled phone profile it added 150-250 ms of
main-thread blocking to Points and Leagues and most of the 1.8 s first-load
blocking on Team. Production now buffers 10% of sessions and loads the replay
code after the page is idle. Every error is still reported; fewer arrive with a
replay. Raise the rate temporarily when a hard-to-reproduce browser error needs
more replays.

## 2026-12-17 — Public data routes paint real content first

Home, Fixtures, Standings and Thai Football no longer have a route
`loading.tsx`. Their data is cached and returns within a few hundred
milliseconds, but the skeleton made the browser paint a placeholder first and
replace the whole app shell when the page streamed in. Lighthouse and local
mobile traces then recorded LCP at that replacement instead of the first paint.
Without the skeleton, local mobile LCP fell to FCP: Standings 2.77 to 1.52 s,
Fixtures 1.96 to 1.59 s and Home 2.30 to 1.79 s. The sidebar link that started a
navigation shows a spinner while the next page loads. Team, Points, Leagues,
Profile, Settings and admin keep their skeletons because their reads are slower
and per account.

## 2026-12-20 — Keep motion for the 200 newest news articles

The daily `news-media` schedule limits stored motion to 200 files, about 400 MiB
at the 2 MiB upload limit. Article date decides the order so that editing an
old story cannot displace a current one. Older articles keep their text, tags,
sources and still cover. Restoring motion on one needs a new upload, and the
next run removes it again while the article ranks outside the limit.

## 2026-12-17 — Store one motion video per news article

The editorial form accepts a finished MP4 or converts an ordered image
sequence in the administrator's browser. Both paths produce a single silent
H.264 MP4 that uses the same validation, storage and playback. This limits
public downloads to one motion asset per article and allows frame editing
before upload. Keep source frames locally for later edits. The uploaded still
cover supports article playback fallback, cards and sharing.

## 2026-12-08 — Optimize only uploaded news images

News uploads in the app's linked Vercel Blob store use the Next.js image
optimizer so phones do not download the 1600-pixel file. Remote patterns allow
only that store's news paths. External news images keep their direct browser
load and original-file retry because the optimizer would otherwise fetch any
author-supplied host at the app's expense. The shared component keeps its own
`<img>` and uses `getImageProps` for the optimized source set.

## 2026-12-06 — Control browser score providers from the admin workspace

Both calendars use a single ordered allowlist saved by an authenticated
administrator. The default pair is SportScore and Thscore. Four optional
readers are disabled until the admin confirms rights for the newly selected
sources. Load the enabled list with the schedule so polling stays entirely
in the browser. An explicitly empty list disables all external score reads.

## 2026-12-06 — Use Thscore as a fallback for live league matches

SportScore is the first source for both calendars. During seven live league
matches the browser could use a single Thscore snapshot for both divisions.
The organizer's endpoint still showed pre-match zeros during all three T1
games. Remove it from live polling and request the snapshot only when needed.
Keep the organizer's schedule and result import workflows separate.

## 2026-12-05 — Fetch provisional match scores in the browser (superseded above)

The two public fixture calendars may contact the public SportScore and Thai
League feeds during the match. This narrows the 2026-08-17 import rule for
displaying provisional scores. The initial schedule, confirmed match results
and all Fantasy calculations continue to use reviewed database records.
Browsers request eligible sources in parallel, compare the two teams' scores
and match progress, and allow a source to correct its own reported goal.
When fresh evidence runs out, the row returns to its recorded schedule or result.

## 2026-12-05 — Publish full-time Thai League 1 scores before Fantasy stats

The match operation writes the confirmed result and its audit entry together
using the existing fixture and season lock. Until the whole-match import records
its batch, the public match is finished and the Fantasy form skips that fixture.
The import continues to own player results and Gameweek scoring.

## 2026-11-28 — Open Thai League browsing in the game shell

Visitors can view `/fixtures`, including finished-match details, and `/standings`
without a session. The shared navigation brings them to the sign-in choices on
Team, Points, and Leagues. The manager menu appears after a Guest or member
session has a Fantasy identity.

Home and Rules/Help link to the same `/fixtures` route used by players.
`/thai-league/2026-27/fixtures` permanently redirects there. Fantasy account
reads and mutations continue to require a session, with Private League detail
also requiring its existing membership checks.

## 2026-10-26 — Identity-based tier-change relief

**Decision:** Teams pushed above five Level 1 players by an authorized
reclassification may retain existing identities and reduce gradually across
Gameweeks. Above five, new Level 1 identities are prohibited even if the total
decreases. A complete saved team at five or fewer returns to normal rules.
Saving a removal consumes that identity's permission; unsaved undo remains
possible, but restoring a prior revision cannot restore consumed permission.

**Consequences:** Persist reclassification events and per-selection allowances,
apply changes and grants atomically, and activate planned changes against the
actual roster at Gameweek opening. Repeated events may grant newly promoted
current players without reviving sold players. Preserve historical tiers,
snapshots, scores and transfer revisions. Transfer fees and chip allowances
are unchanged; no forced replacements or automatic bot rebuilding occurs.

## 2026-10-25 — Two tiers with five Level 1 places

**Decision:** Keep existing Level 1 players in Level 1; interpret former Levels
2–4 as Level 2. Allow zero through five Level 1 players across the whole squad,
with Level 2 filling all remaining places. Apply from the currently open
Gameweek, followed by all planned Gameweeks. Auto-fill targets five Level 1
players when feasible while preserving existing choices, formation and captaincy.

**Consequences:** This supersedes the four-tier and 3/3/6/3 quota decisions for
new Gameweeks. Persist the tier-rule version on every Gameweek so closed
Gameweeks and optimal-team recalculation retain the original 3/6/12/15 limits.
Keep published rankings, source tier definitions, effective-tier history and
transfer revisions immutable; interpret legacy values through the target rules
and normalize new snapshots at saves, restores, carryover and lock. The
highest projection within each club's best goalkeeper tier distinguishes likely
starters now that most goalkeepers share Level 2. No squad is automatically
rebuilt, no transfer is charged, and normal points scoring is unchanged.

Record durable decisions here when an alternative is likely to be reconsidered.
Each entry states the date, decision, context, and consequences. This file is
not a changelog or a place for short-lived implementation notes.

## 2026-11-28 — Dedicated account for password admin entry

**Decision:** Allow optional form-based password sign-in to the full admin
workspace. Resolve the session to a dedicated verified admin account whose ID
is configured per environment.

**Context:** The owner wants a password-only route to the workspace, including
operations that need an audit actor or a verified test email address.

**Consequences:** Password sessions have a fixed expiration and are separate
from player sessions. The dedicated account owns records created through this
entry and the audit trail identifies the shared password entry. Individual
attribution requires account-based sign-in. Existing command-specific
safeguards apply to both administrator sign-in methods.

## 2026-11-04 — Separate Neon organizations for billing

**Decision:** Keep Production in its existing Neon project under `PP Prod`
and run development in its own project under `PP Dev`.

**Context:** Separate organizations let the owner manage development and
production usage and plans independently. The old project was already in
`PP Prod`, so only development required a data copy.

**Consequences:** The Dev project is the target for local development, Preview,
and disposable QA. Production releases continue to check the existing
Production branch. See `PRODUCTION.md` for current IDs and cutover status.

## 2026-10-13 — Production and development use independent Neon roots

**Decision:** Maintain exactly two long-lived Neon environments, `production`
(default) and `development`, as root branches without parents. Preserve each
environment's own accounts, competition data and Fantasy history. Temporary
QA branches must be removed when their work finishes.

**Context:** The previous ancestry was a retired production restore backup →
development → production. Its unused ancestor could not be deleted while child
branches remained. The owner requested two independent environments and removal
of that ancestry; a verified schema-only root and full-data copy for each
environment achieved this while preserving connection endpoints.

**Consequences:** Apply reviewed migrations independently and verify current
branch IDs before maintenance. Do not use cross-environment reset/restore as a
release mechanism. Independent roots store their data separately; recovery uses
verified backups or snapshots rather than keeping obsolete ancestor branches.
Current IDs, cutover verification and recovery references live in
`PRODUCTION.md`; historical evidence keeps its original IDs.

## 2026-10-09 — Suppress the verified Obscura runtime rejection

**Decision:** Drop the exact `toLowerCase` TypeError observed in Sentry issue
`PP-THAILEAGUE-FANTASY-Y` only when every exception has the browser
unhandled-rejection mechanism, contains both `<obscura:bootstrap>` and
`ext:core/01_core.js`, and has no filenames outside those markers and `<script>`.

**Context:** Two production events across releases `38a8d780f59c` and
`eb02685548c7` share this injected runtime stack, without application source or
Next.js chunk frames. Sentry's `in_app` labels also mark these external frames.

**Consequences:** This specific runtime failure no longer consumes error quota.
The same message from application code, incomplete or unknown stacks, manual
captures, other errors and mixed exception chains remain reportable. This adds
one evidence-based boundary alongside the Facebook bridge filter; it does not
ignore `toLowerCase` errors generally. It takes effect only after deployment.

## 2026-10-04 — Consolidate beginner guidance into Rules

**Decision:** Keep `/rules` as the single public page for learning to play and
referencing Fantasy rules. Permanently redirect `/how-to-play` there. Remove
the lower introduction from Home and retain compact public links beside sign-in.

**Context:** The owner prefers a compact entry screen and one maintainable
rules page instead of separate guides. Search discovery must support that flow.

**Consequences:** Rules keeps a short bilingual beginner introduction. The
retired guide is absent from the sitemap and current analytics allowlist.
Normal landing screens should fit a viewport, while short screens, zoom and
taller authentication states can scroll so controls remain reachable.

## 2026-09-19 — Vacant squad slots restore the latest saved player

**Decision:** A vacant slot offers Restore only when that slot has a player in
the latest saved team. Unsaved replacements do not replace this target. Restore
puts the saved player into the slot's current lineup assignment and reclaims
saved captaincy only when that role is still free. Slots without a saved player
show no Restore action.

**Context:** Undoing the removal of an unsaved replacement brought that
replacement back instead of the player the manager had last saved. The owner
wants the control to recover the saved team member while exploring transfers.

**Consequences:** A successful Save updates each slot's Restore target. Restore
remains a local draft change; only Save persists the selection and transfer
revision. The action names the saved player in Thai and English.

## 2026-09-17 — Lineup reminders require a frozen, manually approved campaign

**Decision:** Default to members who explicitly saved a complete previous-GW
team but have not saved the target GW. Keep the three broader allowlisted
audiences available to admins. Freeze eligible user IDs and salted email hashes
in a campaign, prevent more than one reminder per user/GW across campaigns,
and send at most five messages per explicit admin confirmation. Recheck
eligibility and the deadline before each send. Use a separate Production-only
feature gate, signed one-click opt-out, Resend idempotency keys, and verified
delivery/bounce/complaint/suppression webhooks. Never auto-retry ambiguous
results or schedule reminders.

**Context:** The owner wants to start sending to recently engaged users while
minimizing unwanted mail, duplicate delivery, and interference with OTP email.
Provider acceptance and a paid plan cannot guarantee inbox placement.

**Consequences:** Migration `0022` and sender-domain/webhook setup must precede
Production activation. Recipient email remains server-only and is not stored in
campaign rows. The admin page reports acceptance separately from delivery;
unknown outcomes require a manual provider check. A broader audience or custom
recipient rule still needs explicit owner review before delivery.

## 2026-09-17 — Reminder body is shared across recipients

**Decision:** Use the existing PP logo and two-line Thai League Fantasy lockup
at the top of the email. Remove the team-name-specific introduction and the
repeated lineup checklist in both languages. Keep one Gameweek and deadline
block with Thai primary text and secondary English text, plus the action and
unsubscribe information.

**Context:** The owner reviewed the GW3 preview and requested a simpler message
that matches the application sidebar branding. A long or auto-generated team
name should not dominate the reminder.

**Consequences:** The email template no longer accepts a team name. It requires
an absolute logo URL so email clients can fetch the existing public asset, while
the adjacent brand text remains readable if images are blocked. Admin preview
shows the same content for every recipient in the selected audience.

## 2026-09-12 — Suppress verified Facebook native-bridge noise

**Decision:** Discard a browser error before Sentry ingestion only when its
Facebook in-app-browser user agent and every exception message match the
verified native navigation bridge, and every exception includes an injected
`app://` bridge frame. Keep and classify events with no verified bridge frame
or a mixed exception chain.

**Context:** Nine days of production evidence across multiple application
releases showed the recurring `postMessage` and `messageHandlers` groups only
in Facebook browsers with `app://` native navigation-logger frames. The groups
continued to consume the error quota without identifying an application code
path or a user-visible failure.

**Consequences:** Pure injected Android and iOS bridge failures no longer create
or reopen Sentry issues. The filter uses an explicit message allowlist and a
verified source-frame requirement; it does not trust Sentry's `in_app` flag,
which also marks Facebook's injected frames, and it permits caller frames below
that source. New variants and mixed application exceptions remain visible for
investigation. This narrows the retention choice in the 2026-09-03 monitoring
decision using subsequent production evidence.

## 2026-09-11 — Reminder audiences are server-owned and previewed read-only

**Decision:** Give authorized admins three allowlisted deadline-reminder
audiences: members who explicitly saved a complete squad in the previous
Gameweek (the default), members who explicitly saved a complete squad at least
once this season, and all members with an active team. Require a verified,
non-anonymous account email and exclude Guests and bots from every audience.
Compute counts and candidates server-side, expose only masked addresses, and
keep the workflow read-only until delivery safeguards exist.

**Context:** Weekly sends are owner-triggered rather than scheduled, but the
owner needs a repeatable way to inspect Production-derived recipients and the
bilingual message before sending. Ad hoc criteria may still be
requested in chat and must be turned into a separately reviewed snapshot.

**Consequences:** `/admin/fantasy/reminders` reads the database configured for
its deployment and labels whether that deployment is Production. An explicit
save is represented by `confirmed_at`; automatic Gameweek carryover does not
qualify as a previous-Gameweek save. Full addresses stay server-side and the UI
shows at most 50 masked candidates. A later phase must persist unsubscribe state,
apply provider suppressions, freeze the complete recipient snapshot, add
idempotency and delivery audit, and require confirmation before provider calls.

## 2026-09-11 — Deadline email presentation precedes campaign delivery

**Decision:** Build deadline reminders as provider-neutral React Email templates
with Thai content first and English content below. Keep subject, preview text,
sample props, HTML rendering, and plain-text rendering deterministic and locally
reviewable. Phase 1 must not query Production, select recipients, persist
preferences, or call an email provider.

**Context:** Manual weekly reminders will later need admin-selectable audiences
and occasional custom criteria supplied by the owner. Establishing and reviewing
the message contract first avoids coupling copy and layout decisions to Production
access or irreversible delivery.

**Consequences:** `src/emails` owns presentation and accepts explicit Gameweek,
deadline, brand image, destination, and unsubscribe values. Local commands
provide a live React Email view and ignored review artifacts. A later phase must add the
authenticated admin workflow, Production-backed recipient preview, unsubscribe
state, idempotent delivery/audit, and a separate confirmation before any send.

## 2026-09-10 — Schema contractions use an application-first release order

**Decision:** Classify every reviewed migration as `compatible`, `app-first`,
or `coordinated`. Keep compatible expansion releases database-first. For an
`app-first` contraction, verify and promote the exact candidate against the old
schema before applying SQL; require persisted runner evidence that the same
commit and deployment are live. Reject mixed automatic orders and coordinated
migrations. Generate the canonical migration hash through `npm run db:review`
and require the release test in the schema-change workflow.

**Context:** Migration `0021` removed player photo and shirt-number columns in
the same commit that stopped reading them. The existing pipeline correctly
rejected its missing compatibility review, but its database-first ordering
could not safely drop those columns while the previous production application
still selected one of them. Earlier migrations had also reached GitHub before
their review manifest entry was committed.

**Consequences:** Safe contractions can release without a write pause because
the new application proves compatibility with the old schema before the schema
changes. If post-promotion SQL fails, the promoted application remains usable
and the transaction can be retried. Changes that require both sides to move
together still use a coordinated maintenance procedure. A migration and its
review entry are one change, and local release tests catch omissions before a
push.

## 2026-09-09 — Player ownership is a persisted Gameweek read model

**Decision:** Store selected-team count, counted-team denominator, percentage,
and calculation time for every Fantasy player and Gameweek. Count only active
Guest/member teams with complete 15-player selections; exclude bots, abandoned
identities, and incomplete drafts. Update ownership transactionally from squad
save/restore differences, refresh both snapshots at Gameweek lock/carryover,
and reconcile the open Gameweek once daily through a secret-protected Vercel
Cron route.

**Context:** The Player Market previously aggregated every current selection on
a five-minute ownership-cache miss. Ownership is now a sort option and an
Auto-fill input, so request cost must not grow with the number of participating
teams. Hourly Vercel Cron is unavailable on the free Hobby schedule and would
still leave unnecessary staleness after a manager saves.

**Consequences:** Market reads use one indexed persisted lookup and can sort by
the stored percentage. Auto-fill uses higher ownership only after projected
quality bands tie and at least 30 human teams are counted, then retains random
variety; captaincy is unchanged. Advisory transaction locks serialize
incremental updates with reconciliation, historical Gameweeks retain their
last snapshot, and migration `0020` backfills all existing Gameweeks.

## 2026-09-08 — Transfer cancellation restores the Gameweek baseline

**Decision:** Before the deadline, let a manager restore the complete
start-of-Gameweek selection, including squad, lineup, bench order, captaincy,
chip, transfer allowance, and pending deduction, while also discarding local
unsaved edits. For a team's first playing Gameweek, persist an empty 15-slot
draft because no earlier complete selection exists.

**Context:** Reversing only the latest player swap would not cancel a sequence
of saved transfer revisions or return the manager to the state they entered the
Gameweek with. Restoring the first complete save in an opening Gameweek would
also contradict the product's empty-team onboarding contract.

**Consequences:** The Team workspace exposes a contextual destructive icon
action that runs immediately without confirmation, prevents repeat activation,
animates while pending, and reports only failures. The server locks and reloads
the owned selection, checks its revision and deadline, marks superseded
confirmed revisions as cancelled, and appends a cancellation revision. A
successful opening-Gameweek restore remains empty after reload and requires a
new complete save.

## 2026-09-12 — Resetting a team is an unsaved draft operation

**Decision:** Supersede the persistence behavior of the 2026-09-08 transfer
cancellation decision. The Team workspace Reset action replaces only the
client-side draft with the Gameweek baseline; it never saves, cancels a
revision, updates ownership, or changes transfer settlement. The manager must
use the existing Save action to persist the displayed reset draft.

**Context:** A reset control is an exploration and recovery action. Saving it
immediately can commit a destructive squad change before the manager has
reviewed the pitch or deliberately confirmed it.

**Consequences:** The opening-Gameweek Reset action shows 15 empty slots but
does not clear the stored team. A normal-Gameweek Reset shows the carried
baseline, including its lineup and chip, as an unsaved draft. Reloading before
Save restores the last persisted team. All database writes, revisions,
ownership updates, and deadline validation remain exclusively on Save.

## 2026-09-07 — Opening transfers follow each team's first playing Gameweek

**Decision:** Give every team unlimited transfers through the deadline of its
first playing Gameweek, including teams joining after Gameweek 1 and revisions
made after the first complete squad is saved. Continue the opening allowance
across incomplete locked drafts until the team first locks a complete squad.

**Context:** The interface and settlement logic previously equated an opening
Gameweek with season Gameweek 1. A newly provisioned team entering in Gameweek 2
therefore displayed two free transfers even though its first squad was exempt,
and later revisions in that same Gameweek could be charged.

**Consequences:** Read, save, validation, and lifecycle-lock paths derive the
opening state from the absence of an earlier locked complete squad. They use the
same unlimited-transfer flag without adding mutable team state or rewriting
historical selections. Once a complete squad locks, the following Gameweek uses
the normal banked free-transfer balance.

## 2026-09-04 — Report email availability and notify through Sentry

**Decision:** Await explicit OTP delivery before returning success. Expose a
temporary, bilingual unavailable state with a retry action and existing Google
alternative. Keep Resend first and Mailjet as fallback; notify the owner through
Sentry's existing Hotmail account, without adding an admin alert surface.

**Context:** Better Auth's default delivery wrapper swallows sender failures,
so users could be asked for a code that was never accepted by a mail provider.
Alerts sent through those same providers would also fail during exhaustion.

**Consequences:** Use request-local auth context overrides with integration
coverage for the installed Better Auth version. Sentry alerts are independent
of transactional mail but depend on Sentry ingestion and notification capacity.
Per-database budgets divide shared provider capacity between development and
Production; they remain advisory rather than atomic account-wide reservations.

## 2026-09-04 — Explicitly marked bots participate in Overall

**Decision:** Allow 100 owner-requested bot teams in Production, initialized
once for the current open Gameweek using the existing squad auto-fill rules.
Store `is_bot`, a unique bot key, a batch key, and `status=bot` on the manager;
require null auth ownership. Bots participate in Overall and Gameweek average
and highest points under the normal rules. Keep their identities and history
indefinitely; future squad changes require another owner instruction.

**Context:** The owner wants additional competitors during early adoption and
explicitly requests no bot labels or disclosure copy on any website page.
Internal reports must distinguish bots from real participants. This supersedes
the real-teams-only restriction of the 2026-08-31 Classic League decision; it
does not restore obsolete demo seeds or change Private League permissions.

**Consequences:** Provisioning is a reviewed, idempotent temporary database
operation with fresh validation, snapshots, initial transfer revisions, Overall
membership, and audit records. No fabricated scores, past selections, auth
accounts, public management endpoint, or recurring bot automation are created.
Internal team counts remain distinct from claims about human users or activity.

## 2026-09-03 — Level 3 receives six nominal squad slots

**Decision:** Apply a 3/3/6/3 nominal slot allocation for Levels 1–4 to the
2026/27 Fantasy season immediately. Continue cumulative validation so Level 1
is capped at 3 players, Levels 1–2 at 6, Levels 1–3 at 12, and the complete
squad at 15. Auto-fill targets the same 3/3/6 allocation across Levels 1–3.

**Context:** Allowing up to twelve players from Levels 1–3 gives managers more
room to select mid-tier players while preserving the existing caps on Levels 1
and 1–2 and the fixed fifteen-player squad size.

**Consequences:** Validation, Auto-fill, the Team quota meter, public rule copy,
season tier definitions, and data verification use 3/3/6/3. Existing squads
that met the previous nine-player cumulative cap remain valid. Player rankings,
effective tier assignments, locked selection snapshots, and historical scores
are not rewritten. This supersedes the slot allocation in the 2026-08-25
four-tier decision below, while preserving its cumulative-validation model and
ranking boundaries.

## 2026-09-03 — Sentry owns privacy-minimized application monitoring

**Decision:** Use Sentry Developer Free for uncaught client, server, and Edge
errors, sampled performance traces, masked error-only Session Replay, releases,
source maps, public uptime, and the existing daily auth-maintenance Cron. Keep
Vercel Runtime Logs as the short-lived raw operational log source.

**Context:** Vercel Hobby logs are useful for immediate diagnosis but do not
provide durable grouping, release correlation, replay, uptime, or missed-Cron
notification. A full log drain or Datadog deployment would add cost and
operational scope before the public traffic level justifies it.

**Consequences:** Production traces sample at 5%, normal sessions are not
recorded, and an error may retain a fully masked replay. The SDK disables
automatic collection of user details, cookies, headers, query values, HTTP
bodies, database values, and local variables. Build credentials remain secret
in Vercel, Preview and Production use separate environment tags, and quota or
traffic growth must trigger a sampling and plan review before enabling broader
logging.

## 2026-09-03 — Auto-fill randomizes inside published quality bands

**Decision:** Keep the existing lexicographic priorities—tier-target balance,
likely first-choice goalkeepers, then foreign-player use—and apply ranking
quality only where randomness previously broke a tie. Within each position and
tier, order the current published ranking by projected points and use overall
rank to break equal projections. Split that order into equal-size bands whose
size is at least three players or 25% of the group, rounded up. Prefer the
feasible suggestion with the lowest worst band, then the lowest total band
distance, and randomize after those comparisons. Use the same band-before-random
rule for assigning equally tiered new players to slots and for missing
captaincy when tier and position are equal.

**Context:** Fully uniform random ties can select players with materially weaker
scoring prospects even when several similarly strong choices remain. Sorting
directly by projected points would make Auto-fill deterministic and would let
small unpublished projection differences dominate the visible squad goals.

**Consequences:** Auto-fill retains variety among strong candidates and falls
through to lower bands only when club, foreign-player, tier, position, or other
hard constraints require it. Published projection values never outrank the
visible tier, goalkeeper, foreign-player, formation, or captaincy rules. No
schema migration is required because each immutable ranking snapshot already
stores projected points and overall rank. This decision supersedes only the
projection-exclusion clauses in the Auto-fill decisions below; their other
priorities remain current.

## 2026-09-03 — Auto-fill preserves formation and fills vacancies only

**Decision:** Treat every draft slot's starter or substitute role and bench
order as manager-owned. Auto-fill may select a player only for a vacant slot;
it must not move an existing player, rebuild the starting eleven, change the
formation, or reorder the bench. When starter and substitute vacancies share a
position, assign the better-tier newly selected player to the starter vacancy
first, with the likely first-choice goalkeeper preference applied before tier
for goalkeeper vacancies.

**Context:** The manager wants Auto-fill to complete unfinished work without
overriding lineup choices already made. The existing draft slots already encode
a valid formation, so preserving them makes the action predictable while still
allowing the selection search to pursue tier, goalkeeper, and foreign-player
goals.

**Consequences:** A stronger player already on the bench is not promoted, and a
weaker existing starter is not demoted. Existing captaincy remains preserved and
missing roles are still assigned by tier and position priority. Projected points
and overall rank remain excluded. The previous strongest-lineup decision below
is superseded.

## 2026-09-03 — Auto-fill rebuilds the strongest valid starting eleven

**Superseded:** Auto-fill now preserves formation and fills vacancies only, as
defined by the decision above.

**Decision:** After completing the 15-player squad, compare every valid
11-player lineup. Preserve valid existing captain and vice-captain assignments
as starters, prefer a likely club starting goalkeeper, then maximize Level 1,
Level 2, Level 3, and Level 4 starters in that order. Randomize only exact ties
and order the three outfield substitutes by the same tier-first rule.

**Context:** Filling stronger newly selected players into starter-shaped
vacancies did not reconsider stronger players already on the bench or allow a
better valid formation. The full squad is small enough to evaluate all 1,365
possible starting elevens deterministically and keep formation rules explicit.

**Consequences:** Auto-fill may change formation, starting roles, and bench
order without changing the 15 selected players. Existing valid captaincy can
keep a lower-tier player in the starting eleven. Projected points and overall
rank remain excluded, and the result stays an unsaved client draft until the
manager saves normally.

## 2026-09-03 — Auto-fill captaincy is tier and position ordered

**Updated:** The quality-band decision above now applies before the final random
tie; tier and position priority remain unchanged.

**Decision:** Preserve each valid captain or vice-captain already assigned to a
starter and fill only a missing role. Choose independently from the best
remaining tier, then prefer forwards, midfielders, defenders, and goalkeepers
in that order. Randomize only when tier and position are tied.

**Context:** Captaincy should remain under the manager's control once set. When
auto-fill must complete it, player tier is the public quality signal and
position supplies a predictable football-oriented preference without
reintroducing projected points or overall rank.

**Consequences:** Captain and vice-captain remain distinct. If only one starter
exists in the best available tier, the other role falls through to the next
best remaining tier. A role attached to a bench player, vacancy, or missing
candidate is not preserved because both captaincy roles must belong to starters.

## 2026-09-03 — Auto-fill uses tier goals instead of projected points

**Partially superseded:** Projected points and overall rank now define quality
bands only after the tier, goalkeeper, and foreign-player objectives tie, as
defined above.

**Decision:** Preserve selected players and compare valid auto-fill suggestions
lexicographically: minimize the total Level 1–3 nominal-slot shortfall, minimize
the largest single-level shortfall, prefer likely first-choice goalkeepers,
maximize foreign-player use, and finally randomize ties. Infer a likely
first-choice goalkeeper from the best current tier among eligible goalkeepers
at the same club. Do not use projected points or overall rank for selection,
lineup placement, or missing captaincy.

**Context:** The manager wants auto-fill to express the visible squad rules
rather than reproduce the unpublished differences inside the projection. A
goalkeeper's relative tier within his own club is the best current proxy for a
club starter because the persisted player data has no explicit depth chart.

**Consequences:** Exact 3/3/3 Level 1–3 use wins whenever feasible, balanced
shortfalls win when it is not, and likely club starters take priority over
using an additional foreign-player slot. Better-tier players fill starting
vacancies before bench vacancies, while tied goalkeepers and other candidates
remain variable. The published ranking still defines eligibility and effective
tiers, but its projected points and internal order do not affect auto-fill.

## 2026-09-03 — Runtime locality and bounded read caching own page performance

**Decision:** Run Vercel Functions in Singapore (`sin1`) beside the production
Neon compute. Memoize session and profile readers within each render request,
use a read-only fast path for already-provisioned accounts, cache the shared
competition dataset and the smaller Fixtures read model for five minutes.
Disable automatic prefetch for authenticated primary navigation.

**Context:** Production traces showed Functions in Washington, DC making 14–32
HTTP SQL calls to Neon in Singapore per navigation. Profile provisioning wrote
idempotent rows on every page, Fixtures loaded the complete player/stat model,
and duplicate desktop/mobile navigation links speculatively prefetched dynamic
routes.

**Consequences:** Warm reads avoid repeated competition queries, normal page
loads no longer perform provisioning writes, and navigation does not create
hidden database traffic. Fantasy actions invalidate tagged read models; direct
database maintenance can remain cached only until the short expiry. Moving the
database requires reviewing `vercel.json`, and timing regressions are visible
as structured `server_timing` runtime logs.

## 2026-09-02 — A completed season remains available read-only

**Decision:** When no `open` or `planned` Gameweek remains, use the latest
Gameweek as the display context without provisioning a new selection. Existing
teams retain read-only access to Team, Points, Fixtures, and Leagues. A new
identity may receive a season team and Overall membership after completion, but
it cannot create a retroactive squad.

**Context:** The implemented GW30 lifecycle deliberately has no successor, but
account provisioning treated the absence of an editable Gameweek as an
exception and caused every authenticated core route to enter its error
boundary.

**Consequences:** Read models distinguish a provisioning Gameweek from a
display Gameweek, team actions require an actually open Gameweek and an existing
selection, and the UI communicates completion as a normal read-only state.
Supporting multiple historical seasons remains separate future work.

## 2026-09-01 — Chargeable transfers are capped at three per Gameweek

**Decision:** Allow at most three net transfers beyond the available free
balance in one Gameweek, for a maximum 12-point deduction. Keep an over-limit
draft editable and show its actual hypothetical deduction, but disable saving
and show the standard squad-validation alert. Gameweek 1, Wildcard transfers,
and a team's first complete saved squad are exempt.

**Context:** Unlimited paid transfers could create unexpectedly large negative
scores. The product owner chose a hard confirmation boundary while preserving
the ability to explore and undo local squad changes.

**Consequences:** Client validation provides immediate feedback, while the
Server Action reloads trusted team and transfer state and rejects attempts over
the cap before writing a selection or revision. Gameweek locking repeats the
invariant defensively. The season stores the maximum chargeable-transfer count
as configuration, and public Thai/English rules describe the same boundary.

## 2026-09-01 — Overall ranks are persisted with Gameweek scoring

**Decision:** Persist one current standing row per ranked team and League,
including rank, total points, latest Gameweek points, counted transfers, score
status, and the Gameweek through which it was computed. Rebuild Overall in the
same transaction as score recalculation, retain only the latest standings, and
return ranks 1–100 in the Overall dialog. Keep the schema reusable for Private
Leagues, but leave their current read-time ranking and pagination unchanged.

**Context:** Re-aggregating and sorting every Overall member on each overview or
dialog request makes page cost grow with the full player population even though
the public table needs only the leaders and the current user's rank.

**Consequences:** Overall requests use indexed standing lookups and never sort
season scores. Every ranked team's current position is persisted so the outer
card can read its own row directly. A team provisioned after the latest refresh
shows “รออัปเดตอันดับ” until the next provisional/final scoring pass. Rank
history is deliberately unavailable; adding movement or historical standings
would require a separate snapshot model.

## 2026-09-01 — The team name is the only public Fantasy identity

**Decision:** Use `fantasy_teams.name` as the sole public display name across
the application. Team names are unique within a Fantasy season using
case-insensitive comparison, and members may rename a team up to three times
per season. Better Auth provider names remain internal authentication metadata.
Keep the manager record for account ownership, Guest linking, status, language
preference, and historical continuity, but do not store a second manager name.

**Context:** The interface exposed both a manager display name and a team name
for the same account. Profile, the account menu, and League standings repeated
those identities without adding a distinct product purpose.

**Consequences:** Remove manager display-name and cooldown columns through a
forward migration, preserve every existing team name, and enforce the seasonal
name invariant in PostgreSQL as well as server validation. Guest provisioning
retries random team-name collisions. Profile and standings show one team name,
while abandoned Guest managers and historical teams remain intact.

## 2026-08-31 — Account tasks use separate routes behind one manager menu

**Decision:** Keep Team, Points, Leagues, and Fixtures as the primary product
navigation. Consolidate Profile, Settings, public Game Rules, public Help,
Guest upgrade, and sign-out in a single manager menu. Profile owns account/team
identity, Settings owns language, and Rules/Help are independent public routes.
Use neutral initial avatars and do not expose a crest upload/selection workflow.

Member language preference persists on the Fantasy manager row. Guest language
remains a device preference and never creates an account mutation. Rules copy
is generated from the shared executable Fantasy configuration and exported
scoring constants instead of duplicated sample values.

**Context:** The previous Profile combined unrelated identity, settings, help,
and long-form rules behind hash links, while a floating development language
control duplicated navigation. The product owner requested one manager entry
point, a separate rules page, real Facebook support, and no simulated UI data.

**Consequences:** Add a forward migration for `preferred_language`, keep
`/profile` and `/settings` identity-gated, and keep `/rules` and `/help` public.
Future account preferences belong in Settings, rules changes must update the
executable source and derived copy together, and crest controls require a new
product decision plus a persisted model.

## 2026-08-31 — UI guidance separates rules, patterns, and review evidence

**Decision:** Treat `/team` and `/points` as the current design reference
implementations without making their route-specific layouts universal. Keep
product-wide interface rules in `DESIGN.md`, proven reusable compositions and
reference-route contracts in `UI_PATTERNS.md`, and route maturity, state
coverage, evidence, and audit backlog in `UI_REVIEW.md`. Mark every other
current route `Unreviewed` until a rendered pass supports a stronger status.

**Context:** The prior design guide mixed global foundations, shared patterns,
and detailed Team/Points behavior. Existing but unreviewed routes could
therefore be mistaken for design precedent, while copying the dense Fantasy
workspace layout would not suit authentication, ranking, settings, data
browsing, or operational tasks.

**Consequences:** New UI work starts from the route's task archetype and the
shared design contract, uses Team and Points as a quality bar, and records
rendered evidence before promoting a route or pattern. Documentation-only
status does not claim that an unreviewed route is defective, and reference
status does not remove regression testing.

## 2026-08-31 — Compact navigation uses a Top bar and full drawer

**Decision:** Keep the shared Mobile, Tablet, and Desktop cutoffs at 48rem and
80rem. Desktop uses the full 238px sidebar. Both Mobile and Tablet use a navy
Top bar whose hamburger opens the complete navigation, support/settings links,
and manager identity in a left drawer.

**Context:** The implemented shell now preserves the full Desktop information
architecture in compact modes. The earlier decision described bottom
navigation on Mobile and an icon sidebar on Tablet, which no longer matched the
shell or the current design guide.

**Consequences:** Do not reintroduce bottom navigation or a Tablet-only icon
sidebar without a new product decision. Responsive route layouts still use the
same two shared cutoffs, with local adaptation through Grid, Flexbox, fluid
sizing, tabs, disclosure, or container-aware composition.

## 2026-08-31 — Gameweek score summaries are persisted

**Decision:** Persist rounded average points and highest points on each Fantasy
Gameweek during score recalculation. Include every scored locked selection that
contains at least one player, including the signed-in manager's team. Exclude
empty selections and store zero when no team qualifies.

**Context:** The Points route needs stable season-wide comparisons without
aggregating every team score on each page request. Highest points describes the
whole playing field rather than only other managers.

**Consequences:** Locking, finalization, and score corrections update team scores
and Gameweek summaries together. Historical rows are backfilled by the forward
migration, and Points reads the persisted values directly.

## 2026-08-30 — Gameweek lifecycle transitions are transactional

**Decision:** Run locking and finalization through a transaction-capable Neon
client. Lock affected rows, settle selections, provision the contiguous next
Gameweek, transition statuses, and recalculate scores in one transaction. Keep
the Neon HTTP client for ordinary reads and fixed batches.

**Context:** Multi-step lifecycle actions could previously fail after only some
teams or statuses were updated. Finalization also marked a Gameweek final before
score recalculation completed.

**Consequences:** A season may have only one open Gameweek. Locking rejects a
missing non-final successor, and any lifecycle or scoring failure rolls the
whole operation back. Transactional scoring accepts the active transaction
client rather than opening an unrelated database session.

## 2026-08-26 — The interface uses three shared responsive modes

**Navigation treatment superseded on 2026-08-31:** The 48rem and 80rem cutoffs
remain. Mobile and Tablet now use the shared Top bar and full left drawer;
Desktop retains the full sidebar.

**Decision:** Use Mobile below 768px, Tablet from 768px through 1279px, and
Desktop from 1280px upward across every route. Implement these as two shared
viewport cutoffs at 48rem and 80rem. Mobile uses bottom navigation, Tablet uses
the compact icon sidebar, and Desktop uses the full sidebar and wide
multi-column workspaces.

**Context:** The earlier 620px, 640px, 900px, 980px, and 1120px route-specific
breakpoints created too many intermediate states. At 1121px the Team workspace
kept the full sidebar while its two-column content no longer fit, producing
document-level horizontal overflow. The shared cutoffs match common responsive
foundations while reserving enough width for the full 238px sidebar and the
Team pitch/market workspace.

**Consequences:** New route and component work must reuse the shared Mobile,
Tablet, and Desktop modes rather than add viewport breakpoints. Use fluid Grid,
Flexbox, `clamp()`, or container-aware layout for local adaptation. Responsive
verification covers 360px and both sides of 768px and 1280px, in Thai and
English, with document-level horizontal overflow treated as a defect.

## 2026-08-25 — Squads use four cumulative tiers

**Partially superseded on 2026-09-03:** The 2026/27 nominal slot allocation is
now 3/3/6/3 with cumulative limits of 3/6/12/15. The four-tier model,
cumulative-validation behavior, and player-ranking boundaries remain current.

**Decision:** Define nominal squad slots as 3/3/3/6 for Levels 1–4. Validate
them cumulatively: Level 1 is capped at 3, Levels 1–2 at 6, Levels 1–3 at 9,
and the complete squad at 15. Derive player levels from the active eligible
published ranking as top 5%, next 15%, next 20%, and the remaining 60%, using
rounded cumulative boundaries.

**Context:** Four levels create more useful separation across the full player
pool while preserving the existing rule that a lower-ranked player may occupy
an unused higher-level slot. The product is still pre-launch, so the new model
can begin at Gameweek 1 without changing real-player history.

**Consequences:** Ranking runs store Level 1–3 counts and derive Level 4 from
the remainder. Seeds use Level 4 as the safe pre-ranking fallback. Validation,
auto-fill, admin classification, market filters, rule copy, and verification
must all recognize Levels 1–4. Historical selection snapshots remain the
source of truth once real Gameweeks lock.

## 2026-08-24 — Auto-fill is a ranking-weighted local draft suggestion

**Superseded on 2026-09-03:** Auto-fill now uses tier targets, likely
first-choice goalkeepers, foreign-player use, and random ties without projected
points or overall rank, as defined by the decision above.

**Decision:** Auto-fill preserves selected players and fills only vacancies
from the complete eligible pool, independent of visible market filters. It
targets the nominal 3/3/3/6 tier allocation when feasible, then uses published
projected points with bounded randomness for quality and variety. It assigns
missing captaincy but never saves the squad automatically.

**Context:** New teams begin empty, while manually filling fifteen constrained
positions is time-consuming. A purely best-ranked result would make teams too
similar, and unrestricted randomness would undermine the value of the
published ranking.

**Consequences:** The read-only Server Action must authenticate, reload current
eligibility and the effective published ranking, and return only draft members.
The pure solver treats club, foreign-player, tier, position, lineup, and
duplicate constraints as hard limits and accepts an injected random source for
repeatable tests. The existing save action remains responsible for fresh
server validation, transfer settlement, revisions, and persistence.

## 2026-08-24 — New teams choose their opening squad from an empty draft

**Decision:** Provision Guest, Email, and Google users with a manager, season
team, Overall membership, and an empty selection. Show 15 position-locked UI
slots, but persist player snapshots and transfer revision 1 only when the user
first saves a valid 15-player squad. Existing teams and seeded demo squads are
not cleared or rebuilt.

**Superseded on 2026-08-31:** Real account teams remain untouched, but all
flagged demo managers, squads, and leagues were deliberately removed when
Classic leagues moved to real provisioned teams only.

**Context:** Automatically assigned players made the opening experience feel
preselected and reduced the manager's ownership of the first squad. The current
selection model already permits a draft selection with no player rows, so an
empty opening state does not require nullable snapshot records or a schema
migration.

**Consequences:** Partial first squads remain client-local and are lost on
reload because saving remains disabled until all 15 slots are filled. The first
valid save creates revision 1 and counts zero transfers. An unsaved empty team
locks and scores zero without creating an empty revision, and the following
Gameweek remains an empty draft. Provisioning stays idempotent and must never
clear an existing account's squad.

## 2026-08-17 — Root documentation is split by concern

**Decision:** Keep `README.md` for orientation, `ARCHITECTURE.md` for technical
boundaries, `DOMAIN.md` for Fantasy rules, `DATA_SOURCES.md` for provenance and
imports, `DESIGN.md` for interface rules, `DEVELOPMENT.md` for working practice,
`ROADMAP.md` for scope, and this file for durable rationale.

**Context:** The application grew from a visual prototype into a database-backed
Fantasy rules and scoring system. A single README no longer exposes enough
context for safe changes.

**Consequences:** Update the owning document in the same change as behavior.
Link rather than duplicate detailed rules across files. `AGENTS.md` points
contributors to the relevant context and keeps only non-negotiable instructions.

## 2026-08-17 — Game scoring is FPL-inspired with explicit Thai Fantasy deviations

**Decision:** Use the familiar FPL structure for appearances, goals, assists,
clean sheets, saves, cards, own goals, captaincy, automatic substitutions, Bench
Boost, Triple Captain, and Wildcard, but assign goalkeeper goals 10 points and
exclude bonus/BPS and Defensive Contributions.

**Context:** The product needs recognizable Fantasy behavior while retaining an
explicit Thai Fantasy ruleset. Bonus and defensive contribution data are not
part of the approved input/review workflow.

**Consequences:** Scoring differences must stay explicit in `DOMAIN.md`, the
public Rules page, and automated tests. Do not introduce an upstream FPL rule merely
because it exists there; it requires a new product decision and source data.

## 2026-08-17 — Historical selections store player classification snapshots

**Decision:** Store club, position, tier, and Thai status on every
selection-player row. Store player tiers as effective-from-Gameweek records.
Current Thai-status corrections apply to subsequent selections, while existing
selection snapshots preserve the prior decision.

**Context:** Club registration, nationality decisions, availability, and tier
can change during a season. Re-reading the latest player row would rewrite the
meaning and validity of an earlier squad.

**Consequences:** Score and historical display code should use selection
snapshots. New classification fields that affect eligibility should be assessed
for snapshot treatment and, where necessary, effective dating. Corrections
require an audit reason rather than silent mutation of history.

## 2026-08-17 — External football data is imported before runtime

**Operational workflow superseded on 2026-09-02:** Runtime remains
database-only, but reusable import implementations are no longer retained in
the repository. Source-data maintenance now uses reviewed task-scoped tools.

**Decision:** Fetch Thai League and Transfermarkt data through explicit scripts,
normalize and validate it, and persist it in PostgreSQL. Runtime pages read the
database and do not call those sources directly.

**Context:** The application needs stable page rendering, repeatable Fantasy
derivation, source provenance, and protection from runtime source outages or
schema changes.

**Consequences:** Data freshness depends on an import operation. Every source
mapping needs a stable external identifier and verification. A future scheduler
must invoke the same controlled import boundary rather than bypass it from page
code.

## 2026-08-22 — Player order is canonical and tiers are derived boundaries

**Tier boundaries superseded on 2026-08-25:** The canonical order remains, but
the current four-tier boundaries are defined by the decision above.

**Decision:** Store a complete versioned player ranking where rank 1 represents
the highest projected Fantasy points. Derive Level 1 from ranks 1–50, Level 2
from 51–150, and Level 3 from all remaining ranks for the 2026/27 preseason.
Published runs retain model/source facts and are never rebuilt in place.

**Context:** Tier proportions may change later, so tier alone is insufficient
as the durable evaluation. Prior-season official data has partial coverage of
the current squad pool and must be combined with current market value, expected
minutes, position priors, club context, and explicit confidence.

**Consequences:** A new proportion can reuse the stored order and publish new
effective boundaries. Source matching is conservative; manual exceptions use a
stable Transfermarkt ID, never a display name alone. Publication is blocked
after selection lock/scoring, preserves historical snapshots, and records an
admin audit entry.

## 2026-08-17 — Production demo mutations default to disabled

**Decision:** Server Actions reject demo writes in production unless
`FANTASY_DEMO_WRITE_ENABLED=true`.

**Context:** The prototype has state-changing team, transfer, scoring, and admin
actions but no authentication or authorization.

**Consequences:** Production should remain read-only by default. The flag is a
temporary safety guard, not access control. It must not be enabled for a public
deployment, and `/admin/fantasy` must not be treated as a production admin
surface, until identity and permission boundaries are implemented.

**Superseded on 2026-08-19:** Player mutations now resolve an authenticated
team and admin mutations require the database-backed `admin` role. Provider
launch remains separately gated by `AUTH_PRODUCTION_READY`.

## 2026-08-19 — Better Auth owns passwordless member and Guest identity

**Decision:** Use Better Auth with Email OTP and Google as the only member
methods, plus its anonymous plugin for Guest play. Store sessions for 30 days
with daily sliding refresh. Protect Email OTP requests with Turnstile and
database-backed rate limits; store OTP values hashed and rotate them on resend.

**Context:** Players must be able to begin without registering, while members
need cross-device access without application passwords. Google verified-email
matching should safely converge with an OTP-created account.

**Consequences:** Email OTP itself verifies mailbox ownership, so no separate
verification email exists. Google is trusted only for matching verified email;
different-email linking is disabled. Auth providers are opt-in and remain off
in production until the domain, privacy/terms, and provider setup are approved.

## 2026-08-19 — Guest Fantasy history survives auth access and linking

**Decision:** Keep Fantasy managers and teams when a Guest session expires.
Upgrading a Guest to a new account transfers manager ownership. Signing into an
account that already has a team keeps the account team and marks the Guest
manager abandoned; teams and selections are never merged.

**Context:** Fantasy scores and league history must remain reproducible, while
one account must have one manager identity and one team per season.

**Consequences:** The manager-to-auth-user foreign key is nullable and uses
`ON DELETE SET NULL`. Abandoned and expired Guest teams remain in rankings.
Operational cleanup may delete expired auth artifacts but must not delete
historical Fantasy data.

## 2026-08-20 — OTP delivery uses Resend with Mailjet fallback

**Decision:** Use Resend as the primary transactional email provider and
Mailjet as the only fallback. Skip either provider at 90% of its configured
daily or monthly allowance. Fall through after safely retryable hard failures,
but stop after an ambiguous network outcome to avoid sending two valid OTPs.
Reject unsupported provider names instead of silently ignoring stale
configuration.

**Context:** Two providers cover the intended free-quota strategy with less
configuration and operational surface than the previous three-provider route.
Resend remains the preferred sender and Mailjet supplies controlled continuity.

**Consequences:** Brevo has no runtime adapter or environment configuration.
The existing database enum value remains solely so historical delivery rows can
still be read without rewriting migration history. `EMAIL_FROM` must be valid
for both active providers, and delivery logs continue to exclude plaintext
addresses and OTPs.

## 2026-08-19 — OTP delivery uses ordered providers with quota headroom

**Superseded on 2026-08-20:** Runtime delivery now uses only Resend followed by
Mailjet. The historical database provider value is retained for old log rows.

**Decision:** Try Resend, Brevo, then Mailjet, skipping a provider at 90% of its
configured daily or monthly allowance and falling through after definite hard
failures. Do not fall through after an ambiguous network timeout, to avoid
delivering two valid OTP messages. Log only salted recipient hashes and delivery
metadata.

**Context:** Multiple free allowances reduce early operating cost, but retries
must not leak OTPs, addresses, or create confusing duplicate delivery.

**Consequences:** Provider limits are explicit environment configuration and
need monitoring as plans change. `EMAIL_FROM` must be valid for each enabled
provider. No OTP or plaintext recipient email is stored in the delivery log.

## 2026-08-14 — Neon Postgres and Drizzle own persisted application state

**Decision:** Use Neon Postgres for competition and Fantasy data, Drizzle schema
definitions in `src/db/schema.ts`, the shared server-only client in
`src/db/index.ts`, and committed generated migrations under `drizzle`.

**Context:** The product needs relational integrity, historical snapshots,
repeatable imports, scoring derivation, and environment separation beyond a
static UI dataset.

**Consequences:** Schema changes require reviewed forward migrations. Database
access stays server-only. The selected Neon branch determines the environment,
so migrations and direct data maintenance require an explicit target check. The
old static `src/lib/fantasy-data.ts` file is not a runtime source of truth.

## 2026-09-02 — The official Thai League roster owns current eligibility

**Decision:** Use tournament `224` from the Thai League official API as the
authority for active 2026/27 player registrations. Use Transfermarkt only to
enrich a reviewed same-club identity with market value, profile facts, and
partial prior-season match performance. Retain unmatched source players as
inactive historical identities rather than adding them to the Fantasy pool.

**Context:** Public squad aggregators can lag registrations and use different
transliterations. The official site now exposes the complete current-season
roster, while current market value and prior foreign-league match facts remain
useful for ranking newcomers.

**Consequences:** Current eligibility is auditable from official row/person
IDs. Cross-source matches use stable-ID exceptions and conservative name
matching within the same club. Ranking records distinguish estimated official
aggregates from partial match-level calculations, record unavailable scoring
components, and keep nationality out of the quality score.

## 2026-09-02 — Source-data maintenance implementations are task-scoped

**Decision:** Keep competition and Fantasy source data in PostgreSQL without
retaining reusable import, normalization, seed, or preseason-ranking scripts in
the repository. Build narrowly scoped temporary maintenance tools when a data
change is requested, verify the target Neon branch and postconditions, then
delete the tool and generated artifacts.

**Context:** The current season data has already been reviewed and persisted.
Keeping one-off pipelines and exports in Git creates noise and risks rerunning a
stale workflow against the wrong environment. The product owner prefers to
request each future data change explicitly.

**Consequences:** The repository cannot populate a blank database or promote
source data to production automatically. Each future update must reconstruct
only the required operation from current database state and cited sources,
preserve stable IDs, history, and audit context, apply to development unless
production is explicitly authorized, and remove temporary files afterward.

## 2026-08-31 — Classic leagues contain only real provisioned teams

**Partially superseded on 2026-09-04:** Explicitly marked bots may participate
in Overall. Private League restrictions and the exclusion of obsolete demo
seeds remain unchanged.

**Decision:** Maintain one automatic Overall Classic league per Fantasy season
for every Guest and member team. Private Classic leagues are member-only,
invite-only groups with an owner, an eight-character unambiguous invite code,
and limits of 10 owned leagues, 20 memberships, and 100 teams per league.
Owners cannot leave; deleting a league removes only the league and memberships.

**Context:** Seeded opponents and a demo Private League made standings look
populated but could not support trustworthy membership or management. Guests
still need a useful zero-friction competition while private groups require a
stable authenticated owner and privacy boundary.

**Consequences:** Season data maintenance never creates manager/team/score or
Private League records. Private mutations reauthorize the current member, lock fresh database
rows, validate limits transactionally, and append an audit row. Invite input is
case-insensitive but stored/displayed uppercase from an alphabet that excludes
`I`, `L`, `O`, `0`, and `1`. League detail is available only to members, and
only the owner receives the active invite code.

## 2026-09-04 — Separate admin navigation and internal participant reporting

**Decision:** Split administration into six task-focused routes sharing the
existing shell, with an explicit return to player mode. Show bot labels and
counts inside role-protected admin pages only. This is the internal-reporting
exception to the earlier prohibition on bot labels on website pages; player
surfaces continue to omit bot metadata.

**Measurement:** Count season teams rather than unique people. Seven-day activity
uses explicit save/revert confirmation times and excludes bots, abandoned
managers and automatic carryover. Show fifteen-player completeness separately.
No visit tracking, bot mutation interface or schema migration is introduced.

**Consequences:** Lifecycle controls no longer depend on the admin's personal
team. New lock/finalize operations record their operator and state transition in
the same database transaction. Existing history is not backfilled or rewritten.

## 2026-09-05 — Public documents render independently in each language

**Decision:** Keep the current Thai public URLs and add static `/en/…` documents
with localized metadata. Separate public and game root layouts, share RootDocument
and the existing AppShell, and make public account context neutral. Load game and
admin translation dictionaries only inside their own boundaries. Migrate Points
copy to server translation and common shell messages to explicit keys first.

**Context:** Database-dependent root providers made legal/help documents fail with
the game database. Recursive translation of streamed children caused initial
language changes and bundled internal copy into public pages.

**Consequences:** Public pages survive database outages and send the correct
language before hydration. Navigation across root layouts performs a full page
load. Member language settings persist in PostgreSQL; a non-sensitive preference
cookie supplies Guest SSR language, with one-time localStorage migration. The
development tester may override the request language using that cookie. Remaining
game screens retain their compatibility boundary until deliberately migrated.

## 2026-09-05 — Gate production promotion behind migration and readiness

**Decision:** Prepare GitHub Actions as the production release owner. Disable
Git-triggered main deployments in project configuration, stage an exact production
build without domain assignment, apply only hash-reviewed compatible migrations,
verify authenticated readiness, then promote and check the domain mapping.
Preview remains independent. Activation requires the credentials and settings
listed in `RELEASE.md` and a successful end-to-end release.

**Context:** Pushing application code previously deployed Vercel without applying
committed database migrations. Adding migration to every build would also affect
Preview and concurrent builds, and would not coordinate incompatible writers.

**Consequences:** The runner checks the explicit Neon branch and full migration
history, serializes transactions, rejects missing compatibility reviews and stops
coordinated changes before SQL. Application rollback never implies database
rollback. Migration review remains a prerequisite, not an inferred SQL property.

## 2026-09-06 — Document routes rejoin the game layout

**Decision:** Supersede the separate public-root decision for Rules, Help,
Privacy and Terms. Place all four routes under `(app)` so their initial render uses
the same identity, navigation availability and request language as game routes.
Remove the `/en/…` document routes, public provider, route language controls and
post-hydration identity request.

**Context:** A neutral public shell made the manager menu inconsistent with the
rest of the application. Restoring identity after hydration added a second account
state and a visible loading transition to otherwise shared navigation.

**Consequences:** Document routes render the manager menu consistently from the
server and follow the same account or device language as the game. They now depend
on the database-backed layout and may be unavailable during a database outage.

## 2026-09-08 — Historical optimal teams use deadline player-pool snapshots

**Persistence behavior superseded on 2026-09-09:** The deadline pool remains
the eligibility boundary, but the calculated optimal team is now stored during
score recalculation instead of being calculated on read.

**Decision:** Capture every eligible Fantasy player's club, position, tier, and
Thai status when a Gameweek locks. Calculate the admin-only best possible team
from that immutable pool and the latest derived player points, using a legal
15-player squad, normal captaincy, and automatic substitutions without chips or
transfer deductions. Resolve tied solutions deterministically. Reconstruct GW1
from the immutable published preseason ranking and deadline registration history.

**Context:** Current player records can change after a deadline, while score
corrections must still update the historical answer. Existing team selection
snapshots cover only players managers selected and cannot establish the whole
eligible pool.

**Consequences:** Gameweek locking now writes a pool snapshot before team
selections lock. The optimal team is computed on read and is never stored as a
manager team. A scored historical Gameweek without a trustworthy pool reports
an unavailable state instead of using current eligibility.

## 2026-09-09 — Optimal Gameweek teams are persisted during scoring

**Decision:** Persist one current best-possible-team result and its 15 player
rows per scored Gameweek. Build or replace it in the same transaction as normal
Gameweek score recalculation. The admin page reads the saved result without
running the optimizer. Backfill existing scored Gameweeks explicitly after the
schema migration.

**Context:** Optimizing across the full eligible player pool takes materially
longer than a normal database read and does not need to repeat for every admin
visit. Score corrections already pass through a controlled recalculation
boundary.

**Consequences:** The stored result includes lineup, bench order, captaincy,
automatic substitutions, score totals, and each selected player's point
breakdown. A correction atomically replaces the current result; correction
history remains in the existing admin audit and stat-override records rather
than keeping every optimal-team version. A missing or incomplete stored result
is shown as unavailable and is never calculated during a page request.

## 2026-09-09 — Optimal-team search uses an exact constraint solver

**Decision:** Model squad eligibility, formation, club, nationality, tier, and
captain constraints as a binary mixed-integer problem. Treat its objective as a
safe score upper bound, score each selected 15-player squad with the canonical
Fantasy rules, and exclude evaluated squads until the bound proves the best
result. Apply a bounded timeout to every solve attempt and fail the maintenance
operation instead of allowing a release to hang indefinitely.

**Context:** The original depth-first search was exact on small fixtures but its
loose global score bound required exploring an impractical number of legal
combinations across the 462-player production pool. The database transaction
therefore remained idle while the Node process consumed CPU, and the production
release timed out before promotion.

**Consequences:** Production-sized pools finish predictably while the persisted
answer still comes from the existing lineup, automatic-substitution, and
captaincy implementation. The optimizer now depends on the YALPS solver. Small
test fixtures retain the legacy exact search as a fallback; a large pool that
cannot be proven optimal fails visibly and leaves the previous persisted result
unchanged.

## 2026-09-09 — Optimal-team ties preserve the strongest full squad

**Decision:** Rank optimal-team results lexicographically: maximize the counted
Gameweek score first, then maximize the points of the four uncounted bench
players. Prefer a direct starting eleven over an equivalent result that depends
on unnecessary automatic substitutions, order outfield substitutes by points,
and use the highest- and second-highest-scoring eligible starters as captain and
vice-captain when their captaincy yields the same optimal score. Resolve only
the remaining tie by stable player identity.

**Context:** Maximizing only the counted score allowed an arbitrary legal bench
and an equivalent zero-minute captain with the top scorer as vice-captain. The
saved GW1 result therefore had the correct total but did not communicate the
strongest possible full squad or intuitive captaincy.

**Consequences:** The headline score and normal substitution rules remain
unchanged. Recalculation produces a canonical 15-player result whose badges and
bench match the admin view's meaning, and future Gameweeks inherit the same
ranking rule. An algorithm-version marker lets the release recalculate stale
historical results once after this change, then skip them on later deployments.

## 2026-10-11 — Club identity follows the viewed Gameweek

**Decision:** Use fresh eligible registrations for open squads and their restores
and carryover, and the deadline pool for historical club names and kits. Refresh
draft club metadata at lock with an audit; preserve original locked selections
and transfer revisions. A real-world move never counts as a Fantasy transfer.

**Context:** Zulj's carried selections retained Buriram after his Ratchaburi
registration became active. Reading those copied clubs produced incorrect kits
in GW3/GW4; restoring the original baseline could reintroduce the stale club.

**Consequences:** Historical displays remain stable after subsequent moves.
Missing pool references retain the saved club, and unavailable players remain
visible for replacement. Source errors in a backfilled pool are corrected only
with dated registration evidence, audit context and an optimal-team impact check.
