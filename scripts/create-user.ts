import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { hashPassword } from "../src/lib/auth/password";
import { closeDb, getDb } from "../src/lib/db";
import { sessions, users } from "../src/lib/db/schema";

const rawArgs = process.argv.slice(2);
const args = rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs;
const { values } = parseArgs({
  args,
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string" },
    password: { type: "string" },
  },
});

const email = values.email?.trim().toLowerCase() ?? "";
const name = values.name?.trim() ?? "";
const role = values.role?.trim() ?? "";
const password = process.env.MARGIN_USER_PASSWORD ?? values.password ?? "";

function fail(message: string): never {
  console.error(message);
  console.error(
    "Usage: MARGIN_USER_PASSWORD='…' pnpm db:create-user -- --email you@example.com --name 'Your Name' --role teacher",
  );
  process.exit(1);
}

if (!email || !email.includes("@") || email.length > 320)
  fail("Provide a real email with --email.");
if (!name || name.length > 120) fail("Provide a name with --name.");
if (role !== "teacher" && role !== "developer")
  fail("Role must be teacher or developer.");
if (password.length < 10)
  fail("The password needs at least 10 characters. Prefer MARGIN_USER_PASSWORD.");
if (values.password) {
  console.error(
    "That password may be saved in your shell history. Prefer MARGIN_USER_PASSWORD next time.",
  );
}

async function main() {
  const db = getDb();
  const passwordHash = await hashPassword(password);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing[0]) {
    await db
      .update(users)
      .set({ passwordHash, name, role, updatedAt: new Date() })
      .where(eq(users.id, existing[0].id));
    await db.delete(sessions).where(eq(sessions.userId, existing[0].id));
    console.log(
      `Updated the ${role} account for ${email}. Earlier sign-ins on this account were signed out.`,
    );
  } else {
    await db.insert(users).values({ email, passwordHash, name, role });
    console.log(`Created the ${role} account for ${email}.`);
  }

  await closeDb();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
