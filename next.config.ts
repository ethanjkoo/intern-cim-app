import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,

  // better-sqlite3 is a native addon. Keep it out of the bundler, and trace the
  // compiled binding explicitly — it is loaded through `bindings`, which resolves
  // the path at runtime, so Next's static file tracing does not see it and the
  // serverless build would ship without it.
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingIncludes: {
    '/**': ['./node_modules/better-sqlite3/build/Release/*.node'],
  },
};

export default nextConfig;
