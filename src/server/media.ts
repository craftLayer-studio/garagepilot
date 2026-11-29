import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isWorkers } from "./db/client";
import { uploadsDir } from "./env";
import { StoreError } from "./store";
import { newId } from "./store/ids";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Check magic bytes so a renamed file cannot pass as an image. */
function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

/** R2 key prefix for this app inside the shared uploads bucket. */
const R2_PREFIX = "garagepilot/";

/** The `UPLOADS` R2 bucket binding (Workers only). */
async function uploadsBucket() {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  return getCloudflareContext().env.UPLOADS;
}

/** Reject anything that could escape the org folder. Stored paths look like `<orgId>/<id>.<ext>`. */
function safeRel(rel: string): string {
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(rel)) throw new StoreError(400, "Bad path");
  return rel;
}

/**
 * Store an inspection photo. On Cloudflare Workers it goes to the private `UPLOADS` R2 bucket under
 * `garagepilot/`; elsewhere to local disk. Returns id, relative path and mime.
 * Files are never public: they are served only through the authorised /api/media/[id] route.
 */
export async function savePhoto(orgId: string, file: File): Promise<{ id: string; path: string; mime: string }> {
  if (file.size > MAX_PHOTO_BYTES) throw new StoreError(413, "Photo must be 5 MB or smaller");
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniff(buf);
  if (!mime) throw new StoreError(415, "Upload a JPEG, PNG or WebP photo");
  const id = newId();
  const rel = path.posix.join(orgId.replace(/[^a-zA-Z0-9-]/g, ""), `${id}.${TYPES[mime]}`);
  if (isWorkers()) {
    await (await uploadsBucket()).put(R2_PREFIX + rel, buf, { httpMetadata: { contentType: mime } });
    return { id, path: rel, mime };
  }
  const abs = path.join(uploadsDir(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { id, path: rel, mime };
}

/** Read a stored photo by its relative path. Throws when it is missing. */
export async function readPhoto(rel: string): Promise<Buffer> {
  if (isWorkers()) {
    const obj = await (await uploadsBucket()).get(R2_PREFIX + safeRel(rel));
    if (!obj) throw new StoreError(404, "Not found");
    return Buffer.from(await obj.arrayBuffer());
  }
  const root = path.resolve(uploadsDir());
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(root + path.sep)) throw new StoreError(400, "Bad path");
  return readFile(abs);
}
