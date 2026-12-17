import { closeDb } from "../src/lib/db";
import { ensureStarterRubric } from "../src/lib/db/bootstrap";
import { ensureSettings } from "../src/lib/settings";

async function main() {
  const starterId = await ensureStarterRubric();
  await ensureSettings();
  console.log(
    `Starter rubric is on the shelf (${starterId}). Desk settings are in place.`,
  );
  await closeDb();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
