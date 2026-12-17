import type { NextConfig } from "next";
import { backendUrl } from "./shared/api/config";

const nextConfig: NextConfig = {
  distDir: process.env.DAMTAP_DEMO === "true" ? ".next/demo" : ".next",
  // Fill the 1200–1920 gap for the wide mobile hero at high pixel density.
  images: { deviceSizes: [640, 750, 828, 1080, 1200, 1440, 1920, 2048, 3840] },
  devIndicators: false,
  agentRules: false,
  experimental: {
    agentUpgrade: "security",
  },
  rewrites() {
    const backend = backendUrl();
    return Promise.resolve({
      fallback: [
        { source: "/api/:path*", destination: `${backend}/api/:path*` },
      ],
    });
  },
};

export default nextConfig;
