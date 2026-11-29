import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages are dynamic, so no R2/D1 incremental cache.
export default defineCloudflareConfig({});
