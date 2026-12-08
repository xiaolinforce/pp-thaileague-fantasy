import type { LiveScore } from "./model";

export type LiveFirstMatch = {
  id: string;
  /** Stored as in progress, before any live score arrives. */
  live: boolean;
  /** Stored as finished or postponed. */
  settled: boolean;
};

function rank(
  match: LiveFirstMatch,
  score: Pick<LiveScore, "phase"> | undefined,
) {
  if (score ? score.phase !== "finished" : match.live) return 0;
  return score?.phase === "finished" || match.settled ? 2 : 1;
}

/**
 * At most `limit` matches: those with a live score first, then kickoffs still
 * to come, then results, each keeping the given (kickoff) order.
 */
export function liveFirstMatches<T extends LiveFirstMatch>(
  matches: readonly T[],
  scores: ReadonlyMap<string, Pick<LiveScore, "phase">>,
  limit: number,
): T[] {
  return matches
    .map((match, index) => ({
      match,
      index,
      rank: rank(match, scores.get(match.id)),
    }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map(({ match }) => match);
}
