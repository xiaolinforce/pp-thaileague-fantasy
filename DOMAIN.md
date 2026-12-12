# Fantasy domain guide

## Purpose

The application models a Thai League 1 Fantasy Football season. A manager owns
a 15-player squad, selects a valid starting eleven and bench for each Gameweek,
uses limited chips, makes transfers before the deadline, and competes in
Classic leagues on total points.

This document describes the current implemented product contract. The pure
rules and scoring functions in `src/lib/fantasy` are the executable source of
truth and must change together with this guide and their tests.

## Core terms

| Term               | Meaning in this application                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Competition season | The imported Thai League competition and fixture season on which Fantasy is based.                                             |
| Fantasy season     | The game configuration attached one-to-one to a competition season.                                                            |
| Gameweek           | A numbered scoring period whose deadline is derived from the first fixture kickoff.                                            |
| Fantasy player     | A registered competition player with a locked Fantasy position, Thai classification, availability, and effective tier history. |
| Manager            | The persistent Fantasy identity owned by an auth account while active; it may outlive a Guest session.                         |
| Selection          | One team's squad, lineup, captaincy, active chip, and transfer settlement for one Gameweek.                                    |
| Selection snapshot | The club, position, tier, and Thai status copied onto a selected player for historical consistency.                            |
| Transfer revision  | An ordered record of confirmed or cancelled pre-deadline squad revisions.                                                      |
| Player match stats | Imported or reviewed match facts used by the points engine.                                                                    |
| Fantasy assist     | An optional reviewed assist value that overrides the source assist count for scoring.                                          |
| Player ranking     | A versioned preseason projection ordered from rank 1 (highest expected points) through the full active player pool.            |
| Classic league     | A season-long ranking by total points with transfer count and team name as tie-breakers.                                       |

## Squad and lineup rules

| Rule                       |             Current value |
| -------------------------- | ------------------------: |
| Squad size                 |                        15 |
| Goalkeepers                |                         2 |
| Defenders                  |                         5 |
| Midfielders                |                         5 |
| Forwards                   |                         3 |
| Starting players           |                        11 |
| Minimum starting formation | 1 GK, 3 DEF, 2 MID, 1 FWD |
| Maximum from one club      |                         3 |
| Maximum foreign players    |                         7 |

The starting eleven may use any formation that meets the minimums and the
fixed squad composition. The bench contains one goalkeeper at order `0` and
three outfield players at orders `1` through `3`. Exactly one starter must be
captain and one different starter must be vice-captain.

When a starter is manually swapped with a bench player before the deadline,
the incoming starter inherits the outgoing starter's captain or vice-captain
role. Swapping players who are both in the starting eleven keeps each role with
its existing player.

Every real player and vacant draft slot may initiate a swap with any other
meaningfully different lineup slot. Two vacant slots with the same required
position cannot be swapped because the move has no lineup effect. A vacancy keeps its required player
position while exchanging lineup role and bench order with a player or another
vacancy. Cross-position swaps are allowed only when the placeholder-complete
lineup still satisfies the starting-formation and bench structure. Captaincy
follows the same starter/bench inheritance rule, so a vacancy may temporarily
carry the role until its replacement is added.

An unavailable player cannot be added to a newly validated squad. Existing
selection rows retain their snapshots so later availability or classification
changes do not rewrite history.

Real-world club transfers do not count as Fantasy transfers. Open squad reads,
normal saves, baseline restores and next-Gameweek carryover resolve current
eligible registrations in the same competition season and Bangkok date range.
A move can make an existing squad exceed the three-player club quota; the Team
screen shows the existing validation warning and the manager chooses replacements.
Unavailable retained players remain visible and removable, but cannot be bought
or included in a newly validated save. Baseline restore retains those identities.

At lock, club snapshots on current drafts are refreshed from the deadline pool
with audit context. Player choices, lineup roles, captaincy and transfer counts
are preserved. Historical Points (including the highest-scoring-team dialog)
and admin team points resolve club names and kits from that Gameweek's deadline
pool, falling back to the saved selection club only when the player has no pool
reference. Locked selection rows and original transfer revisions are not rewritten
by later registrations. Provenance errors in a backfilled pool require an explicit
reviewed data correction and an optimal-team impact check.

## Thai classification

The competition import retains source nationality text, while the Fantasy
player stores an explicit `isThai` decision and its source. Season setup
recognizes nationality text containing Thai, Thailand, or ไทย. An administrator
may correct the current result with a reason; existing selections retain their
earlier Thai-status snapshot.

Mixed-heritage eligibility is a product decision represented by the explicit
Fantasy classification; it must not be re-inferred in UI code.

## Tier slots

The current rules use two tiers. Level 1 is limited to **five players across
starters and substitutes**. Level 2 fills the remaining places up to the
15-player squad size. There is no minimum number of Level 1 players: all 15
players may be Level 2.

| Level | Nominal slots |      Cumulative maximum |
| ----: | ------------: | ----------------------: |
|     1 |             5 |              Level 1: 5 |
|     2 |            10 | Levels 1–2 combined: 15 |

The ten nominal Level 2 slots are not a separate maximum or minimum. Unused
Level 1 places may be occupied by Level 2 players. The other squad, lineup,
club, nationality, transfer, captaincy and chip rules are unchanged.

## Tier transition and historical rules

### Relief after performance reclassification

An authorized tier-change event may push an existing complete squad above five
Level 1 players. That selection receives an explicit identity-based allowance;
arbitrary over-quota squads do not qualify. The manager may save unchanged
Level 1 identities, lineup/captain changes, Level 2 transfers and gradual Level
1 removals while over quota. A resulting squad above five may contain only
authorized Level 1 identities, even when its count is lower than before. A
complete resulting squad at five or fewer uses normal rules and may introduce
new Level 1 players in the same save. All other constraints, transfer charges
and chips remain unchanged.

A successful save or restore removes sold identities from the allowance. At
five or fewer it ends. Unsaved removals can be undone; restoring an old revision
cannot resurrect consumed permission or use historical tiers to bypass current
rules. The remaining allowance carries to the next selection while its locked
predecessor remains immutable. Auto-fill preserves selected players and uses
the same identity constraint. Optimal-team calculation has no personal relief
and retains the ordinary five-player limit.

Reclassification uses `publishTierChange` inside a season-locked transaction.
Open events update tiers, draft snapshots, allowances and audit records
atomically. Planned events store their proposed changes and activate when that
Gameweek opens, using squads actually held at activation. Multiple events are
ordered by creation time and ID. A later promotion can extend or reopen relief
only for currently held players; a demotion to five or fewer ends it. Closed
Gameweeks cannot be reclassified through this path.

`adoptAuditedTierChange` can recover a previously reviewed maintenance event
only from its decision list, affected-team evidence and saved revisions. It
replays subsequent removals, checks current classifications still match, and
is idempotent by source audit ID. It never edits the source event's tiers,
historical snapshots or scoring.

### Initial two-tier transition

The owner-approved 2026-10-25 transition applies to the Gameweek that is open
when migration `0023` runs and every planned Gameweek. Former Level 1 players
remain Level 1; former Levels 2, 3 and 4 become Level 2. No projection reranking
is performed to choose a new elite group.

Each Gameweek stores `tierRulesVersion`: `two-tier-v1` for the new 5/10
allocation, or `four-tier-v1` for the historical 3/3/6/3 allocation with
cumulative limits 3/6/12/15. Migration `0023` marks existing closed Gameweeks
as historical. Future Gameweeks default to `two-tier-v1`. Recalculation of the
best legal team uses the selected Gameweek's rule version, never today's global
quota. Normal player and team scoring is unchanged.

Source effective-tier rows, published ranking rows, old transfer revisions and
locked selection snapshots are preserved. Server reads interpret legacy tiers
3/4 as 2 only under `two-tier-v1`. A missing source tier defaults to 2 under
the new rules and 4 under historical rules; other unknown values are rejected.
New saves, baseline restores, carryover and deadline pools persist the target
Gameweek's tier interpretation. Locking normalizes remaining legacy draft
snapshots with audit context, without changing players, lineup, captaincy or
transfer revisions. Merely deploying or migrating does not count as a manager
save, transfer, or team confirmation, and does not rebuild existing bot squads.

## Player ranking

The canonical preseason ranking remains a versioned, immutable-after-publication
projection. Rank 1 has the highest projected Fantasy points. Position rank and
projected points still support quality bands within each current position/tier.
Published historical tier boundaries, their source counts, and the legacy
`fantasy_tier_definitions` rows remain provenance rather than the current
runtime quota configuration. Current rules come from `src/lib/fantasy/rules.ts`
and the Gameweek's stored version.

New classification edits must use a tier allowed by the selected Gameweek's
rules. Future ranking publications must respect that same rule version and
retain source IDs, confidence, configuration, manual adjustments and audit
context; they must not rewrite already published runs or locked history.

### Player ownership

Player ownership is the percentage of counted teams whose saved Gameweek
selection contains that player. A counted team must be active, belong to a
Guest or member manager rather than a bot or abandoned identity, and contain
exactly 15 selection-player rows. Empty and partial drafts do not enter either
the numerator or denominator.

Each player stores the selected-team count, common counted-team denominator,
percentage rounded to one decimal place, and calculation time separately for
each Gameweek. A save or restore updates the current Gameweek values inside the
selection transaction. Gameweek carryover creates the next snapshot, locking
finalizes the current snapshot, and a secret-protected scheduled reconciliation
rebuilds the open Gameweek from canonical selections. Runtime market reads use
the stored rows and never aggregate all teams.

### Automatic squad completion

Before the deadline, a manager may fill every vacant draft slot automatically.
The market and saves use each player’s locked Fantasy position when present.
Auto-fill preserves eligible selections even when absent from the published
ranking. Only ranked players can fill vacancies. The suggestion ignores market
display filters and uses fresh availability, club,
position, Thai-status, and effective-tier data interpreted with the current Gameweek rules. It first
minimizes the shortfall from five Level 1 players, without removing existing
choices or requiring five when constraints make that impossible. Among equally
good allocations it prefers the highest-projected goalkeepers within each
club’s best available tier, then maximizes foreign-player use up to the hard
limit. Only after those priorities tie does it prefer the best feasible quality
band, minimizing first the worst band used and then the total band distance.
Quality bands are calculated separately within each position and tier from the
published projected points, with overall rank breaking equal projections. Each
band contains the larger of three players or 25% of that position-tier group,
rounded up. After 30 counted teams exist, higher stored ownership breaks an
otherwise equal quality-band profile; before that sample threshold, ownership
has no effect. Randomness resolves the remaining ties. Ownership does not
change captaincy assignment. Club,
foreign-player, cumulative tier, position, duplicate-player, lineup, and bench
constraints remain hard limits.

For goalkeeper inference, a lower tier number is better; goalkeepers tied for
their club's best tier are compared by projected points, preserving equal
projections as ties. This is an inference; the data has no explicit depth chart. Auto-fill treats the manager's current formation
and lineup assignment as fixed: it fills each vacant slot without changing any
existing starter, substitute, or bench order. When starter and substitute slots
for the same position are both vacant, the better-tier newly selected player
fills the starter slot first; quality band precedes randomness within the same
tier. A likely club starting goalkeeper takes priority for a vacant
starting-goalkeeper slot. Existing valid captain and vice-captain assignments
remain unchanged. Any missing captain or vice-captain is assigned independently
from the best remaining tier, favoring forwards, then midfielders, defenders,
and goalkeepers. The same quality-band preference precedes randomness when tier
and position tie. The suggestion changes only the client draft and has no
transfer or persistence effect until the manager saves through the normal
validation path.

## Deadlines and Gameweeks

The deadline is 90 minutes before the first kickoff in that matchweek. Squad,
lineup, transfer, captain, and chip changes are accepted only before the stored
deadline.

An admin can reschedule an unstarted fixture in its original matchweek. If its
Gameweek is planned or still accepts squad changes, rescheduling updates the
stored deadline when the first confirmed kickoff changes. An open Gameweek
requires the proposed deadline to be in the future. These edits require at
least one confirmed kickoff in the round after the change. Once the stored
deadline has passed or squads are locked, kickoff edits preserve the deadline
and all selection and scoring snapshots.

The current operational lifecycle is:

1. `planned` — seeded but not the active market.
2. `open` — accepts the current Gameweek's changes.
3. `provisional` — team selections are locked and scores can be recalculated.
4. `final` — the Gameweek is marked complete and derived scores are final.

The database enum also contains `locked`, but no current admin transition uses
it. Do not assume a distinct locked phase without adding and documenting its
behavior.

When the current Gameweek is locked, its settled squad and lineup are copied
into the next Gameweek as the initial draft. A new team that has not saved a
complete squad locks with an empty selection, scores zero, and carries an empty
draft into the next Gameweek.

Locking and finalization are atomic lifecycle transitions. Locking requires an
`open` Gameweek and a contiguous `planned` successor except at the season end.
Finalization requires a provisional Gameweek with finished fixtures, full match
coverage, reviewed player statistics, recorded scores and matching goal totals.
Score recalculation and the final status commit together. From match operations,
admins can lock an open Gameweek at its first kickoff and finalize a completed
Gameweek directly. Nene's matchday instructions
require an explicit message from the owner naming the Gameweek before using Final.

An admin can publish a verified Thai League 1 full-time score after kickoff
while Fantasy stats are pending, including before the Gameweek is locked. The
fixture is finished for public results. The whole-match import records player
stats and recalculates Fantasy points after the Gameweek becomes provisional.
While the fixture awaits that import, individual stat corrections are unavailable
and Gameweek finalization still requires full coverage. Corrections recheck the
fixture, Gameweek, roster and submitted revision under the season lock. Partial
provisional entries must fit the published result. Final corrections must keep
the complete match consistent with that result before recalculation.

On the Points view, a squad member without a match-stat row remains pending
until scoring is complete. During provisional scoring, a missing result does not
trigger automatic substitution or vice-captain fallback; a recorded zero-minute
result does. Once the Gameweek is final, a missing result counts as zero minutes
for substitution and captaincy and is presented as a zero-point result so every
selected player has a final score.

When the last Gameweek has no `open` or `planned` successor, authenticated
routes use the latest Gameweek as a read-only display context. Existing teams
retain access to their final squad, points, fixtures, and standings. A manager
who first arrives after the season closes may receive a season team and Overall
membership, but the system does not create a selection retroactively and every
team mutation remains closed.

## Transfers

- Each deadline adds two free transfers, capped at four.
- Net transfers compare player IDs in the previous and next squads.
- A team's opening Gameweek is its first Gameweek without an earlier locked,
  complete squad. Transfers remain unlimited until that Gameweek's deadline,
  including revisions after the first complete squad is saved. If an incomplete
  draft is carried forward, the opening allowance continues until the first
  Gameweek in which the team locks a complete squad.
- Transfers beyond the available free balance cost four points each.
- A manager may confirm at most three chargeable transfers in one Gameweek,
  limiting the transfer deduction to 12 points. A draft may temporarily exceed
  that amount, but it cannot be saved until it returns within the limit.
- Before the deadline, Reset prepares the complete start-of-Gameweek squad,
  lineup, bench order, captaincy, and chip as an unsaved client draft. In a
  team's opening Gameweek, whose true baseline is empty, it prepares an empty
  15-slot draft. Reset never changes the persisted selection, transfer
  revisions, transfer settlement, pending point deduction, or player
  ownership; those change only after an explicit valid Save.
- Wildcard makes that Gameweek's transfers free and preserves the accumulated
  free-transfer balance before adding the normal weekly allowance.
- Every team's opening-Gameweek transfers and Wildcard transfers are free and
  exempt from the chargeable-transfer limit. Opening-Gameweek settlement uses
  the same unlimited-transfer rule as the displayed draft allowance and
  validation, including for teams joining after Gameweek 1.
- League tie-breaking counts locked net transfers, excluding Wildcard weeks.

## Chips

The supported chips are Triple Captain, Bench Boost, and Wildcard. Each chip
may be used twice per season. Only one chip may be active in a Gameweek, and
the same chip may be used in consecutive Gameweeks when uses remain. Wildcard
is unavailable in Gameweek 1 and becomes available from Gameweek 2.

| Chip           | Effect                                                               |
| -------------- | -------------------------------------------------------------------- |
| Triple Captain | The scoring captain receives three times base points instead of two. |
| Bench Boost    | All 15 players count; automatic substitution is not applied.         |
| Wildcard       | Chargeable transfer points are zero for the Gameweek.                |

## Player scoring

Appearance points are 1 for playing fewer than 60 minutes and 2 for playing at
least 60 minutes. Zero minutes scores zero appearance points.

For Fantasy scoring, a confirmed appearance has a minimum recorded duration of
one minute, including a substitute who enters during stoppage time or plays for
less than a full minute. Zero minutes means the player did not enter the pitch.
This owner-confirmed convention also preserves automatic-substitution and
captaincy behavior: a brief appearance counts as having played. On 2026-09-04,
Marlon and Kirati Kaewnongdang entering at 90+5 therefore each earn one appearance
point. Retain the actual substitution timestamp in the source/audit context;
the one-minute minimum is a Fantasy convention, not an exact elapsed-time claim.

| Event                                | Goalkeeper | Defender | Midfielder | Forward |
| ------------------------------------ | ---------: | -------: | ---------: | ------: |
| Goal                                 |         10 |        6 |          5 |       4 |
| Assist                               |          3 |        3 |          3 |       3 |
| Clean sheet after 60+ minutes        |          4 |        4 |          1 |       0 |
| Every 3 saves                        |          1 |        0 |          0 |       0 |
| Penalty save                         |          5 |        5 |          5 |       5 |
| Penalty miss                         |         -2 |       -2 |         -2 |      -2 |
| Every 2 goals conceded while playing |         -1 |       -1 |          0 |       0 |
| Yellow card                          |         -1 |       -1 |         -1 |      -1 |
| Red card                             |         -3 |       -3 |         -3 |      -3 |
| Own goal                             |         -2 |       -2 |         -2 |      -2 |

Fantasy assists override source assists when a reviewed value exists. The game
intentionally excludes FPL bonus/BPS and Defensive Contributions.

Player form is a presentation value derived from scored match facts, not a
projection. It is the arithmetic mean of the player's Fantasy points across
the club's latest five finished fixtures, excluding a score published ahead of
its whole-match import until that import completes. An eligible club fixture
without a player match-stat row contributes zero for that player. With fewer
than five eligible fixtures, the mean uses the available fixtures. With none,
form is zero and the statistics UI shows its no-data state.

## Automatic substitutions and captaincy

For a normal Gameweek, starters with confirmed zero minutes are considered in
ascending Fantasy player ID order, independent of query order, points, cards
and captaincy. Each may be replaced by the first
eligible bench player who played and leaves a valid formation. A goalkeeper
can only replace a goalkeeper; outfield replacements cannot be goalkeepers.
Each bench player can be used once.

If the captain records zero minutes, the vice-captain receives the captain
multiplier. If neither plays, no captain bonus is awarded. Bench Boost counts
the whole bench directly and therefore skips automatic substitution.

## Best possible Gameweek team

After scoring begins, the admin may inspect one deterministic highest-scoring
hypothetical team for the Gameweek. The team uses the eligible player pool and
club, position, tier, and Thai-status classifications captured at its deadline.
It must contain a legal 15-player squad, starting eleven, ordered bench,
captain, and vice-captain. Normal scoring and automatic substitutions apply;
chips and transfer deductions do not. Among teams tied for the highest score,
the canonical result maximizes the four uncounted bench players' points, avoids
unnecessary automatic substitutions, assigns captain and vice-captain to the
highest- and second-highest-scoring starters whose captaincy produces that
score, and resolves any remaining tie by stable player identity. The bench
points remain supporting information and never add to the Gameweek total. The
hypothetical team does not imply that it was owned by a manager.
The current result and its player-point breakdown are persisted when Gameweek
scores are calculated. Corrections replace that saved result from current
derived player points without rewriting the historical pool. The admin page
reads the saved result and does not run the optimizer on page load.

## Match corrections and standings

Fixtures are associated with the original competition matchweek. Corrected or
late player stats can be rescored, and the scoring service upserts player and
team derived totals for that same Fantasy Gameweek.

Each recalculation also stores the Gameweek's rounded average points and highest
points across all scored teams whose locked selection contains at least one
player. The current manager's team participates in both values. If no eligible
team has been scored, both summaries are zero.

Classic standings sort by:

1. Total points, highest first.
2. Counted transfers, lowest first.
3. Team name, locale order.
4. Team ID as an invisible deterministic fallback when names also match.

Overall ranks are rebuilt in the same transaction as provisional/final score
recalculation and stored as the latest standings only; historical rank snapshots
are not retained. The database stores the rank of every team present at that
refresh, while the Overall dialog exposes only ranks 1–100 and does not repeat
the current team's own-rank callout. A newly provisioned team has no rank row
until the next refresh, so its Overall card shows “รออัปเดตอันดับ”. Private
League standings continue to be derived on read and paginated in groups of 25.

Every Guest and member team joins the season's single Overall Classic league
automatically and cannot leave it. Guests may view and compete in Overall but
cannot create, join, or manage Private Leagues.

Private League membership, management and team names freeze as soon as the
last Gameweek locks, including while points remain provisional. Existing
standings remain readable. Overall detail uses the stored scoring Gameweek
and its status even when another Gameweek is open.

Private Classic leagues are invite-only and visible only to their members. A
member may own at most 10 and belong to at most 20 Private Leagues in one
season; each League holds at most 100 teams. Creation enrolls the owner as the
first member. Owners may rename the League, rotate its invite code, remove
other members, or delete the League, but cannot leave or remove themselves.
Deletion removes only the League and memberships; teams, selections, scores,
and historical Fantasy results remain unchanged.

Creating or joining a Private League opens its member-only detail page. Owners
see the active invite code and management controls there; non-owners see their
membership controls. An invite URL returns a signed-in or newly upgraded member
to the same invite preview so they can confirm membership after authentication.

Invite codes contain exactly eight uppercase characters from
`ABCDEFGHJKMNPQRSTUVWXYZ23456789`, excluding `I`, `L`, `O`, `0`, and `1`.
Input is case-insensitive and display is uppercase. League names may duplicate,
contain 3–40 characters, and follow the same character, reserved-name, and
abuse policy as team names. Cup leagues, head-to-head scoring, public
League sharing, and live price changes are not implemented.

## Accounts, Guests, and names

Internally marked bot managers may also own one team per season without an auth
account. Their initial squad is auto-filled and saved before the current open
Gameweek deadline, with normal classification snapshots, captaincy, and revision
1 at zero transfers. They receive no retroactive selections or fabricated scores.
Bots participate in Overall, Gameweek averages, and highest scores normally,
but are not automatically enrolled in Private Leagues. Their squads carry into
later Gameweeks through the existing lifecycle; transfers, lineup changes, or
chip use require a separate owner instruction. Bot identities and histories are
retained indefinitely. Internal reports distinguish bot teams from human-owned
or preserved Guest teams; team counts do not measure active people.

- A user may start as a device-bound Guest or authenticate with Email OTP or
  Google. There are no passwords.
- Guest and member sessions expire after 30 days and slide forward when the
  user returns. Losing a Guest session does not delete its manager, selections,
  scores, or standings.
- Every account owns one manager identity. The manager owns at most one team
  per Fantasy season.
- A new team joins every Overall league for that season with an empty opening
  draft. The Team screen presents 15 position-locked slots in a 4-4-2 starting
  shape plus one goalkeeper and three outfield bench slots. No player snapshot
  or transfer revision is stored until the manager saves a valid 15-player
  squad; the opening squad does not count as transfers.
- The team name is the only public Fantasy display identity. Authentication
  provider names are internal metadata and are not displayed as a second name.
- Guest team names are random and cannot be edited. Member team names are 3–30
  characters and accept Thai, English, digits, spaces, period, underscore, and
  hyphen after whitespace normalization and abuse/impersonation filtering.
- Team names are unique per Fantasy season with case-insensitive comparison. A
  member may change the team name up to three times per season.
- Upgrading a Guest to a new member preserves the Guest manager/team. If the
  destination account already owns a team, that account team wins: the Guest
  manager becomes `abandoned`, stays in historical rankings, and is not merged.

## Internal participation measurements

Admin participation statistics count season teams, not unique people. Member,
Guest, bot and preserved Guest counts use manager identity markers. Recent
activity means a member or non-abandoned Guest has a selection confirmation
from saving or reverting a squad within seven days. Automatic Gameweek carryover
and bot actions are excluded. The fifteen-player statistic counts active teams
with fifteen stored selection members in the chosen Gameweek, including
carryover. It is a completeness measure, not a new Fantasy eligibility rule.

## Saving and correction consistency

A save accepts exactly 15 distinct UUID player IDs with valid lineup, bench and
chip values. Every submitted player must resolve to fresh eligible database
state; missing players are rejected rather than filtered out. Revision squads
contain exactly the validated IDs. Invalid historical opening baselines fail
closed and require an administrator review.

The client submits its selection ID and last revision. A newer save from another
window requires loading the latest team before another confirmation. Locking,
classification changes and scoring serialize against saves, and the deadline is
checked again immediately before writing. Server-side correction failures roll
back inputs, audit context and every derived score/rank together.
