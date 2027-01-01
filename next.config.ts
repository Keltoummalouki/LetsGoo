import type { NextConfig } from "next";
import { imageHosts } from "./src/lib/image-source";

// Other sites cannot show these pages in a frame, so they cannot trick anyone
// into clicking a button here, the dashboard's included.
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // The browser tests build against a local database, away from the real build.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  images: {
    remotePatterns: imageHosts().map(({ hostname, pathname }) => ({
      protocol: "https",
      hostname,
      port: "",
      pathname: `${pathname}**`,
    })),
    // Place photos rarely change, and an upload always gets a new URL.
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
