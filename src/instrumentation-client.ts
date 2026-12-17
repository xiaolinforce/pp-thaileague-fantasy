import * as Sentry from "@sentry/nextjs";
import {
  prepareBrowserSentryEvent,
  scrubSentryBreadcrumb,
  scrubSentryLog,
  transactionPrivacy,
} from "@/lib/observability/sentry";

const environment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";
const enabled = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled,
  environment,
  beforeSend: (event) => prepareBrowserSentryEvent(event, navigator.userAgent),
  beforeBreadcrumb: scrubSentryBreadcrumb,
  ...transactionPrivacy,
  beforeSendLog: scrubSentryLog,
  // Page loads carry the real-user Web Vitals, so sample them more often than
  // navigations and other spans to get usable p75 values at current traffic.
  tracesSampler: ({ attributes, inheritOrSampleWith }) => {
    if (environment !== "production") return inheritOrSampleWith(0.1);
    return attributes?.["sentry.op"] === "pageload"
      ? 0.25
      : inheritOrSampleWith(0.05);
  },
  replaysSessionSampleRate: 0,
  // A buffered error replay snapshots the whole DOM on every page load, which
  // blocked a mid-range phone for 150-250 ms on Points and Leagues. Buffer only
  // a tenth of Production sessions; errors are still reported from all of them.
  replaysOnErrorSampleRate: environment === "production" ? 0.1 : 1.0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: { request: false, response: false },
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
  },
});

// Error replay is about 40 KB of compressed JavaScript. Load it after the page
// is idle so it never competes with the first paint or hydration; errors raised
// before then are still reported, only without a replay.
function loadErrorReplay() {
  void import("@sentry/replay").then(({ replayIntegration }) => {
    Sentry.addIntegration(
      replayIntegration({
        maskAllText: true,
        maskAllInputs: true,
        blockAllMedia: true,
        networkCaptureBodies: false,
      }),
    );
  });
}

if (enabled) {
  const schedule = () =>
    typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback(loadErrorReplay, { timeout: 5000 })
      : window.setTimeout(loadErrorReplay, 2000);
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
