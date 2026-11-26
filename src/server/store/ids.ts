import { randomBytes, randomUUID } from "node:crypto";

export const newId = () => randomUUID();
/** 128-bit URL-safe random token for public links and QR codes. */
export const newToken = () => randomBytes(16).toString("base64url");
