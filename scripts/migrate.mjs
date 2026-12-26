import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((file) => file.endsWith(".sql"))
  .sort();
const onVercel = (process.env.VERCEL?.trim() ?? "") !== "";
if (url === "") {
  if (onVercel) {
    console.error("migrate: DATABASE_URL is required on Vercel");
    process.exit(1);
  }
  console.log("migrate: nothing to do");
  process.exit(0);
}
if (files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url,
});
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await client.query("select id from schema_migrations")).rows.map((row) => row.id));
  for (const file of files) {
    const id = file.replace(/\.sql$/, "");
    if (done.has(id) || done.has(file)) continue;
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (id) values ($1) on conflict (id) do nothing", [id]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
