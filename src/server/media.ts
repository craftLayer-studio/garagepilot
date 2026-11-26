import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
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

/** Store an inspection photo on local disk (dev storage adapter). Returns id, relative path and mime. */
export async function savePhoto(orgId: string, file: File): Promise<{ id: string; path: string; mime: string }> {
  if (file.size > MAX_PHOTO_BYTES) throw new StoreError(413, "Photo must be 5 MB or smaller");
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniff(buf);
  if (!mime) throw new StoreError(415, "Upload a JPEG, PNG or WebP photo");
  const id = newId();
  const rel = path.join(orgId.replace(/[^a-zA-Z0-9-]/g, ""), `${id}.${TYPES[mime]}`);
  const abs = path.join(uploadsDir(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { id, path: rel, mime };
}

export async function readPhoto(rel: string): Promise<Buffer> {
  const root = path.resolve(uploadsDir());
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(root + path.sep)) throw new StoreError(400, "Bad path");
  return readFile(abs);
}
