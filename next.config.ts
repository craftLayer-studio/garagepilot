import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PGlite ships WebAssembly and data files; load it from node_modules instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
};

export default nextConfig;
