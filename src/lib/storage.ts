import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { decryptBuffer, encryptBuffer, hmac, randomToken, safeEqual, sha256 } from "./crypto";
import { env } from "./env";
import { ApiError } from "./errors";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const KEY_RE = /^[A-Za-z0-9_-]{20,64}\.bin$/;

/** Detects the real file type from magic bytes — never trust the client's MIME type. */
function sniff(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

function dir() {
  return path.resolve(env().uploadDir);
}

export interface StoredFile {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  originalName: string;
}

/** Validates, encrypts (AES-256-GCM) and stores an upload outside the public web root. */
export async function storeUpload(file: File, opts: { imagesOnly?: boolean } = {}): Promise<StoredFile> {
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "File too large (max 5 MB) / फ़ाइल बहुत बड़ी है");
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > MAX_UPLOAD_BYTES) throw new ApiError(413, "File too large (max 5 MB)");
  const mimeType = sniff(buf);
  if (!mimeType || (opts.imagesOnly && mimeType === "application/pdf")) {
    throw new ApiError(415, "Only JPG, PNG, WEBP or PDF files are allowed / केवल JPG, PNG, PDF");
  }
  const storageKey = `${randomToken(24)}.bin`;
  await mkdir(dir(), { recursive: true });
  await writeFile(path.join(dir(), storageKey), encryptBuffer(buf), { flag: "wx", mode: 0o600 });
  const originalName = (file.name || "upload").replace(/[^\w.\- ]/g, "_").slice(0, 100);
  return { storageKey, mimeType, sizeBytes: buf.length, sha256: sha256(buf), originalName };
}

export async function readUpload(storageKey: string): Promise<Buffer> {
  if (!KEY_RE.test(storageKey)) throw new ApiError(400, "Bad file key");
  return decryptBuffer(await readFile(path.join(dir(), storageKey)));
}

/** Short-lived URL bound to one document AND one user. The file route re-checks access too. */
export function signedFileUrl(docId: string, userId: string, ttlSec = 300) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = hmac(`${docId}.${userId}.${exp}`, env().urlSigningKey);
  return `/api/files/${docId}?exp=${exp}&sig=${sig}`;
}

export function verifyFileSignature(docId: string, userId: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  return safeEqual(hmac(`${docId}.${userId}.${exp}`, env().urlSigningKey), sig);
}
