import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { schema } from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";

type Pool = mysql.Pool;

const globalForDb = globalThis as unknown as { marginPool?: Pool };

function decodeUrlPart(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function mysqlPoolOptions(url: string): mysql.PoolOptions {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("DATABASE_URL is not a valid mysql:// URL.");
  }
  if (parsed.protocol !== "mysql:") {
    throw new Error("DATABASE_URL must use the mysql:// scheme.");
  }
  const database = decodeUrlPart(parsed.pathname.replace(/^\//, ""));
  const user = decodeUrlPart(parsed.username);
  if (!parsed.hostname || !user || !database) {
    throw new Error("DATABASE_URL must include a user, host, and database name.");
  }
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user,
    password: decodeUrlPart(parsed.password),
    database,
    connectionLimit: 10,
    waitForConnections: true,
    enableKeepAlive: true,
    timezone: "Z",
    charset: "utf8mb4",
    decimalNumbers: true,
    // MySQL 8's default auth plugin needs the server's RSA key. xCloud's database
    // is on this machine and is not wrapped in TLS. Retrieving the key is safe there.
    allowPublicKeyRetrieval: true,
  };
}

export function getDb() {
  const url = databaseUrl();
  if (!url) {
    throw new Error(
      "Database is not configured. Set DATABASE_URL or DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, and DB_PASSWORD.",
    );
  }
  if (!globalForDb.marginPool) {
    globalForDb.marginPool = mysql.createPool(mysqlPoolOptions(url));
  }
  return drizzle(globalForDb.marginPool, { schema, mode: "default" });
}

export async function closeDb() {
  if (globalForDb.marginPool) {
    await globalForDb.marginPool.end();
    globalForDb.marginPool = undefined;
  }
}
