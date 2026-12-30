import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/** Host names from which tablets and phones may use the dev server (DEV_ORIGINS, comma-separated). */
const devOrigins = (process.env.DEV_ORIGINS ?? "").split(",").map((host) => host.trim()).filter(Boolean);

/**
 * Limits what a page may load and where it may send data, in case foreign markup ever gets into one. Inline scripts and
 * styles must stay allowed: Next.js and Emotion write them into the static pages (/live), which cannot have a nonce.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data:", // the silent sound of src/lib/client/silentWav.ts
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Next.js otherwise blocks the dev server's scripts for any address but localhost; without effect in production
  ...(isDev && { allowedDevOrigins: devOrigins }),
  serverExternalPackages: [
    "@churchtools/churchtools-client",
    "axios",
    "axios-cookiejar-support",
    "tough-cookie",
    "pdf-lib",
  ],
  // the only images are small local ones: no need for the optimizer, a public route that reads files and URLs
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      {
        // Ignored by browsers over plain http, e.g. on localhost. Not sent by the offline hub, which has only http:
        // these rules are fixed at build time, but there every request has the header of src/lib/server/hub/peer.ts.
        source: "/:path*",
        missing: [{ type: "header", key: "x-hub-peer" }],
        headers: [{ key: "Strict-Transport-Security", value: "max-age=15552000" }],
      },
      {
        // not for the API: the church logo sets a stricter policy of its own
        source: "/((?!api/).*)",
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }],
      },
      {
        // the browser must always ask for the current service worker (src/lib/client/pwa.ts)
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
