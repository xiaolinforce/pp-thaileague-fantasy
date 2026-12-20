/**
 * Stop a Blob request after `ms`. The SDK keeps retrying through
 * `AbortSignal.timeout` because it only treats an AbortError as final, and its
 * backoff ignores the signal. Reject at the deadline so callers can release
 * locks; the aborted signal prevents a late retry from reaching the store.
 */
export async function withBlobDeadline<Result>(
  ms: number,
  run: (signal: AbortSignal) => Promise<Result>,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Blob request timed out."));
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}
