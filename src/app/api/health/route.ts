import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true, service: "margin", database: "up" });
  } catch {
    return Response.json(
      { ok: false, service: "margin", database: "down" },
      { status: 503 },
    );
  }
}
