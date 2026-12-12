import { liveScoreExpiresAt, type LiveScore } from "./model";

// Check again after the slowest fixture settles, then expire running scores
// independently of the next poll. Never mutate a map already handed to React.
export function watchScoreExpiry(
  scores: ReadonlyMap<string, LiveScore>,
  publish: (current: ReadonlyMap<string, LiveScore>) => void,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function refresh() {
    const now = Date.now();
    const current = new Map<string, LiveScore>();
    let nextExpiry = Infinity;
    for (const [id, score] of scores) {
      const expiry = liveScoreExpiresAt(score);
      if (expiry <= now) continue;
      current.set(id, score);
      nextExpiry = Math.min(nextExpiry, expiry);
    }
    scores = current;
    publish(current);
    if (Number.isFinite(nextExpiry))
      timer = setTimeout(refresh, Math.max(0, nextExpiry - Date.now()));
  }
  refresh();
  return () => clearTimeout(timer);
}
