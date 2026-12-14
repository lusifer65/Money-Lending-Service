import "server-only";

function key(name: string): Buffer {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required secret ${name}. Run "npm run keys" and add it to .env`);
  const buf = Buffer.from(v, "base64");
  if (buf.length !== 32) throw new Error(`${name} must be 32 bytes, base64-encoded`);
  return buf;
}

let cached: ReturnType<typeof load> | null = null;

function load() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    isProd,
    encryptionKey: key("ENCRYPTION_KEY"),
    hmacKey: key("HMAC_KEY"),
    urlSigningKey: key("URL_SIGNING_KEY"),
    uploadDir: process.env.UPLOAD_DIR || "./storage/uploads",
    sessionTtlMin: Number(process.env.SESSION_TTL_MINUTES || 480),
    sessionIdleMin: Number(process.env.SESSION_IDLE_MINUTES || 30),
    overdueGraceDays: Number(process.env.OVERDUE_GRACE_DAYS || 2),
    support: {
      phone: process.env.SUPPORT_PHONE || "",
      email: process.env.SUPPORT_EMAIL || "",
      officer: process.env.GRIEVANCE_OFFICER || "Grievance Officer",
    },
  };
}

export function env() {
  if (!cached) cached = load();
  return cached;
}
