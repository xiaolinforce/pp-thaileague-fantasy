export type NewsMotionQueue = {
  /** Holds back lookahead while a clip in view loads. Returns a release. */
  claimVisible: () => () => void;
  /** Starts a lookahead clip when it is next in line. Returns a release. */
  requestPreload: (start: () => void) => () => void;
};

/**
 * Orders a listing's clips. Clips in view load at once. Clips below the
 * viewport wait for them, then load one at a time in the order requested.
 */
export function createNewsMotionQueue(): NewsMotionQueue {
  const visible = new Set<symbol>();
  const waiting = new Map<symbol, () => void>();
  let current: symbol | null = null;

  function startNext() {
    if (current || visible.size > 0) return;
    const next = waiting.entries().next();
    if (next.done) return;
    const [key, start] = next.value;
    waiting.delete(key);
    current = key;
    start();
  }

  // Pausing, hiding the tab or leaving the page withdraws many clips in one
  // pass. Choose after that pass, so a clip about to withdraw never starts.
  function scheduleNext() {
    queueMicrotask(startNext);
  }

  return {
    claimVisible() {
      const key = Symbol();
      visible.add(key);
      return () => {
        visible.delete(key);
        scheduleNext();
      };
    },
    requestPreload(start) {
      const key = Symbol();
      waiting.set(key, start);
      scheduleNext();
      return () => {
        waiting.delete(key);
        if (current === key) current = null;
        scheduleNext();
      };
    },
  };
}
