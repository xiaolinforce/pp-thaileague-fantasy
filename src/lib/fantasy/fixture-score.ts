export const MAX_MATCH_SCORE = 120;

export function parseFixtureScore(value: unknown) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const score = Number(value);
  return score <= MAX_MATCH_SCORE ? score : null;
}

export function canPublishFixtureScore(state: {
  status: string;
  kickedOff: boolean;
  hasPlayerStats: boolean;
  hasShootout: boolean;
  awaitingMatchImport: boolean;
  weekStatus: string;
  scoreComplete: boolean;
}) {
  return (
    state.kickedOff &&
    !state.hasPlayerStats &&
    !state.hasShootout &&
    !state.scoreComplete &&
    state.weekStatus !== "final" &&
    (state.status === "scheduled" ||
      state.status === "live" ||
      (state.status === "finished" && state.awaitingMatchImport))
  );
}
