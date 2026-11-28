import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  // Keep the operator-provided input separate from the value compiled into the app.
  const reportsPreview = phase === PHASE_DEVELOPMENT_SERVER &&
    process.env.NEXT_PUBLIC_REPORTS_ENABLED === "true";
  const reportsRelease = (phase === PHASE_PRODUCTION_BUILD || phase === PHASE_PRODUCTION_SERVER) &&
    process.env.GRIDLINE_REPORTS_RELEASE === "true";

  if (phase === PHASE_DEVELOPMENT_SERVER) {
    console.info("[release-gates] Reports preview", {
      requested: process.env.NEXT_PUBLIC_REPORTS_ENABLED === "true",
      resolved: reportsPreview,
    });
  }

  return {
    ...nextConfig,
    env: {
      NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED: reportsPreview ? "true" : "false",
      NEXT_PUBLIC_REPORTS_RELEASE_ENABLED: reportsRelease ? "true" : "false",
    },
  };
}
