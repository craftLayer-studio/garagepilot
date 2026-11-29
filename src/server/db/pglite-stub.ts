/* Workers build stand-in for ./pglite. PGlite is dev/test only; Workers use Hyperdrive. */
export async function openPglite(): Promise<never> {
  throw new Error("PGlite is not available on Cloudflare Workers");
}
