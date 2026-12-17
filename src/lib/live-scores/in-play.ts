import type { LiveFixture } from "./model";

/**
 * How long after kickoff a scheduled match still counts as being played when
 * no live score arrives: regulation, half-time, stoppage time and a margin.
 * Shorter than the live-score poll window, which also covers late reports.
 */
export const MATCH_IN_PLAY_WINDOW_MS = 2 * 60 * 60_000;

/**
 * Whether the calendars should mark a match as being played when they have
 * no live score for it: the stored status says it is in progress, or it is
 * still scheduled and its kickoff passed within the in-play window.
 */
export function isMatchInPlay(fixture: LiveFixture, now: number) {
  if (fixture.status === "live") return true;
  if (fixture.status !== "scheduled" || !fixture.kickoffAt) return false;
  const elapsed = now - Date.parse(fixture.kickoffAt);
  return elapsed >= 0 && elapsed < MATCH_IN_PLAY_WINDOW_MS;
}

/** The ids of the matches that are in play at `now`, in the given order. */
export function matchesInPlay(fixtures: readonly LiveFixture[], now: number) {
  return fixtures
    .filter((fixture) => isMatchInPlay(fixture, now))
    .map(({ id }) => id);
}

/**
 * The next time after `now` at which a scheduled match enters or leaves the
 * in-play window, or `undefined` when none will.
 */
export function nextInPlayChange(
  fixtures: readonly LiveFixture[],
  now: number,
) {
  let next = Infinity;
  for (const fixture of fixtures) {
    if (fixture.status !== "scheduled" || !fixture.kickoffAt) continue;
    const kickoff = Date.parse(fixture.kickoffAt);
    if (!Number.isFinite(kickoff)) continue;
    for (const boundary of [kickoff, kickoff + MATCH_IN_PLAY_WINDOW_MS]) {
      if (boundary > now) next = Math.min(next, boundary);
    }
  }
  return Number.isFinite(next) ? next : undefined;
}
