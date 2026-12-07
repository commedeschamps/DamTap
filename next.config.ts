import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  agentRules: false,
  experimental: {
    agentUpgrade: "security",
  },
  rewrites() {
    const backend = (process.env.BACKEND_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
    return Promise.resolve([{ source: "/api/:path*", destination: `${backend}/api/:path*` }]);
  },
};

export default nextConfig;
