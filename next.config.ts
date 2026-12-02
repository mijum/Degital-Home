import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const useUpgradeInsecure =
  process.env.NODE_ENV === "production" &&
  process.env.CSP_UPGRADE_INSECURE === "true";

const baseCspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

const cspHeader = [
  ...baseCspDirectives,
  "frame-ancestors 'none'",
  ...(useUpgradeInsecure ? ["upgrade-insecure-requests"] : []),
].join("; ");

const previewIframeCspHeader = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://cdn.jsdelivr.net`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' blob: data: https://fonts.gstatic.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  `connect-src 'self' https://*.run.app https://*.google.com${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app",
  ...(useUpgradeInsecure ? ["upgrade-insecure-requests"] : []),
].join("; ");

const baseSecurityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const strictFrameHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: cspHeader },
];

const previewIframeHeaders = [
  { key: "Content-Security-Policy", value: previewIframeCspHeader },
];

const noStoreHeaders = [
  { key: "Cache-Control", value: "no-store, max-age=0" },
];

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: baseSecurityHeaders,
      },
      {
        source: "/(.*)",
        missing: [
          {
            type: "header",
            key: "sec-fetch-dest",
            value: "iframe",
          },
        ],
        headers: strictFrameHeaders,
      },
      {
        source: "/(.*)",
        has: [
          {
            type: "header",
            key: "sec-fetch-dest",
            value: "iframe",
          },
        ],
        headers: previewIframeHeaders,
      },
      {
        source: "/admin/:path*",
        headers: noStoreHeaders,
      },
      {
        source: "/api/admin/:path*",
        headers: noStoreHeaders,
      },
    ];
  },
};

export default nextConfig;
