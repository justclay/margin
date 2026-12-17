import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/lib/env";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl() || "postgresql://margin:margin@127.0.0.1:5432/margin",
  },
});
