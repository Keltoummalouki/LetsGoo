import type { NextConfig } from "next";
import { imageHosts } from "./src/lib/image-source";

const nextConfig: NextConfig = {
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
