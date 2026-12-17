"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { matchesInPlay, nextInPlayChange } from "./in-play";
import type { LiveFixture } from "./model";

const MAX_TIMER_MS = 2_147_483_647;
const SEPARATOR = "\u0000";

/**
 * The ids of the given matches that are being played now, kept current as
 * kickoffs pass and in-play windows end. The server render and hydration see
 * none, so the fallback appears only once the browser knows its clock.
 */
export function useMatchesInPlay(
  fixtures: readonly LiveFixture[],
): ReadonlySet<string> {
  const subscribe = useCallback(
    (notify: () => void) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      function schedule() {
        const next = nextInPlayChange(fixtures, Date.now());
        if (next === undefined) return;
        timer = setTimeout(
          () => {
            notify();
            schedule();
          },
          Math.min(MAX_TIMER_MS, Math.max(0, next - Date.now())),
        );
      }
      // Background tabs may delay timers: recheck when the tab returns.
      function recheck() {
        clearTimeout(timer);
        notify();
        schedule();
      }
      schedule();
      document.addEventListener("visibilitychange", recheck);
      return () => {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", recheck);
      };
    },
    [fixtures],
  );
  const key = useSyncExternalStore(
    subscribe,
    () => matchesInPlay(fixtures, Date.now()).join(SEPARATOR),
    () => "",
  );
  return useMemo(() => new Set(key ? key.split(SEPARATOR) : []), [key]);
}
