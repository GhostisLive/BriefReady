import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingExcludes: {
    "/*": ["./fixtures/**/*"],
  },
};

export default nextConfig;
