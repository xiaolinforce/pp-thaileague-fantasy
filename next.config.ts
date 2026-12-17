import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import {
  ADMIN_MAGIC_LINK_REDEEM_PATH,
  ADMIN_PASSWORD_LOGIN_PATH,
} from "./src/lib/auth/admin-login-paths";
import {
  newsImagePrefix,
  newsMediaHost,
  newsMediaStoreId,
} from "./src/lib/media/news-image-path";
import {
  playerPortraitHost,
  playerPortraitPathname,
} from "./src/lib/media/player-portrait-path";

const isDevelopment = process.env.NODE_ENV === "development";
// Only uploads in the linked Blob store and the shared home portrait folders
// pass through the image optimizer.
const newsMediaStore = newsMediaStoreId();
// Next's inline hydration scripts need unsafe-inline without per-request nonces.
// Per-request nonces would require request-specific CSP plumbing across the app.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.googletagmanager.com${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  `media-src 'self' blob:${newsMediaStore ? ` https://${newsMediaHost(newsMediaStore)}` : ""}`,
  "font-src 'self'",
  `connect-src 'self' https://sportscore.com https://th.thscore.today https://webws.365scores.com https://www.flashscore.mobi https://www.fotmob.com https://www.soccervista.com https://challenges.cloudflare.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com${isDevelopment ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  logging: {
    incomingRequests: { ignore: [/^\/admin\/fantasy\/login\/?\?/] },
  },
  experimental: {
    // The root layout lives in (app), so unmatched URLs have no layout.
    globalNotFound: true,
    // Leave room for a 3 MiB news image plus the bilingual article form.
    serverActions: { bodySizeLimit: "4mb" },
  },
  distDir:
    isDevelopment && process.env.PP_FANTASY_E2E === "1"
      ? ".next-e2e"
      : undefined,
  // The store ID is already public in every uploaded image URL.
  env: { NEWS_MEDIA_STORE_ID: newsMediaStore ?? "" },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: playerPortraitHost,
        port: "",
        pathname: playerPortraitPathname,
        search: "",
      },
      ...(newsMediaStore
        ? [
            {
              protocol: "https" as const,
              hostname: newsMediaHost(newsMediaStore),
              port: "",
              pathname: `/${newsImagePrefix}**`,
              search: "",
            },
          ]
        : []),
    ],
  },
  async headers() {
    return [
      ...[
        "start-fantasy",
        "team",
        "points",
        "leagues",
        "profile",
        "settings",
        "upgrade",
        "auth",
        "admin",
        "email",
        "api",
      ].map((path) => ({
        source: `/${path}/:rest*`,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
      {
        source: ADMIN_PASSWORD_LOGIN_PATH,
        has: [{ type: "query", key: "p", value: ".*" }],
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: ADMIN_MAGIC_LINK_REDEEM_PATH,
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: "itsmepp",
  project: "pp-thaileague-fantasy",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
});
