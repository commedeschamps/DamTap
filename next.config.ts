import type { NextConfig } from "next";
import { backendUrl } from "./shared/api/config";

const devPort = process.env.DAMTAP_LOCAL_DEV_PORT;
const localDev =
  process.env.NODE_ENV === "development" &&
  devPort !== undefined &&
  /^\d{1,5}$/.test(devPort);
const defaultDistDir =
  process.env.DAMTAP_DEMO === "true" ? ".next/demo" : ".next";

const nextConfig: NextConfig = {
  distDir: localDev ? `.next/local-${devPort}` : defaultDistDir,
  // Fill the 1200–1920 gap for the wide mobile hero at high pixel density.
  images: { deviceSizes: [640, 750, 828, 1080, 1200, 1440, 1920, 2048, 3840] },
  devIndicators: false,
  agentRules: false,
  experimental: {
    agentUpgrade: "security",
    // Next imports the generated route types without editing the shared tsconfig.
    ...(localDev && { strictRouteTypes: true }),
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
