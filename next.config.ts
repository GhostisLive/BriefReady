import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./fixtures/requests/**/*.jsonl"],
  },
};

export default nextConfig;