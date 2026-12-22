import type { NextConfig } from "next";

// Per-request CSP3 nonces are generated and attached dynamically in `src/proxy.ts` via `buildCspHeader`.
// Static security headers here apply across all routes and static assets without emitting a duplicate CSP header.
const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const noStoreHeaders = [
  { key: "Cache-Control", value: "no-store, max-age=0" },
];

const apiIsolationHeaders = [
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Vary", value: "Origin" },
];

const nextConfig: NextConfig = {
  // The small server bundle for the VPS. Only `deploy/deploy.mjs` asks for it, because `next start` does
  // not support it.
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  // Local shop data (orders, customers, uploads) must never travel with a build.
  outputFileTracingExcludes: { "/*": ["./backend/data/**/*"] },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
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
        headers: securityHeaders,
      },
      {
        source: "/api/:path*",
        headers: apiIsolationHeaders,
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
