import type { Breadcrumb, Event, Log } from "@sentry/nextjs";

const REDACTED = "[Filtered]";
const privateKey =
  /^(?:params|parameters|arguments|query_string|cookies?|headers|authorization|password|secret|token|access_token|refresh_token|otp|email|ip_address|user_id|auth_user_id|invite_code|x-pp-admin-magic-link)$/i;

export function scrubSentryText(text: string): string {
  return (
    text
      // Drizzle embeds SQL and bound values directly into Error.message. SDK
      // databaseQueryData options alone do not remove this exception text.
      .replace(
        /Failed query:[\s\S]*/gi,
        "Database query failed (details filtered)",
      )
      .replace(/\bparams:\s*[\s\S]*/gi, `params: ${REDACTED}`)
      .replace(
        /\bKey \([^\n]+?\)=\([^\n]*\)/g,
        `Key (${REDACTED})=(${REDACTED})`,
      )
      .replace(/https?:\/\/[^\s<>"']+/gi, (value) => {
        try {
          const url = new URL(value);
          url.username = "";
          url.password = "";
          url.search = "";
          url.hash = "";
          return url.toString();
        } catch {
          return REDACTED;
        }
      })
      .replace(/(\/admin\/fantasy\/login\/?)\?[^\s<>"']*/gi, "$1")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, REDACTED)
  );
}

// Sentry payloads are plain data. Copy them so breadcrumbs and shared scope
// objects used by subsequent events are not mutated by the privacy boundary.
function scrubValue(
  value: unknown,
  seen = new WeakMap<object, unknown>(),
): unknown {
  if (typeof value === "string") return scrubSentryText(value);
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return REDACTED;
  const result: Record<string, unknown> | unknown[] = Array.isArray(value)
    ? []
    : {};
  seen.set(value, result);
  for (const [key, child] of Object.entries(value)) {
    const sanitized =
      typeof child === "string" &&
      /^(?:url|from|to|request_path|filename|abs_path)$/i.test(key)
        ? scrubSentryText(child).split(/[?#]/, 1)[0]
        : scrubValue(child, seen);
    Object.defineProperty(result, key, {
      value: privateKey.test(key) ? REDACTED : sanitized,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return result;
}

export function scrubSentryEvent<T extends Event>(event: T): T {
  const clean = scrubValue(event) as T;
  // Never attach a user profile, arbitrary console arguments, or request body.
  delete clean.user;
  if (clean.request) {
    delete clean.request.headers;
    delete clean.request.cookies;
    delete clean.request.data;
    delete clean.request.query_string;
  }
  return clean;
}

// SDK 11 ignores beforeSendTransaction in streaming mode. Keep nested spans
// inside the event until the same redaction policy has run on every runtime.
export const transactionPrivacy = {
  traceLifecycle: "static",
  beforeSendTransaction: scrubSentryEvent,
} as const;

export function scrubSentryBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const clean = scrubValue(breadcrumb) as Breadcrumb;
  if (clean.category === "console" && clean.data) {
    delete clean.data.arguments;
  }
  return clean;
}

export function scrubSentryLog(log: Log): Log {
  return scrubValue(log) as Log;
}

const facebookBridgeMessages = new Set([
  "Error invoking postMessage: Java object is gone",
  "Error invoking postMessage: Java exception was raised during method invocation",
  "Error invoking enableButtonsClickedMetaDataLogging: Java object is gone",
  "undefined is not an object (evaluating 'window.webkit.messageHandlers')",
  "undefined is not an object (evaluating 'window.webkit.messageHandlers[e].postMessage')",
]);

const facebookBridgeFrame =
  /^app:\/\/(?:\/|navigation_performance_logger_android(?:$|[/?#]))/;

function hasFacebookBridgeFramePerException(event: Event): boolean {
  const exceptions = event.exception?.values ?? [];
  return (
    exceptions.length > 0 &&
    exceptions.every((exception) => {
      const frames = exception.stacktrace?.frames ?? [];
      return frames.some((frame) =>
        facebookBridgeFrame.test(frame.filename ?? ""),
      );
    })
  );
}

function isVerifiedFacebookInnerFrameFailure(event: Event): boolean {
  const exceptions = event.exception?.values ?? [];
  return (
    exceptions.length > 0 &&
    exceptions.every((exception) => {
      const frames = exception.stacktrace?.frames ?? [];
      return (
        exception.type === "TypeError" &&
        exception.value ===
          "undefined is not an object (evaluating 'window._META.IABInnerFrame')" &&
        exception.mechanism?.type === "auto.browser.global_handlers.onerror" &&
        frames.length > 0 &&
        frames.every((frame) => frame.filename === "app:///")
      );
    })
  );
}

const obscuraRuntimeFrames = new Set([
  "<script>",
  "<obscura:bootstrap>",
  "ext:core/01_core.js",
]);

function isVerifiedObscuraRuntimeFailure(event: Event): boolean {
  const exceptions = event.exception?.values ?? [];
  return (
    exceptions.length > 0 &&
    exceptions.every((exception) => {
      const frames = exception.stacktrace?.frames ?? [];
      return (
        exception.type === "TypeError" &&
        exception.value ===
          "Cannot read properties of undefined (reading 'toLowerCase')" &&
        exception.mechanism?.type ===
          "auto.browser.global_handlers.onunhandledrejection" &&
        frames.some((frame) => frame.filename === "<obscura:bootstrap>") &&
        frames.some((frame) => frame.filename === "ext:core/01_core.js") &&
        frames.every((frame) => obscuraRuntimeFrames.has(frame.filename ?? ""))
      );
    })
  );
}

export function prepareBrowserSentryEvent<T extends Event>(
  event: T,
  userAgent: string,
): T | null {
  const exceptions = event.exception?.values ?? [];
  const isFacebookBrowser = /\b(?:FBAN|FBAV|FB_IAB)\//.test(userAgent);
  const isFacebookBridge =
    isFacebookBrowser &&
    exceptions.length > 0 &&
    exceptions.every((exception) =>
      facebookBridgeMessages.has(exception.value ?? ""),
    );
  const classified = isFacebookBridge
    ? {
        ...event,
        tags: { ...event.tags, error_origin: "facebook_browser_bridge" },
      }
    : event;
  const clean = scrubSentryEvent(classified);

  // Issue #Y contains only injected runtime frames, including both source
  // markers. Keep incomplete stacks, new variants, and any application frames.
  if (isVerifiedObscuraRuntimeFailure(clean)) return null;

  // Issue #19's replay confirms Facebook iOS. Require its exact native-script
  // signature; application callers, unknown frames and mixed chains stay visible.
  if (isFacebookBrowser && isVerifiedFacebookInnerFrameFailure(clean))
    return null;

  // Sentry can mark injected app:// frames as in-app and can retain the caller
  // below them. The exact message plus a verified bridge frame establishes the
  // error source; missing bridge frames and mixed exception chains stay visible.
  return isFacebookBridge && hasFacebookBridgeFramePerException(clean)
    ? null
    : clean;
}
