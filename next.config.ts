import type { NextConfig } from "next";
import { backendUrl } from "./shared/api/config";

const nextConfig: NextConfig = {
  devIndicators: false,
  agentRules: false,
  experimental: {
    agentUpgrade: "security",
  },
  rewrites() {
    const backend = backendUrl();
    return Promise.resolve([{ source: "/api/:path*", destination: `${backend}/api/:path*` }]);
  },
};

export default nextConfig;
