import type { NextConfig } from "next";

// Stop a broken cloud release before it replaces the serving deployment.
if (process.env.VERCEL_ENV === "production") {
  const required = ["GROQ_API_KEY", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "BRIEFREADY_LIMIT_SECRET"];
  if (process.env.NEXT_PUBLIC_BRIEFREADY_SUPABASE !== "1")
    throw new Error("BriefReady on Vercel requires NEXT_PUBLIC_BRIEFREADY_SUPABASE=1 for cloud storage.");
  const missing = required.filter(key => !process.env[key]?.trim());
  if (missing.length) throw new Error("Missing BriefReady production variables: " + missing.join(", "));
}

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/": ["./fixtures/requests/round3.jsonl"],
  },
  outputFileTracingExcludes: {
    "/api/**": ["./fixtures/**"],
  },
};

export default nextConfig;
