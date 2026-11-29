import type { NextConfig } from "next";

/** OpenNext sets this while `opennextjs-cloudflare build` runs `next build`. */
const isWorkersBuild = process.env.NEXT_PRIVATE_STANDALONE === "true";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PGlite ships WebAssembly and data files; load it from node_modules instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Local dev data (PGlite files, uploads) is runtime state, never part of a build.
  outputFileTracingExcludes: { "*": [".data/**"] },
  webpack(config, { webpack, isServer }) {
    // Workers use Hyperdrive + pg. Swap the PGlite loader for a stub so PGlite and its WASM
    // are never traced into the Worker bundle.
    if (isWorkersBuild && isServer) {
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^\.\/pglite$/, "./pglite-stub"));
    }
    return config;
  },
};

export default nextConfig;
