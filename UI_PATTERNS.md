# UI patterns

## Purpose

This document translates the quality demonstrated by `/team` and `/points`
into reusable interface patterns. `DESIGN.md` owns product-wide rules;
`UI_REVIEW.md` owns evidence and route maturity. This file owns the practical
compositions contributors should reuse or adapt.

The reference routes are not templates to copy wholesale. Promote a pattern
only when its purpose, content hierarchy, states, and responsive behavior are
understood. Keep route-specific behavior route-specific.

## Pattern promotion rule

A visual treatment becomes a shared pattern when it:

1. solves the same user problem in more than one reachable surface, or is a
   deliberate product-wide foundation such as the shell;
2. has a stable semantic role and state model;
3. works in Thai and English, with long content and narrow containers;
4. has keyboard, focus, and accessible-name behavior; and
5. can reuse the existing tokens, Fantasy components, or UI primitives.

Do not promote coincidence. A layout that exists only because one route has a
football pitch, a score rail, or an admin table remains local to that route.

## Shared compositions

| Pattern                  | Purpose                                                           | Current implementation direction                                                  |
| ------------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Product shell            | Stable navigation and manager context around product routes.      | `AppShell` with Desktop sidebar or compact Top bar/drawer.                        |
| Semantic page identity   | Name the route for screen readers and orient visible content.     | `PageHeader` plus visible task/status content as needed.                          |
| Task surface             | Group one meaningful job and its local action.                    | `product-card` or a purpose-built workspace surface.                              |
| Consequential status     | Show deadline, lifecycle, deduction, or risk before an action.    | Written callout/banner with color and icon as support.                            |
| Local primary action     | Commit the state currently being edited.                          | One primary button close to validation and changed state.                         |
| Supporting metric group  | Compare a small set of values around one primary result.          | Stable numerics; primary value visually dominant.                                 |
| Filter and sort controls | Narrow a data set without changing domain truth.                  | Labelled controls in task order; preserve selection state.                        |
| Scan-friendly row/list   | Compare repeated identities and values quickly.                   | Consistent identity, aligned values, and local action.                            |
| Data table               | Compare genuinely tabular records.                                | Written headers, aligned numerics, narrow-screen scroll.                          |
| Detail dialog            | Inspect secondary detail without losing page context.             | Shared `DialogContent`; bottom sheet on Mobile, centered dialog on wider screens. |
| Inline data state        | Explain loading, empty, or failed data within its owning surface. | Shared Fantasy data state or `inline-empty-state`.                                |
| Responsive disclosure    | Reduce simultaneous density without removing capability.          | Tabs for peer workspaces; accordion for supporting tools.                         |
| Document page hero       | Name a reading or account page and state its purpose.             | `PageHero`: orange icon tile, `h1`, one-sentence description.                     |
| Document contents        | Jump within a long document and show the section being read.      | `DocumentToc`; `aria-current="location"` marks the section in view.               |

## Dialogs on Mobile

Use `mobileLayout="sheet"` for quick filters, pickers, and secondary details.
Below the 48rem Tablet breakpoint, the sheet rises from the bottom and can be
closed by dragging the top handle or pressing its visible close button. Keep the
body scrollable independently and keep persistent actions, such as the market
filter's Done button, outside that scroller. The sheet slides down on dismissal
and respects reduced-motion settings.

Give a sheet whose content loads after it opens, such as the Top 100
standings, its final height from the start. Otherwise the slide-up animates
the short loading state and the full sheet appears to jump into place.

Shared `Select` options keep a 44px minimum height below Desktop so they stay
easy to tap; do not shrink them in route styles.

Use `sheetOnTablet` when an interaction also needs the bottom-sheet layout on
Tablet, as with the News filters. The handle and close button use the same
behavior at both widths.

Use spacing and the shared footer background to distinguish dialog and
confirmation actions from the body.

Use a centered alert or `mobileLayout="center"` for short confirmations that
require a deliberate decision. Longer editing workflows can use the full-height
product dialog on Mobile to leave room for validation and the keyboard.

## Information hierarchy pattern

Use this hierarchy when applicable:

1. **Scope or consequence:** Gameweek, deadline, league, filter context, or
   account state.
2. **Primary task or result:** the squad workspace, score, standings, fixture
   list, settings form, or admin operation.
3. **Local decision support:** validation, comparison metrics, eligibility,
   form guidance, or supporting detail.
4. **Secondary exploration:** player breakdown, rules, historical detail, or
   less-frequent actions.

Do not start a page with decorative summary cards when the user first needs to
make a decision or understand a blocking state.

## Shared fixture browser

`FixturesBrowser` under `src/components/fantasy` owns the Gameweek selection,
date grouping, club-color identity, score/kickoff display, and empty state for
the public `/fixtures` route. The route wrapper owns the application shell
and loads the server-only fixture dataset. Thai and English labels come
directly from the language context.

On `/fixtures`, a finished fixture with both scores is a
full-row button whose score sits in a soft orange pill. It opens the shared
`product-dialog` match detail: Gameweek and full-time eyebrow, a scoreboard
with club colors and names (home left, away right; no home/away labels),
date/time/venue, then scorers with assists,
cards, and the five highest Fantasy scores from that match. Source data has no
event minutes, so lists are grouped by side rather than drawn as a timeline;
own goals count for the opposing side and are labelled. Stats hold per-player
totals, not goal-by-goal pairs, so assisters are never placed under a scorer:
each side ends its goal list with one "แอสซิสโดย" / "Assisted by" summary line.
Every name uses the short name (Thai, then English short name, then full name).
Details load on first open with a skeleton, show a retryable error, and explain
when no player statistics or goals exist. When recorded scorers do not account
for the scoreline, say so instead of inventing the remainder. Other fixture
states stay non-interactive.

On both fixture pages, a browser-supplied score occupies the row's usual
score or kickoff position. On wider screens, the score aligns with the team
names. An orange badge floats above the score without changing the row height.
The home match previews and both calendars share the badge-to-score spacing at
each breakpoint.
It shows the current minute or match phase and blinks once per second. With
reduced motion, it stays steady. At full time the score uses the same soft
orange pill as a published result. Show the shootout tally beneath the score.
Use the same compact shootout text during play and at full time.
While a match is in play but no score is available, the same blinking badge
reads แข่ง / Live above the kickoff time; screen readers hear that the match
is in play and when it kicked off. The row stays static until a score arrives.
The published result controls access to the result dialog. Center links to the
sources currently supplying in-progress scores below the fixture list.

On the home previews and both calendars, a row with an in-progress score
opens a live match dialog. For each reported goal or card, show the player
name when supplied, with the minute and event type underneath. Place each
event on a separate chronological row, with the home side on the left and
the away side on the right. Show an explicit empty state if there are no
reported events. Scheduled rows remain static. Published results keep their
own match-detail dialog.

Home and `/fixtures` share a calendar of numbered rounds and make-up rounds.
A scheduled, live or finished match on or after the first confirmed Bangkok
date of a higher Gameweek appears once, in the make-up round following the
highest Gameweek that has started by that date. Group all such matches in
the same gap together in kickoff order, including after the final Gameweek.
Undated, postponed, unconfirmed and cancelled fixtures stay in their original
round and cannot establish a round start. Match details and Fantasy scoring
keep the original Gameweek.

On entry, open the round of a fixture marked live. Otherwise, keep the round
of the most recent scheduled or finished kickoff on the current Bangkok date
once that kickoff has passed. When no fixture qualifies, open the round of
the next scheduled kickoff, then fall back to the last round with a finished
fixture or the first available round. An open page keeps the selected round.

The `/thai-football` calendar reuses the fixture date groups, team rows and
centered score or kickoff. Its scope is the Bangkok calendar month in
`?month=YYYY-MM`. The arrows move one month and the central button opens the
month and year picker. Both fields use the shared Select. Year options include
years with fixtures, the current and following Bangkok calendar years, and
the selected year. When a month has both upcoming fixtures and scored results,
show two view buttons below the month selector. Open Fixtures by default for
each month and include scheduled, live and postponed matches. Results shows only
finished matches with scores for both teams. Show the latest result date first
and keep kickoff order within each day. Each row names its competition. The
calendar and standings use saved club colors, finding the club by ID or by a
unique full-name match. National teams use circular flags. The calendar retains
country flags for foreign clubs without a saved palette. Other teams without a
palette use neutral gray. If a shootout decided a match,
the row shows its shootout score on a separate line below the match score pill.
Finished match details use the shared scoreboard and show the round, date,
recorded venue, and shootout score where available. The match source opens in
a new tab.

## Action pattern

- Give each local task one visually dominant action.
- Place the action next to the state it commits or changes.
- Keep secondary actions quieter and destructive actions explicit.
- Disable the action during pending work and expose written progress.
- Admin submit/action buttons use `AdminActionButton` for a decorative spinner,
  localized progress, disabled/busy semantics, and a screen-reader status. Native
  Server Action forms read `useFormStatus`; filters and confirmation/retry actions
  supply their own transition state. The existing `.spin` reduced-motion override
  keeps the icon stationary without removing written progress.
- Keep admin save confirmations visible during the operation, disable their
  confirmation/cancel controls, and close them only after success or failure.
- Preserve local input after validation or server failure.
- Confirm a consequential action with the affected object, consequence, and
  escape path.
- Do not use an icon-only action unless space and repetition justify it; it
  still requires an accessible name and visible focus. A repeated row action
  such as removing a league member is an outlined 36px icon button.
- Stack unrelated settings actions on separate full-width rows, so a routine
  save never shares a row with a destructive action.
- Report the result of an action with the shared toast. It sits above the
  analytics consent bar through `--consent-height`; do not add a second offset.
- Keep names that members choose, such as leagues and teams, out of the
  dictionary with `data-localize="off"`, including screen-reader headings.
- Use `NotFoundState` from `src/components/fantasy/not-found-state.tsx` for a
  missing page or record, with one action back to the relevant list.

## Responsive transformation pattern

Desktop space may expose primary and supporting regions simultaneously. At
Tablet and Mobile, choose the transformation that preserves the task:

- **Stack** when regions have a natural reading order.
- **Tab** when regions are peer workspaces and only one needs to be operated at
  a time, as Team does for Squad and Player Market.
- **Disclose** supporting controls with an accordion when they remain easy to
  find and do not hide a required next action.
- **Scroll horizontally** only for real tables or compact filter strips.
- **Reflow metrics** while retaining their comparison relationship.

Avoid fixed widths that assume short English copy. A transformation must retain
state when a temporarily hidden peer view returns.

## Domain identity pattern

- Pair every player name with enough club and position context to distinguish
  the player.
- Show tier and Thai/foreign status wherever they affect a selection decision.
- Use the shared kit, position, tier, and nationality treatments; written or
  accessible identity remains available when visuals are decorative.
- Captain, vice-captain, bench order, counted/uncounted score, substitution,
  active chip, and Gameweek status require text or accessible labels in
  addition to color or shape.
- Historical displays use selection snapshots rather than current player
  classification when the domain requires it.

## Team reference contract

`/team` is the reference interactive-workspace implementation. Preserve these
proven behaviors unless a deliberate product decision replaces them:

- Represent the one Gameweek currently open for squad changes. Show its number,
  live deadline, and editability without historical previous/next controls.
- The squad's Total points display shows each starter and substitute's
  accumulated Fantasy points across all scored matches in the season. Retained
  unavailable players show their points alongside a warning indicator.
- The pitch's opponent display follows that Gameweek's fixture matchweek,
  including postponed, undated, and finished fixtures; exclude cancelled games.
  Show every opponent with its own home/away marker for multiple fixtures, and
  an explicit no-fixture state without substituting another Gameweek's match.
  Player details show the extra Gameweek-fixture section only when the selected
  club has a postponed fixture or a fixture dated on/after the first Bangkok
  date of a later round. This schedule-based boundary also detects a deferred
  fixture whose status has returned to scheduled. Without original kickoff
  history or a dated later round, a scheduled fixture cannot be inferred as
  deferred; an explicit postponed status still qualifies. Normal and blank
  Gameweeks hide the section. When shown, it contains that club's full Gameweek
  fixture list, dates, and recorded postponement status.
  Keep the section heading as "โปรแกรมใน GW นี้" without
  repeating the Gameweek number. Only this section shows fixture dates, in
  Bangkok time with a short month and year ("3 ม.ค. 2570" / "3 Jan 2027").
  On Desktop, present each Gameweek fixture as a row with its GW, opponent,
  home/away marker, and date together.
  The next-five list remains chronological and includes each fixture's Gameweek
  and home/away marker without a date. Do not infer postponement
  history for a rescheduled fixture whose current status is scheduled.
- After the final Gameweek closes, keep the latest squad available read-only,
  replace the countdown with an explicit completed-season label, and keep
  transfers, chips, swaps, removals, auto-fill, and saving unavailable.
  When the deadline passes during editing, display the latest confirmed
  selection and chip, clear unsaved navigation protection, and refresh the
  server state. A saved team needs no notice above the pitch; explain only
  that an unsaved opening team will score zero. A save rejected by the deadline
  raises a warning toast that says the latest changes were not saved.
- Keep lineup management and player discovery in one workspace. Desktop shows
  pitch and market side by side; Tablet and Mobile use state-preserving tabs
  that remain available below the compact Top bar after the manager scrolls
  past their original position. Each compact workspace remembers its own
  document scroll position so returning to a previously visited tab restores
  the manager's place. Reset the market position when its filters change.
- Place the label above the squad's player-name display selector below 24rem
  so both languages have the full width available.
- A new team presents 15 visible position-locked vacancies. An untouched empty
  draft does not trigger an unsaved-change warning; a partial squad stays local
  and cannot be saved.
- Selecting a vacancy on Desktop filters the player market to its position. On
  Mobile and Tablet it opens the same spotlight action column as an occupied
  token, with Choose player, Swap, and, when available, Restore. Choose player
  filters the market to the slot's position, switches to the market tab, and
  focuses the results. A locked vacancy cannot be selected.
- Render the first 50 matching players and append 50 more whenever the end of
  the list scrolls into view. Reset the limit when filters change. Keep the
  visible and matching counts for assistive technology only.
- The owned player's icon-only removal action uses the same outlined size and
  shape as the transfer-in action, with an accessible name naming the player.
- Keep selected players visible in the market, identify them as owned, and
  expose removal rather than another transfer-in action.
- Retain unavailable saved players on the pitch with a text status and a
  replacement warning, while excluding them from purchase candidates. Resolve
  current clubs before showing quotas; a real club move does not consume a
  Fantasy transfer. Historical kits use the viewed Gameweek's deadline pool.
- A compatible market player fills a selected matching vacancy first, then the
  first matching vacancy when the selected slot cannot accept that position.
- A vacancy has a Restore action beside Swap only when its slot held a player in
  the latest saved team. Name that saved player in the action. Unsaved players
  never become Restore targets until a successful Save; vacancies in an unsaved
  opening team have no Restore action. Filling a vacancy hides Restore until the
  slot becomes vacant again. Swapping a vacancy keeps its saved player tied to
  that slot, and Restore uses the slot's current lineup assignment. Captain or
  vice-captain status is reclaimed only when that role is still unassigned.
- Swap and remove are compact repeated actions with accessible names. Vacancy,
  player, source, valid target, invalid target, captaincy, tier, and bench state
  remain distinguishable without relying only on color.
- Keep the save action on the pitch near validation. Disable it while pending,
  after the deadline, when no change exists, or while the draft is invalid, and
  make the reason understandable. On the squad tab, the player-name display
  selector leads into the pitch, with contextual validation or deadline notices
  when needed. Captaincy is visible on the pitch and chip selection in the chip
  toolbar. Retain the squad count, saved/unsaved status, captaincy and active
  chip summary on the compact market tab. When a complete draft needs a captain
  or vice-captain, show the missing role and a selector of eligible starters on
  both compact tabs before enabling Save.
- Keep Reset team as an icon-only button with an accessible name and tooltip on
  the pitch beneath Auto-fill, or in its place when the squad has no vacancies.
  Hide it whenever it cannot be used: outside open editing, when the draft
  already matches the start-of-Gameweek squad, and while saving or auto-filling.
  It replaces only the local draft and has no Undo, so ask for confirmation when
  unsaved changes would be lost; otherwise reset immediately. Move focus to the
  pitch and announce the result because the button disappears.
- Auto-fill is secondary, fills vacancies only, preserves selected players,
  ignores visible market filters, leaves the result unsaved, and communicates
  pending and failure states.
- Present chips as supporting controls: visible on Desktop and accessibly
  disclosed in compact modes. Wildcard remains unavailable in Gameweek 1.
- Order market filters by the user's narrowing task. Keep exact two-tier
  limits visible with a written over-limit state and an accessible explanation.
  Show club and nationality violations in the market as well as on the squad
  so the manager can resolve them while choosing players. Distinguish a full
  Level 1 quota from a squad exceeding its quota.
- On Mobile and Tablet, keep the market quota and filter-action group sticky
  below the compact workspace tabs. Open filters in the shared dialog from the
  `กรองนักเตะ (X)` action, preserving the current filter selections. Count active
  query, club, position, nationality, and tier filters, excluding sort order.
  Provide Clear filters directly in the empty results state.
- In the filter dialog, show the exact typed query as the first search option,
  followed by up to ten distinct player names from the current filtered market
  results. Search matches Thai and English names and short names, and suggestions
  display full names in the current language. Choosing an option sets the search
  query and closes the dropdown, keeping the filter dialog open.
- In the Mobile filter dialog, expose position, nationality, and exact tier as
  single-select radio options with 40px touch targets. Keep ALL/GK/DEF/MID/FWD
  badges on one row, with localized full position names for assistive technology.
  Nationality and tier options show only the dropdowns' circular identity
  badges, while their All options use text. Localized accessible names and a
  selected border and background identify each choice and its state.
  Club and sort remain dropdowns; Tablet and Desktop retain their existing
  filter controls. Reset and closing the dialog preserve the existing behavior.
  The Mobile sheet ends with a warm-gray footer band that scrolls with the
  filters and places Clear filters and Done side by side at equal widths.
- Present market quotas as a navy scoreboard with a narrow orange edge, muted
  light labels, white counts, and an orange free-transfer count. Preserve the
  red points-deduction badge when free transfers are exceeded.
- On Mobile and Tablet, join the current goalkeeper, defender, midfielder, and
  forward quotas beneath the free-transfer and foreign-player row in the same scoreboard.
  Use fine light dividers and rounded outer corners rather than separate cells.
- Show unlimited transfers throughout each team's first playing Gameweek,
  including teams joining after Gameweek 1, with an infinity symbol plus an
  accessible written label.
- Player detail opens in the shared dialog so selection context is not lost.
  Identify season total points separately from the latest match's points and
  its Gameweek. On Mobile and Tablet, the dialog opened from a market row
  offers Remove for an owned player. Lineup and captaincy actions remain
  available from the pitch and in the Desktop market dialog.
- On Mobile and Tablet (below 1280px), tapping an occupied pitch or bench token first
  opens a modal spotlight around that token with a vertical column of 44px
  icon buttons: Remove, Swap, Captain, Vice-captain, and More information.
  Bench players omit captaincy; non-editable states expose information only.
  Swap retains its existing eligibility constraints. The column chooses the
  available side and stays within the visible viewport. The rest of the page
  is dimmed and inert, with scrolling locked and focus contained. Tapping the
  selected token or overlay, or pressing Escape, dismisses it. More information
  replaces the spotlight with the shared player dialog. Other commands close
  the spotlight before entering their existing flow; removal focuses the new
  vacancy. Tablet keeps its established token geometry while adopting this
  compact action behavior.
- On Desktop (1280px and above), editable occupied-token actions appear in a
  vertical column of 24px buttons to the right of the player. Hovering over the
  token or the column area reveals the actions, as does focusing the token or an action
  with the keyboard. Starter tokens add compact captain and vice-captain
  controls alongside the persistent role badge:
  an unassigned starter exposes both controls, the captain exposes only the
  vice-captain control, and the vice-captain exposes only the captain control.
  Bench tokens never expose captaincy controls. Once the deadline closes, the
  occupied token still opens player details without exposing disabled hover
  controls. Direct player-detail selection and removal remain available.
- While selecting a swap target, activating an eligible occupied or vacant
  slot completes the swap. Clicking or tapping anywhere else cancels the swap
  without changing the draft or activating another control on that click.
  On Desktop, Escape also cancels the swap and returns focus to the source.

The exact pitch geometry, player-token placement, tier meter, and market-row
layout are Team-specific patterns. Reuse their underlying identity and
interaction components, not their page composition, on unrelated routes.

## Points reference contract

`/points` is the reference summary-and-detail implementation. Preserve these
proven behaviors unless a deliberate product decision replaces them:

- Use URL-backed Gameweek selection and expose only Gameweeks whose deadlines
  have passed. Default to the most recent eligible Gameweek.
- Make the manager's Gameweek score the primary result. Average and highest
  points are supporting comparisons, not competing dashboard statistics.
- Show the counted lineup after automatic substitutions on a read-only pitch.
  Keep the bench visually connected without a counted or uncounted heading
  label. Do not mark automatic substitutions with arrows or text; the pitch and
  bench placement already reflect them. Player dialogs and accessible names
  still state whether a score counts.
- Open the highest-scoring team as a centered dialog on Tablet and Desktop,
  capped to the viewport height with vertical scrolling; Mobile uses the bottom
  sheet.
- Display an active chip once as a prominent, centered icon-and-name callout above the pitch.
- When the selected Gameweek has a transfer deduction, show a red outlined
  notice above the pitch with only the negative amount. Read the scored
  deduction when available, otherwise the selection's settled deduction; hide
  it for zero.
- Label the primary score `คะแนน` whether or not the selected Gameweek is complete.
  Explain why an empty historical squad cannot be filled retroactively.
- Show the captain's contribution with the applied ×2 or ×3 multiplier.
  The bonus row is the displayed contribution minus the unmultiplied score.
  Include counted status alongside automatic substitution details.
- Open the player's positive and negative category breakdown in the shared
  dialog rather than duplicating a large details table below the pitch.
- Display recorded player scores, including zero, on the pitch and bench and
  in player dialogs. Use a dash only when no score result exists. A recorded
  result with zero minutes explains that the player did not play, rather than
  claiming scoring details are unavailable; retain any recorded deductions.
- Empty squad state explains that no team was saved and points to the valid next
  action.
- On Desktop, place the selector and comparison rail beside the pitch. On
  Tablet and Mobile, move the selector to the page header area and keep the
  three related scores in one comparison row above the pitch.
- Show zero average and highest points when no eligible scored team exists; do
  not imply missing data is a live statistic.

The score rail and read-only pitch are Points-specific. Other summary pages may
reuse their hierarchy without copying their geometry.

The admin best-possible-team view reuses the scored player token, pitch, bench,
automatic-substitution, and breakdown semantics because it presents the same
kind of scored lineup. Keep its selected Gameweek in one compact selector and
show one full-width primary-orange total above the pitch; avoid repeating the
selected week, score comparisons, calculation caveats, or provenance in the
presentation layer. The captain and vice-captain badges identify the two
highest-scoring starters in that order when consistent with the optimal score.
The four uncounted bench players are the strongest legal remainder after the
starting eleven, with outfield substitutes ordered by points; their points do
not contribute to the headline total.

## Authentication and operational constraints

The following are product constraints, not yet reference visual patterns:

- `/start-fantasy` and the signed-out Fantasy pages use the same sign-in panel
  in the application shell. The panel shows Guest, Google, and Email OTP when
  the corresponding provider is available. Provider absence, pending actions,
  Turnstile, OTP send/verify, failure, and recovery must remain explicit.
- Guest profiles explain the fixed team name. Confirm Guest sign-out and
  offer upgrade first. Explain the existing-account conflict before upgrade
  and keep a way back to the Guest team when providers are unavailable.
- During a member rename, keep the field read-only until the response arrives.
  Register each dirty editor independently with the shared navigation blocker.
- After sign-in, a league invite opens a preview. Joining requires confirmation.
  Preserve the submitted code for correction after a failed preview.
- Put both fixture browsers, Standings, and News above the main navigation
  divider. Below it, show Start playing and Game Rules to visitors and Team,
  Points, Leagues, and Game Rules to Guest and member sessions. Put Profile,
  Settings, Help, upgrade, and sign-out in one manager menu with an upward
  Desktop popover and an inline expandable section in the compact drawer.
- Profile owns account/team identity only. Settings owns language persistence,
  while public Rules and Help remain reachable without an authenticated identity.
- Administrative actions show the affected fixture, player, or Gameweek,
  explain the consequence, request a reason where supported, and retain audit
  context.

Their compositions remain `Unreviewed` until recorded otherwise in
`UI_REVIEW.md`.

## Anti-patterns

- Treating every route as a dashboard of equal-weight cards.
- Nesting cards only to create visual separation.
- Copying the Team pitch/market composition into a non-workspace route.
- Copying the Points score rail where there is no single primary result.
- Hiding a required action or critical warning inside optional disclosure.
- Using decorative statistics before the user's primary task.
- Creating route-local colors, type scales, buttons, dialogs, or breakpoints.
- Shrinking Desktop until it technically fits instead of transforming the task.
- Replacing useful content with an unexplained blank loading state.
- Relying on color, icon, or hover alone for meaning.
- Treating the current appearance of an `Unreviewed` route as a requirement.

## Implementation ownership

- Foundations and current CSS tokens: `src/app/globals.css`.
- Shell and Fantasy identity: `src/components/fantasy`.
- Interaction primitives: `src/components/ui`.
- Route composition and route-local behavior: `src/app`.
- Fantasy truth and lifecycle: `DOMAIN.md` and `src/lib/fantasy`.

Prefer extracting a shared component after the semantic pattern is proven.
Moving selectors into a common stylesheet without a common API or state model
does not by itself create a reusable pattern.

## Pattern verification

For every new or changed pattern, capture enough evidence to identify:

- route and reachable state;
- Thai or English display mode;
- viewport, including 360px and the relevant shared cutoff boundaries;
- keyboard focus and accessible naming;
- default plus applicable sparse, dense, empty, loading, pending, error,
  disabled, success, and read-only behavior; and
- any state deliberately excluded because the product does not implement it.

Record route-level evidence and maturity in `UI_REVIEW.md`.

## Administrative operations

The admin workspace separates overview, participant browsing, Gameweek lifecycle,
best-possible-team review, match stats, classifications, and audit history. Filters are URL-backed; match
and player selectors load their dependent choices and current saved values.
Form edits use the shared navigation blocker. Confirmation identifies the
player, match or Gameweek and the effects of the operation; form values remain
available when cancelling or recovering from an error. Pending submissions
disable the form and completion/failure is announced locally.

Guard record links as well as section changes. Saving or unmounting one editor
must leave other dirty editors protected. Review the fixture and both scores
before publishing, including submissions made with Enter.

- **Task first:** Overview starts with pending Gameweek work (deadline
  countdown, readiness counts, out-of-order warnings) before metrics.
- **List + editor workbench:** record-editing pages (player data, match stats)
  pair a filtered table with a sticky editor that opens from a row link. The
  editor scrolls internally so its save action stays reachable; at 1100px and
  below it stacks above the list once a record is selected. Never use a
  dropdown for hundreds of records.
- **Diff confirmations:** `AdminForm` receives saved `initialValues` and
  optional `valueLabels`; its dialog lists only changed fields as before →
  after plus the reason.
- **Status tones:** `Status` maps lifecycle, fixture and team kinds to
  neutral/success/info/warning/danger/accent tones; the written label remains
  the meaning.
- **Stepped operations:** multi-stage operations such as reminders show
  numbered steps in the order they are performed, and environment context
  that changes consequences appears as a prominent banner.
- **Dynamic text:** counts and sentences with values use `AdminName` with
  explicit Thai and English; avoid short generic dictionary keys because
  the admin dictionary also performs substring replacement.
- **Filters versus results:** the filter row holds only what narrows the
  results. Result count and sort order sit in a results bar above the table so
  the filters fit one row at desktop width.
- **Gameweek operations:** a lifecycle action sits in its own status panel
  with the Gameweek status, a one-line next step, and any unavailable-state
  notice. Locking or finalizing always opens a confirmation dialog.
- **Secondary settings:** settings that do not affect scoring, such as a
  highlight link, follow the main workbench rather than preceding it.
- **File inputs:** a visually hidden native input is paired with a
  `secondary-button` label and a localized file-name status. The native
  "Choose File" control is never shown.

Participant counts link to matching directory filters. Tables retain their
headers and scroll within an explicitly labelled keyboard-focusable region on
small screens. Current player data is separate from saved team snapshots.

The Fantasy match editor places **Edit kickoff** beside the selected match's
date and status. Its dialog keeps the matchup in view, labels Thailand time,
and previews the previous and proposed kickoff and Gameweek deadline before
confirmation. Show a reminder-campaign warning when that deadline changes.

The Thai football calendar editor uses the same workbench with a wider
editor column. Month steps and search sit in the filter bar. The list groups
matches by localized date with kickoff, score and status. The editor orders
teams, date and status, result, then competition details, and its save bar
stays pinned while the panel scrolls. Its row and month links respect the
unsaved-changes guard.

**Check match score** is available beside the selected saved fixture. Its
dialog reports the score and matching reason for each feed in text, announces
the pending and error states, and offers a retry. The team aliases link opens
in a separate tab so the selected fixture and any form edits remain available.

For a team without a Thai League club link, choose a saved team in the
selected country and team type or enter a new team's name. New teams require
Thai and English short names. Both names are also required when editing a
saved team through **Edit team short names**. Those changes apply to every
linked match. The editor shows the selected team's ID for JSON imports.

The Thai football bulk import uses a separate workspace with one JSON input
for pasted text and uploaded files. The preview shows new matches, updates
with before-and-after values, duplicates, and issues to correct. Confirming
the preview saves the batch. Editing the input invalidates the preview and
failed requests preserve the text.

The shared standings editor leads with the editable table. When a table has a
fixture link, its header shows finished results and offers to fill its counts.
Rank groups sit below the table, and their colors preview in the rank column.
Keep drafts when switching between tables and save the whole season together.

The public standings title opens a dialog with dependent competition and season
selects. The apply action changes the URL and displays every table in that
competition season. While switching, dim the visible tables and show a spinner
inside each card. Each named table displays its heading, including when it is
the only table in the season. A multi-table view has separate ranks for each group.
Admins keep one catalog selector while changing the competition or season.
The featured season is the public default, and explicit links keep their
competition and season selection.

The match operations portal keeps Gameweek and fixture selections in the URL.
The full-time score form sits beside the selected fixture's status and uses two
goal fields. A finished fixture awaiting import has an explicit text status.
For a provisional Gameweek, the editor loads the latest whole-match import or
provides a template with roster IDs, any published score and blank minutes.
Operators preview each player's previous and proposed points and any change to
the public result before applying the match. Editing the input invalidates its
preview. A failed submission keeps the text available for correction.

### Two-tier allowance

Team and Player Market share a five-circle Level 1 indicator. Keep the
`Level 1: used/5 players` label screen-reader-only. The count continues above
five and a visible overflow warning identifies an invalid draft. The adjacent explanation states
that Level 1 is optional and Level 2 fills the squad. Exact Level 1/2 filters
replace cumulative lower-tier filters. Legacy tier styles remain available for
historical Gameweeks.
