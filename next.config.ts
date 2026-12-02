import type { NextConfig } from "next";

/**
 * Security headers sent on every route (#56; SECURITY-AUDIT.md, finding 3).
 *
 * - X-Frame-Options and CSP frame-ancestors: no site may embed ours in a frame (clickjacking).
 *   The CSP holds only frame-ancestors for now; a full CSP (default-src and the rest) is
 *   future work, because it has to be tested against everything Next and the app load.
 * - nosniff: browsers must trust our Content-Type instead of guessing.
 * - Referrer-Policy: other sites see only our origin, never a full URL with a session ID.
 * - Permissions-Policy: turns off browser features the app never uses.
 */
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
