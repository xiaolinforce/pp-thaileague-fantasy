# Design guide

## Purpose and ownership

This document is the stable product-wide contract for PP Thai League Fantasy
interface work. It owns product character, visual foundations, information
hierarchy, responsive behavior, localization, accessibility, and shared
interaction rules.

Use the supporting documents for different levels of detail:

- `UI_PATTERNS.md` records reusable interface patterns and the route-specific
  contracts proven by the current reference implementations.
- `UI_REVIEW.md` records route maturity, reachable-state coverage, review
  evidence, and the remaining UI audit backlog.
- `DOMAIN.md` owns Fantasy rules and lifecycle behavior. Design work must
  represent those rules accurately rather than reinterpret them.

Do not promote the incidental layout or styling of an unreviewed route into a
product rule. Update this document only when a rule should apply across the
product or across a defined page archetype.

## Reference maturity

`/team` and `/points` are the current reference implementations. They have been
iteratively refined and establish the quality bar for hierarchy, density,
responsive transformation, Fantasy identity, and state communication.

They are evidence, not universal page templates:

- Team is an interactive Fantasy workspace.
- Points is a read-only Gameweek summary and detail surface.
- Other routes have different tasks and may require different compositions.
- A route marked `Unreviewed` in `UI_REVIEW.md` is not a source of design truth,
  even when it already uses shared classes or components.

Reference status does not exempt Team or Points from regression checks. New
states, languages, or viewport behavior must still be verified.

## Product character

PP Thai League Fantasy should feel like a credible Thai football product:
energetic, competitive, warm, and dependable during repeated squad and score
management.

The product is a game interface rather than a generic analytics dashboard.
Prioritize the manager's current task, consequential Gameweek state, and next
action over decorative statistics. Football visuals should improve scanning
and comprehension without competing with names, positions, points, deadlines,
or controls.

## Experience principles

1. **Lead with the task.** Make the immediate purpose and consequential state
   clear before supporting content.
2. **Create one reading path.** Use hierarchy, spacing, and grouping so the user
   can tell what to inspect, decide, and do next.
3. **Keep actions local.** Place the primary action next to the state it changes
   and avoid competing primary actions inside one local task.
4. **Expose consequences.** Deadlines, transfer deductions, lifecycle status,
   destructive actions, and irreversible effects require written explanation.
5. **Transform responsively.** Recompose, stack, tab, disclose, or scroll a
   surface when space changes; do not merely shrink the desktop layout.
6. **Design every reachable state.** Empty, loading, pending, disabled, error,
   success, and read-only states are part of the experience, not exceptions.
7. **Use domain identity consistently.** Kits, positions, tiers, nationality,
   captaincy, chips, and Gameweek status should mean the same thing everywhere.
8. **Prefer evidence over imitation.** Extract reusable principles from the
   reference routes instead of copying their route-specific composition.

## Visual foundations

### Color and surfaces

- Orange is the signature color for primary actions, selected states, points
  emphasis, focus, and the brand mark.
- Deep navy anchors the application shell and dark match-night surfaces.
- Warm gray is the page canvas; white surfaces separate active work areas.
- Green communicates positive or completed states. Red is reserved for errors,
  destructive actions, and negative states.
- Cards use generous rounded corners, fine neutral borders, and restrained
  shadows. A card must express a meaningful task or grouping; do not wrap every
  subsection in another card.
- Club identity appears through curated four-color kit patterns. It supplements
  written club identity and must never be the only identifier.

The primary semantic tokens live in `src/app/globals.css`:

| Token                                          | Current role                                       |
| ---------------------------------------------- | -------------------------------------------------- |
| `--orange` / `--orange-deep` / `--orange-soft` | Brand, focus, and selected states.                 |
| `--orange-action` / `--orange-action-hover`    | Primary surfaces with white text, including hover. |
| `--navy`                                       | Shell and dark sports surfaces.                    |
| `--ink`                                        | Primary text.                                      |
| `--muted`                                      | Supporting text.                                   |
| `--warm`                                       | Application canvas and secondary surfaces.         |
| `--paper`                                      | Cards, popovers, and inputs.                       |
| `--line`                                       | Borders and separators.                            |
| `--green` / `--green-dark`                     | Positive and confirmed states.                     |

Use semantic variables and shared variants instead of feature-specific
hard-coded colors. The current product has a light working canvas with a dark
shell; dark mode is not implemented.

### Typography and data

Mitr is loaded through `next/font` for Thai and Latin text. Preserve readable
Thai line height and never rely on uppercase styling to communicate meaning.
The root reading size is 16px with a 1.5 line height. Compact metadata may use
12–14px only when it remains legible and is not the sole carrier of a critical
message.

Names and labels must tolerate Thai and English expansion. Numeric comparisons
should use stable alignment and tabular numerals where practical. Truncation is
acceptable only when the full value remains available through context such as
a title, accessible name, or detail view.

The Fantasy team name is the only public account display identity. Use it for
the shell avatar, Profile, points context, and League standings; do not expose a
second manager, provider, or authentication name beside it. Email may appear
only as private account context where the signed-in user is already viewing
their own account controls.

## Application shell and navigation

Reuse `AppShell` and `PageHeader` for product routes.

- Visitors without a session see Start playing and Game Rules in the Fantasy
  group. Start playing opens the shared account choices on `/team`. Direct
  links to Team, Points, and Leagues still show those choices and keep the
  requested destination. Home, both fixture browsers, Standings, and News open
  directly.
- Desktop uses a fixed 238px navy sidebar and a flexible main canvas.
- Mobile and Tablet use a navy Top bar with a hamburger that opens the same full
  navigation in a left drawer.
- The main navigation shows Home, Thai League fixtures, Thai football fixtures,
  Standings, and News above the divider. Below it, a small orange Fantasy label
  introduces the Fantasy group. Guest and member sessions see Team, Points,
  Leagues, and Game Rules there. Profile, Settings, Help, Guest upgrade, and
  sign-out live in the manager menu at the bottom of the Desktop sidebar and
  inside the compact drawer. Compact modes must not remove information that
  Desktop users can reach.
- The active route is identified structurally and in text treatment, not by
  color alone.
- Points remains directly below Team. While Gameweek 1 is `open`, the Points
  link is disabled for Guest and member sessions and their direct `/points`
  requests return to Team. Visitors can still open the sign-in choices.
- While a navigation link's page loads, the clicked link takes the selected
  treatment with a pulsing orange edge marker, and a 3px orange bar grows
  across the top of the viewport after 150ms. Neither adds width to the link,
  so long labels do not wrap. The bar also covers navigation from the compact
  drawer and manager menu, which close on click. The outgoing page content
  becomes inert and busy at once and dims to 55% after 300ms; the navigation,
  compact Top bar and page scrolling stay available. Reduced motion keeps both
  indicators still and dims without a fade.
- Preserve visible keyboard focus in both white and navy contexts and provide a
  skip link to the main content.

## Page anatomy and archetypes

Every page should establish, in this order when applicable:

1. semantic page identity and immediate purpose;
2. consequential status, deadline, or scope selector;
3. the primary task or primary result;
4. supporting comparison, explanation, or secondary actions;
5. a clear recovery path for empty or failed states.

Choose a composition for the route's task rather than defaulting to a dashboard
grid:

| Archetype             | Current route                 | Composition priority                                                  |
| --------------------- | ----------------------------- | --------------------------------------------------------------------- |
| Authentication flow   | `/start-fantasy`, `/upgrade`  | One decision at a time, provider availability, recovery, reassurance. |
| Interactive workspace | `/team`                       | State and deadline, primary work area, local actions, validation.     |
| Summary and detail    | `/points`                     | Scope selector, primary result, comparisons, inspectable breakdown.   |
| Data browser          | `/fixtures`, `/thai-football` | Filters, chronological grouping, scan-friendly rows, empty results.   |
| Ranking/community     | `/leagues`                    | League context, rank, identity, sortable/comparable standings.        |
| Account identity      | `/profile`                    | Clear ownership, editable/read-only fields, save or upgrade feedback. |
| Settings              | `/settings`                   | One preference task, persistence scope, pending and result feedback.  |
| Long-form reading     | `/rules`, `/help`             | Contents, readable sections, and real support destinations.           |
| Public summary        | `/`                           | Lead status and one action, then one linked preview per source.       |
| Operational tool      | `/admin/fantasy`              | Safe task grouping, affected records, consequences, audit context.    |

Only Team and Points currently have reference status. The other archetypes are
working hypotheses until their routes receive rendered review and the status is
updated in `UI_REVIEW.md`.

### Public discovery and reading surfaces

Public guides extend the existing reading-page composition, Mitr typography,
semantic colors, and shared shell. Rules combines a short
ordered beginner introduction with the detailed rule reference. The entry page
at `/start-fantasy` uses the shared application shell and shows the Fantasy
sign-in panel in the content area. Preserve natural content scrolling for short
screens, enlarged text, keyboard display and taller authentication states.
In the player and admin sidebars, the navigation scrolls independently between
the brand and the footer. The footer keeps the account control available in
both the desktop sidebar and the compact drawer.

News lists pair a responsive article grid with inline search and team filters
on Desktop. On Mobile and Tablet, the search icon at the end of the heading
row opens the shared bottom-sheet dialog with a drag handle and close button.
Closing and reopening the sheet keeps the current search and team selection.
The sheet footer places Clear filters on the left and Search on the right.
Search dismisses the sheet so the updated results are visible. Search results
update after a short typing pause, and team selection supports multiple
teams and updates immediately. The outlined Clear filters action stays
visible and is disabled when the search and selection are empty. Team options
include circular club colors or the Thailand flag beside the name. A single
selection shows its name and marker. Multiple selections show only their
markers and a count of the ones that do not fit. The first batch is visible
on arrival, and more articles append while scrolling. Returning from an article
in the same tab restores the original results, loaded batches, and scroll
position. Keyboard focus returns to the article's card link when the article
was opened with the keyboard. Touch activation restores the scroll position
without focusing the card link.
News images use a muted skeleton while loading, then fade in over 200 ms.
Images already available when the component mounts display immediately. The
eager cover (the first feed card and the article image) sits above its skeleton
and paints as soon as it downloads, without waiting for hydration or a fade.
Reduced motion keeps the skeleton still and removes the fade. Card and article
images
display at 16:9 and fill the frame from the image center, so a taller source
loses equal amounts from its top and bottom and a wider source from its sides.
Card images use the orange floodlit stadium artwork when an image is missing or
fails to load. Cards share a height and reserve two lines for headlines, with an
ellipsis when a headline exceeds that space. Each card shows up to two short
team names as text badges and a count badge when more teams are tagged. Hover
highlights the card border in light orange and lifts the card slightly when
motion is enabled.
Home, the news feed, the article and its preview show the still cover while
optional silent motion loads. Video requests begin after the page and that
cover image have loaded and at least a quarter of the image has stayed in the
viewport for 250 ms, so covers scrolled past quickly stay still. On Home and
the news feed, a loaded cover within one screen below the viewport for 250 ms
buffers its clip without playing, so the next cards (about two on a phone)
move as soon as they arrive. These clips wait until every clip in view has
loaded, then load one at a time. Cards play the small video when an article has one, and the article plays the
original. Save-Data, a 2G-class connection, reduced motion, a paused listing or a hidden tab prevents that lookahead. Playback loops in
place once a decoded frame is ready and pauses when less than a quarter is
visible or the tab is hidden. The full news card opens its article.
One Play/Pause icon button controls all news cards in each listing. In the news
feed it sits at the right of the page heading on Desktop and immediately before
Search on smaller screens. On Home it sits beside View all in the latest-news
heading. Pausing freezes visible frames and keeps newly loaded cards still
until the reader chooses Play. On the article and its preview, a click, tap,
Enter or Space on the image controls that clip. Both controls have a visible
keyboard focus indicator and a spoken action name in both languages. Failed
video loads and reduced-motion preferences retain the still cover. When the
browser reports Save-Data or a 2G-class connection, every listing and article
starts paused on its still cover and loads no video until the reader chooses
Play.

News articles use a single reading column with a clear heading, publication
date, linked team tags, and named source links. A legacy article without an
image reads continuously.

The public home route at `/` is a summary surface, not a dashboard of equal cards.
A navy hero shows every visitor, signed in or not, the same invitation to build
a Fantasy team, a short description, and a single Start playing action; the
Start playing route sends a manager who already has a team to `/team`.
Below it, every fixture in the current Thai League calendar round (grouped by day,
each day heading with its Buddhist or Common Era year)
shares a row with the top six of the featured table on Desktop. The fixtures
subtitle reads เกมวีค X / Gameweek X for regular rounds and เกมตกค้าง /
Make-up matches for a group of rescheduled matches. The Thai
football match day follows at full width: today's Bangkok date while it has a
match, finished results included, otherwise the first later date that still
has a scheduled or live match. It shows five of the day's matches at most:
those with a live score or in play first, then kickoffs still to come, then
results, each in kickoff order and re-sorted as live scores arrive and
kickoffs pass, grouped by
competition, with the full
date and its Buddhist (Thai) or Common Era (English) year. Thai copy calls a
Gameweek เกมวีค. Day and competition headings are orange. Match rows reuse the
calendars' `fixture-row` layout, so Mobile shows the time or score on the left
beside two stacked team rows. Both match previews poll the calendars' live-score
sources while a match is in progress and show the same phase badge and score,
without a source credit; the credit stays on the full calendars. The standings preview matches the full table's
type sizes: 14px rows, 12px headings and 16px points. The three latest
articles follow as a compact thumbnail list on Mobile and a three-card row from
Tablet. Each preview links to its full page with a "View all" link at the end
of its heading row, shown as an arrow icon alone on Mobile, and explains its own empty or failed state without
hiding the other previews. The narrow standings preview switches to short club
names.

A player portrait sits immediately below the standings card. On Desktop it
fills the rest of the standings column so its lower edge aligns with the Thai
League fixtures card. It is 400px tall on smaller screens. Portraits fill the
frame with the crop anchored at the top.
The gallery shuffles once on entry and crossfades to the next portrait every
second while visible. Reduced motion keeps the current portrait still.
Images are progressively loaded from the shared public Blob collection, with
failed images skipped.

Rules, Help, Privacy, Terms, Profile and Settings open with the shared
`PageHero` (orange icon tile, title, one-sentence purpose) from
`src/components/fantasy/document-page.tsx`. Long documents use its
`DocumentToc`, which highlights the section in view with orange text, a soft
orange fill and a leading bar; compact legal contents become wrapping chips.
Compact Rules keeps a collapsible contents list. Anchor destinations clear
the fixed top bar. Analytics consent sits below modal surfaces and its
settings control follows the main canvas beside the desktop sidebar.
Rules shows the getting-started steps as numbered cards and the independence
note as a neutral callout; legal sections carry two-digit numbers, a dated
"Last updated" pill and a contact footer. Help groups the two contact channels
as icon cards and the guides as a linked list. Profile opens with a navy
identity summary (team name, Guest or Member pill, email) above the team-name
task, and the Guest upgrade card lists its benefits. Profile and Settings
(and the email unsubscribe page, which shares `.account-page`) center one
760px column in the canvas at every width; text inside stays left-aligned.

Use short translated labels in document contents and dense table headers. Keep
full section headings and preserve scoring conditions in visible notes beside
the table. Let legal contents switch to one column when space is limited.

The public `/fixtures` route uses the shared Gameweek selector, date groups,
club colors, and centered time or score. Start at the same calendar round as
Home and browse locally with previous/next controls. A make-up round replaces
the number under GAMEWEEK with ตกค้าง / Make-up. On Mobile, stack
team names beside the time or score.
Unknown times and postponed matches need explicit written labels. Finished
matches open their details for visitors, Guests, and members. Match details
on `/fixtures` and `/thai-football` show a primary Highlights link with a play
icon only when a highlights URL is set; external links keep the link role and
reuse `buttonVariants` for their appearance.

The public `/thai-football` route uses the same date groups and fixture rows.
It opens at the current Bangkok month and shows the competition on every
match. The month heading opens a dialog with month and year fields, using
Buddhist years in Thai and Gregorian years in English.

Finish the reading surfaces with visible, wrapping game-information links,
including rules, public fixtures, support, and legal pages. Preserve practical
touch targets and underlined link text; discovery must not depend on opening the
account menu. Select complete Thai or English copy from the shared language
preference, including fixture status and supporting notes.

## Components and interaction

- Use primitives under `src/components/ui` for buttons, dialogs, sheets,
  popovers, selects, toggles, tooltips, toasts, skeletons, and alerts.
- Use components under `src/components/fantasy` for shell, data states, kits,
  player and club identity, position, tier, nationality, and Gameweek controls.
- Do not create a parallel component or token system for an individual route.
- Use the shared `product-dialog` treatment for product modals and dismissible
  confirmations. Dialogs need a title, an understandable close path, keyboard
  behavior, and a layout that survives narrow viewports.
- Disable a control while its mutation is pending and communicate progress in
  text. Preserve useful content during transient refreshes where possible.
- Confirm transfers and consequential administrative changes before applying
  them. Explain deductions or irreversible effects inside the confirmation.
- Search, filter, sort, view mode, and Gameweek controls require visible labels
  or accessible names and a clear selected state.
- Tables use written headers, align numeric columns, and may scroll
  horizontally when the data is genuinely tabular. Do not crush values into an
  unreadable pseudo-table.
- Progressive disclosure is appropriate for supporting controls or detail, not
  for hiding a required next action or a consequential warning.

See `UI_PATTERNS.md` before introducing or changing a reusable composition.

## State communication

Derive reachable states from real data readers, actions, validation,
authentication gates, and the lifecycle in `DOMAIN.md`. Do not invent
production behavior merely to fill a design matrix.

Design the applicable default, sparse, dense, empty, loading, pending, success,
validation-error, server-error, disabled, and read-only states. Fantasy
surfaces must also distinguish implemented `planned`, `open`, `provisional`,
and `final` Gameweek behavior, incomplete and valid squads, captaincy, bench
order, active chips, transfer deductions, no results, and corrected scoring.

- State needs a written label or explanation; color and iconography are
  supporting signals.
- Empty states explain what is absent and, when possible, the next valid action.
- Validation appears close to the affected task and preserves the user's work.
- Server errors explain recovery without exposing secrets or implementation
  details.
- Disabled controls remain understandable; use adjacent copy, a title, or an
  accessible description when the reason is not already obvious.
- Prototype or simulated values must never be presented as live production
  facts.

## Localization

Thai is the default source language. Document and game routes use the same
request language from the member preference or the non-sensitive device cookie.
The cookie supplies Guest language during SSR, migrating any older
localStorage-only preference once after mounting. The browser language never
overrides the Thai first-use default.

Use explicit bilingual content or typed common message keys for migrated screens.
Document pages and Points do not recursively translate streamed page content.
Unmigrated game screens retain the compatibility `Localized` boundary: it keeps
source text during SSR and initial hydration, then translates resolved children.
Independently streamed compatibility content needs its own boundary. Do not
silence text mismatches with `suppressHydrationWarning`.

Settings owns the member language preference. The development-only draggable
tester also updates the device cookie and refreshes server text; it must not
render in production. Load admin
messages only inside the protected admin namespace and keep new messages out of
the legacy dictionary when an explicit namespace is available.

Add Thai source copy and its English dictionary entry in the same change. Test
business-critical warnings and actions in both languages; do not rely on
partial automatic replacement. Layouts must tolerate long Thai and English
names, labels, numbers, and narrow containers.

## Responsive behavior

Use one shared three-mode system with two viewport cutoffs:

| Mode    | Width                    | Product behavior                                                    |
| ------- | ------------------------ | ------------------------------------------------------------------- |
| Mobile  | below 48rem / 768px      | Top bar and drawer, single-column tasks, compact disclosure.        |
| Tablet  | 48rem–79.999rem          | Top bar and drawer, stacked dense regions, selective support grids. |
| Desktop | 80rem / 1280px and above | Full sidebar, wide comparison and workspace compositions.           |

- Use fluid sizing, `clamp()`, flexible Grid/Flex tracks, and container-aware
  composition instead of route-specific viewport breakpoints.
- Mobile controls may become full-width; dense parallel workspaces may become
  tabs; supporting controls may use an accessible accordion.
- Use horizontal overflow only for genuinely tabular or filter-strip content.
- Keep practical touch targets near 44px and avoid document-level horizontal
  overflow.
- Verify 360px and both sides of the shared cutoffs: 767/768px and
  1279/1280px.

## Accessibility and motion

- Use semantic headings, landmarks, lists, forms, and tables.
- Every input has a visible label; placeholders are supplemental.
- Icon-only controls require an accessible name and visible focus.
- Never encode role, status, result, nationality, or risk solely through color.
- Dialogs, sheets, selects, toggles, filters, and navigation work with a
  keyboard and preserve a sensible focus path.
- Keep reading and control order logical at every responsive composition.
- Support zoom and text growth without clipping critical content or actions.
- Respect `prefers-reduced-motion`; motion must not be necessary to understand a
  state change.
- Status updates use appropriate live regions or focus management without
  producing duplicate or noisy announcements.

## Verification contract

Before handing off a visual change:

1. inspect the rendered route before editing;
2. identify the route, state, language, and viewport represented by the review;
3. verify Desktop and Mobile together, plus Tablet when composition changes;
4. cover applicable empty, loading, pending, error, disabled, success, and
   read-only states;
5. verify Thai and English, long content, keyboard focus, and accessible names;
6. confirm the route uses the shared shell, tokens, primitives, and domain
   identity rather than a parallel system;
7. record the result and remaining exclusions in `UI_REVIEW.md`; and
8. remove any development-only simulation scaffolding before handoff.

Passing automated checks does not replace rendered review. A route becomes a
reference only after its core states and responsive compositions have evidence,
not merely because its implementation is complete.

## Administrator workspace

Authorized admin routes replace the primary player destinations with Overview,
Participants & teams, Gameweek, Lineup reminder email, Best possible team,
Matches & stats, Import results and points, Thai League table, Player data, and
Audit history.
The shared sidebar and compact drawer identify Administrator mode. An admin
using a personal account can return to `/team` from the navigation without
signing out. An admin using the password entrance sees an Exit admin mode
action that ends the dedicated session and returns to the password form.
The admin destination list scrolls vertically within both navigation surfaces.
The account menu, return-to-player link, and other footer actions stay at the
bottom while the list scrolls.
Operational pages use a visible title, task-specific filters, and focused work
areas. Internal bot counts and labels appear only within authorized admin pages.

## Document shell contract (2026-09-06)

Reading pages share the game layout, request language and manager identity. Their
shell exposes the same Profile, Settings, upgrade and sign-out controls as the
rest of the application when a manager identity exists. Visitors without a
session keep the sidebar and compact menu on Help, Privacy and Terms (and on
the routes listed in the navigation); other reading pages use the public shell
without them. Shared shell
messages use explicit common keys instead of traversing the page, while document
content selects its Thai or English copy
from the common request language. Game and admin compatibility translations remain
separate namespaces until individually migrated.

League dialogs retain input and preview context on transport errors, clear pending
state in `finally`, and focus the existing error message so the user can retry or
close. This applies to create, invite preview, join, rename, invite rotation and
confirmed member/league operations.

### Two-tier quota presentation

Current Team and market views show only Levels 1–2. Show the Level 1 allowance
as a `count/limit` value in the third column of the navy quota panel, after
free transfers and the foreign-player quota, with a question-mark button beside
its label for the allowance explanation. Keep the same three equal columns at
every breakpoint. When the draft exceeds the limit outside tier-change relief,
tint the value light red and announce the overflow to screen readers. For
tier-change relief, keep the value neutral; show only “คุณเพิ่มนักเตะระดับ 1 เข้าทีมอีกไม่ได้”
in the standard squad validation alert while the draft exceeds five Level 1
players. The warning is informational and does not block a valid relief save.
Place a question-mark button at the right edge of this alert. It opens the
existing click-triggered popover with the tier-change explanation and the
choice to reduce the Level 1 count or retain the existing players, in Thai
and English.
Level 2 can occupy all remaining places, including
all 15 when no Level 1 players are selected. Market filters select exact Level
1 or Level 2. Historical Points and admin Gameweek views retain the original
tier labels when displaying a four-tier Gameweek.
