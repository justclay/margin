import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { schema } from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";

type Sql = ReturnType<typeof postgres>;

const globalForDb = globalThis as unknown as { marginSql?: Sql };

export function getDb() {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!globalForDb.marginSql) {
    globalForDb.marginSql = postgres(url, { max: 10 });
  }
  return drizzle(globalForDb.marginSql, { schema });
}

export async function closeDb() {
  if (globalForDb.marginSql) {
    await globalForDb.marginSql.end({ timeout: 5 });
    globalForDb.marginSql = undefined;
  }
}
