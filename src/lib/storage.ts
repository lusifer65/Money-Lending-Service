import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { decryptBuffer, encryptBuffer, hmac, randomToken, safeEqual, sha256 } from "./crypto";
import { env } from "./env";
import { ApiError } from "./errors";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Video / audio loan attachments may be larger. */
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const KEY_RE = /^[A-Za-z0-9_-]{20,64}\.bin$/;

/** Detects the real file type from magic bytes — never trust the client's MIME type. */
function sniff(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

/** Video / audio formats phones record (MP4, MOV, 3GP, WebM, M4A, MP3, AAC, WAV, OGG, AMR). */
function sniffMedia(buf: Buffer): string | null {
  const ascii = (a: number, b: number) => buf.subarray(a, b).toString("latin1");
  if (buf.length >= 12 && ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (brand.startsWith("M4A") || brand.startsWith("M4B")) return "audio/mp4";
    if (brand === "qt  ") return "video/quicktime";
    if (brand.startsWith("3g")) return "video/3gpp";
    return "video/mp4";
  }
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "video/webm";
  if (buf.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "audio/wav";
  if (buf.length >= 4 && ascii(0, 4) === "OggS") return "audio/ogg";
  if (buf.length >= 6 && ascii(0, 6) === "#!AMR\n") return "audio/amr";
  if (buf.length >= 3 && ascii(0, 3) === "ID3") return "audio/mpeg";
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return "audio/aac"; // ADTS
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return "audio/mpeg"; // MPEG audio frame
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
export async function storeUpload(file: File, opts: { imagesOnly?: boolean; media?: boolean } = {}): Promise<StoredFile> {
  const cap = opts.media ? MAX_MEDIA_BYTES : MAX_UPLOAD_BYTES;
  if (file.size > cap) throw new ApiError(413, `File too large (max ${cap / 1024 / 1024} MB) / फ़ाइल बहुत बड़ी है`);
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > cap) throw new ApiError(413, `File too large (max ${cap / 1024 / 1024} MB)`);
  const doc = sniff(buf);
  const mimeType = doc ?? (opts.media ? sniffMedia(buf) : null);
  if (!mimeType || (opts.imagesOnly && mimeType === "application/pdf")) {
    throw new ApiError(415, opts.media
      ? "Only photo, PDF, video (MP4, MOV, WebM) or audio (MP3, M4A, WAV, OGG, AMR) files / केवल फोटो, PDF, वीडियो या ऑडियो"
      : "Only JPG, PNG, WEBP or PDF files are allowed / केवल JPG, PNG, PDF");
  }
  // Photos and PDFs keep the 5 MB limit even where media is allowed.
  if (doc && buf.length > MAX_UPLOAD_BYTES) throw new ApiError(413, "Photo / PDF too large (max 5 MB) / फ़ाइल बहुत बड़ी है");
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
