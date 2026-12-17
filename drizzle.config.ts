import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/lib/env";

// drizzle-kit opens its own connection from this URL. MySQL 8 refuses caching_sha2
// auth over plain TCP unless the client may read the server's public key.
function migrateUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("allowPublicKeyRetrieval", "true");
    return parsed.toString();
  } catch {
    return url;
  }
}

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: migrateUrl(databaseUrl() || "mysql://margin:margin@127.0.0.1:3306/margin"),
  },
});
