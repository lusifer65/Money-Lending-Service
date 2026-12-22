import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@prisma/client";
import { ApiError } from "./errors";
import { getActor, requestMeta } from "./session";
import type { Role } from "./constants";
import type { Actor } from "./auth-types";

type Params = Record<string, string>;

interface Ctx {
  req: NextRequest;
  params: Params;
}
interface AuthedCtx extends Ctx {
  actor: Actor;
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** CSRF defence: state-changing requests must come from our own origin. */
function checkOrigin(req: NextRequest) {
  if (!MUTATING.has(req.method)) return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) throw new ApiError(403, "Missing origin");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "Bad origin");
  }
  if (originHost !== host) throw new ApiError(403, "Cross-site request blocked");
}

function toResponse(err: unknown, req?: NextRequest) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const issues = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    const first = issues[0];
    return NextResponse.json(
      { error: first ? `${first.path ? first.path + ": " : ""}${first.message}` : "Invalid input", details: issues },
      { status: 400 },
    );
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    const target = (err.meta?.target as string[] | string | undefined)?.toString() ?? "record";
    return NextResponse.json({ error: `Duplicate entry (${target}) / यह प्रविष्टि पहले से मौजूद है` }, { status: 409 });
  }
  return unexpected(err, req);
}

const DEV = process.env.NODE_ENV !== "production";
const DB_DOWN_CODES = new Set(["P1001", "P1002", "P1008", "P1017"]);

/** Shortest useful line of an error message (Prisma messages are long; keep the line that explains it). */
function gist(err: unknown): string {
  const name = err instanceof Error ? err.constructor.name : typeof err;
  const msg = err instanceof Error ? err.message : String(err);
  const lines = msg.split("\n").map((l) => l.trim()).filter(Boolean);
  const pick = (re: RegExp) => lines.find((l) => re.test(l));
  const key = pick(/unknown (argument|field)|argument .* is missing|does not exist/i)
    ?? pick(/invalid|missing|not found|violat|cannot|can't|timed out|denied/i) ?? lines[lines.length - 1] ?? "";
  return `${name}: ${key}`.slice(0, 400);
}

/**
 * Anything not handled above. Always logged with a short reference code. Known infrastructure problems
 * get a clear message; in development the real cause is shown; in production staff see the reference
 * code to match with logs/server.log, never internal details.
 */
function unexpected(err: unknown, req?: NextRequest) {
  const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
  console.error(`[api] error ref=${ref} ${req ? `${req.method} ${req.nextUrl.pathname}` : ""}`, err);
  let status = 500;
  let error = `Something went wrong on the server. Please try again. If it keeps happening, tell the admin code ${ref}. / सर्वर पर कुछ गलत हो गया। फिर से कोशिश करें। बार-बार हो तो एडमिन को कोड ${ref} बताएं।`;
  const code = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : undefined;
  if (err instanceof Prisma.PrismaClientInitializationError || (code && DB_DOWN_CODES.has(code))) {
    status = 503;
    error = `Database is not reachable. Check that PostgreSQL is running, then try again. (code ${ref}) / डेटाबेस से संपर्क नहीं हो रहा। PostgreSQL चालू है या नहीं जांचें, फिर कोशिश करें।`;
  } else if (code === "P2025") {
    status = 404;
    error = "This record no longer exists. Refresh the page. / यह रिकॉर्ड अब मौजूद नहीं है। पेज रीफ्रेश करें।";
  } else if (code === "P2034") {
    status = 409;
    error = "Someone else changed this at the same time. Please try again. / किसी और ने इसी समय बदलाव किया। फिर से कोशिश करें।";
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    error = `The server is running old code for this database. Restart the server and try again. (code ${ref}) / सर्वर पुराना कोड चला रहा है। सर्वर रीस्टार्ट करके फिर कोशिश करें।`;
  }
  if (DEV) error = `${error}\n[dev] ${gist(err)}`;
  return NextResponse.json({ error, ref }, { status });
}

function finish(result: unknown) {
  if (result instanceof Response) return result;
  const res = NextResponse.json(result ?? { ok: true });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Route handler that requires a session with one of `roles`. Authorization of the specific
 * record is still enforced inside the service layer (scoped queries). */
export function authed(roles: Role[], fn: (ctx: AuthedCtx) => Promise<unknown>) {
  return async (req: NextRequest, context: { params: Promise<Params> }) => {
    try {
      checkOrigin(req);
      const actor = await getActor();
      if (!actor) throw new ApiError(401, "Please sign in / कृपया लॉगिन करें");
      if (!roles.includes(actor.user.role)) throw new ApiError(403, "Not allowed / अनुमति नहीं है");
      return finish(await fn({ req, params: (await context?.params) ?? {}, actor }));
    } catch (e) {
      return toResponse(e, req);
    }
  };
}

/** Route handler without a session (login endpoints). */
export function open(fn: (ctx: Ctx & { meta: { ip: string | null; ua: string | null } }) => Promise<unknown>) {
  return async (req: NextRequest, context: { params: Promise<Params> }) => {
    try {
      checkOrigin(req);
      return finish(await fn({ req, params: (await context?.params) ?? {}, meta: await requestMeta() }));
    } catch (e) {
      return toResponse(e, req);
    }
  };
}

const MAX_JSON_BYTES = 64 * 1024;

export async function readJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const text = await req.text();
  if (text.length > MAX_JSON_BYTES) throw new ApiError(413, "Request too large");
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "Invalid JSON");
  }
  return schema.parse(data);
}

const MAX_FORM_BYTES = 12 * 1024 * 1024;

/**
 * Parses multipart form data; returns plain fields + files (`files` = last file per name,
 * `fileLists` = every file per name, for multi-file inputs). `maxBytes` caps the whole request.
 */
export async function readForm(req: NextRequest, { maxBytes = MAX_FORM_BYTES }: { maxBytes?: number } = {}) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new ApiError(413, `Upload too large (max ${Math.round(maxBytes / 1024 / 1024)} MB in total) / अपलोड बहुत बड़ा है`);
  const form = await req.formData();
  const fields: Record<string, string> = {};
  const files: Record<string, File> = {};
  const fileLists: Record<string, File[]> = {};
  for (const [k, v] of form.entries()) {
    if (typeof v === "string") fields[k] = v;
    else if (v.size > 0) { files[k] = v; (fileLists[k] ??= []).push(v); }
  }
  return { fields, files, fileLists };
}
