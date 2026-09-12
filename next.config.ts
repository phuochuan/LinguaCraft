import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,

  experimental: {
    proxyClientMaxBodySize: "55mb",
  },

  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
