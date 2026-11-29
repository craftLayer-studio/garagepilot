import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // QR codes are inline SVG data URIs and photos come from an auth-checked route; next/image adds nothing.
      "@next/next/no-img-element": "off",
      // Sign-in, sign-out and demo reset intentionally do a full page load to drop client state.
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".data/**", ".open-next/**", ".wrangler/**", "cloudflare-env.d.ts"]),
]);

export default eslintConfig;
