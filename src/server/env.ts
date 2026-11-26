/** Public base URL used for QR codes and share links. */
export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3141").replace(/\/+$/, "");
}

/** Demo mode shows OTPs on screen and enables demo reset. On unless DEMO_MODE=off. */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE !== "off";
}

let warned = false;
export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE === "off") {
    throw new Error("SESSION_SECRET (32+ characters) is required in production");
  }
  if (!warned) {
    warned = true;
    console.warn("[garagepilot] SESSION_SECRET not set: using the insecure dev fallback secret.");
  }
  return "garagepilot-dev-only-secret-do-not-use-in-production";
}

export function uploadsDir(): string {
  return process.env.UPLOADS_DIR ?? `${process.cwd()}/.data/uploads`;
}
