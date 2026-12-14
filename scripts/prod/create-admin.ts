// Create an admin login (or reset an admin's password) in the PRODUCTION database. Asks for details;
// the password is typed hidden and never printed or stored in plain text.
//   npm run prod:admin
import readline from "node:readline";
import bcrypt from "bcryptjs";
import { prisma } from "../../src/lib/db";
import { audit } from "../../src/lib/audit";
import { z } from "zod";
import { mobileSchema, passwordSchema } from "../../src/lib/validation";

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email");

function ask(q: string, hidden = false): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    const w = (rl as unknown as { _writeToOutput: (s: string) => void });
    w._writeToOutput = (s: string) => { if (s.includes(q)) process.stdout.write(q); else if (!/[\r\n]/.test(s)) process.stdout.write("*"); };
  }
  return new Promise((res) => rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write("\n"); res(hidden ? a : a.trim()); }));
}

async function askValid<T>(q: string, schema: { safeParse: (v: unknown) => { success: boolean; data?: T; error?: { issues: { message: string }[] } } }, hidden = false): Promise<T> {
  for (;;) {
    const r = schema.safeParse(await ask(q, hidden));
    if (r.success) return r.data as T;
    console.log("  ✗ " + (r.error?.issues[0]?.message ?? "Invalid"));
  }
}

async function main() {
  const [{ db }] = await prisma.$queryRawUnsafe<{ db: string }[]>("select current_database() as db");
  if (!db.endsWith("_prod")) throw new Error(`Refusing: connected to "${db}", not a _prod database`);
  console.log(`Production database: ${db}\n`);

  const email = await askValid<string>("Admin email: ", emailSchema);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "ADMIN") throw new Error("That email belongs to a non-admin user");

  let password = "";
  for (;;) {
    password = await askValid<string>(existing ? "New password: " : "Password: ", passwordSchema, true);
    if ((await ask("Type the password again: ", true)) === password) break;
    console.log("  ✗ Passwords do not match");
  }

  if (existing) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: existing.id }, data: { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, lockedUntil: null, status: "ACTIVE" } });
      await tx.session.deleteMany({ where: { userId: existing.id } });
      await audit(null, { action: "PASSWORD_SET", entityType: "User", entityId: existing.id, newValues: { via: "SERVER_CONSOLE" } }, tx);
    });
    console.log(`\n✓ Password reset for ${email}. All their sessions were signed out.`);
    return;
  }
  const name = (await ask("Your name: ")) || "Admin";
  const mobile = await askValid<string>("Mobile number (10 digits): ", mobileSchema);
  if (await prisma.user.findUnique({ where: { mobile } })) throw new Error("That mobile number is already used");
  await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { role: "ADMIN", name: name.slice(0, 100), mobile, email, passwordHash: await bcrypt.hash(password, 12) } });
    await audit(null, { action: "ADMIN_CREATE", entityType: "User", entityId: u.id, newValues: { name: u.name, email, via: "SERVER_CONSOLE" } }, tx);
  });
  console.log(`\n✓ Admin created. Log in on the Staff tab with ${email} and your password.`);
}

main()
  .catch((e) => { console.error("\n✗ " + (e instanceof Error ? e.message : e)); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
