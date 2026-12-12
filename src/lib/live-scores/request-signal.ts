// Older browsers can cancel fetches but lack one or both signal helpers.
export function withRequestTimeout(
  parent: AbortSignal,
  ms: number,
): AbortSignal {
  if (parent.aborted) return parent;
  if (
    typeof AbortSignal.any === "function" &&
    typeof AbortSignal.timeout === "function"
  ) {
    return AbortSignal.any([parent, AbortSignal.timeout(ms)]);
  }

  const child = new AbortController();
  const cancel = () => {
    clearTimeout(timer);
    child.abort(parent.reason);
  };
  const timer = setTimeout(() => {
    parent.removeEventListener("abort", cancel);
    child.abort(new DOMException("Request timed out", "TimeoutError"));
  }, ms);
  parent.addEventListener("abort", cancel, { once: true });
  return child.signal;
}
