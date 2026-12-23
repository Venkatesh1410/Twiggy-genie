import { closeDb, ensureReady } from "../src/lib/db";
import { catalogueCounts, seedCatalogue } from "../src/lib/seed";

async function main() {
  await ensureReady();
  const seeded = await seedCatalogue();
  const counts = await catalogueCounts();
  console.log(JSON.stringify({ ok: true, seeded, counts }));
  await closeDb();
}

main().catch(async (error) => {
  console.error(error);
  await closeDb();
  process.exit(1);
});
