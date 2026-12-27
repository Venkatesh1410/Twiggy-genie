import "server-only";

import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

type QueryResult<T> = { rows: T[]; rowCount: number };

export type SqlClient = {
  query: <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<QueryResult<T>>;
  exec: (text: string) => Promise<void>;
};

type DbHandle = {
  kind: "pg" | "pglite";
  query: SqlClient["query"];
  exec: SqlClient["exec"];
  transaction: <T>(fn: (tx: SqlClient) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

const globalStore = globalThis as typeof globalThis & {
  __twiggyDb?: DbHandle;
  __twiggyReady?: Promise<void>;
  __twiggyBootstrapping?: boolean;
};

function dataDir(): string {
  return process.env.PGLITE_DATA_DIR || path.join(process.cwd(), ".pglite");
}

function wrapPg(client: pg.Pool | pg.PoolClient): SqlClient {
  return {
    async query<T>(text: string, params?: unknown[]) {
      const result = await client.query(text, params);
      return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length };
    },
    async exec(text: string) {
      await client.query(text);
    },
  };
}

function wrapPglite(db: PGlite): SqlClient {
  return {
    async query<T>(text: string, params?: unknown[]) {
      const result = await db.query<T>(text, params);
      return { rows: result.rows as T[], rowCount: result.rows.length };
    },
    async exec(text: string) {
      await db.exec(text);
    },
  };
}

function isBuildPhase(): boolean {
  return (
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build"
  );
}

function requiresDatabaseUrl(): boolean {
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const onVercel = (process.env.VERCEL?.trim() ?? "") !== "";
  const production = process.env.NODE_ENV === "production";
  return published || onVercel || production;
}

async function openHandle(): Promise<DbHandle> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 4,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      allowExitOnIdle: true,
      keepAlive: true,
    });
    pool.on("error", (error) => {
      console.error("Postgres pool error:", error instanceof Error ? error.message : "unknown");
    });
    const sql = wrapPg(pool);
    return {
      kind: "pg",
      query: sql.query,
      exec: sql.exec,
      async transaction<T>(fn: (tx: SqlClient) => Promise<T>) {
        const client = await pool.connect();
        const tx = wrapPg(client);
        try {
          await client.query("BEGIN");
          const result = await fn(tx);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
      async close() {
        await pool.end();
      },
    };
  }

  if (requiresDatabaseUrl() && !isBuildPhase()) {
    throw new Error("DATABASE_URL is not set. Add the Neon connection string before serving traffic.");
  }

  // Production builds and servers must not share a PGlite folder with another process.
  const useMemory = process.env.NODE_ENV === "production";
  const dir = dataDir();
  if (!useMemory) mkdirSync(dir, { recursive: true });
  const pglite = new PGlite(useMemory ? undefined : dir);
  await pglite.waitReady;
  const sql = wrapPglite(pglite);
  return {
    kind: "pglite",
    query: sql.query,
    exec: sql.exec,
    async transaction<T>(fn: (tx: SqlClient) => Promise<T>) {
      return pglite.transaction(async (tx) => {
        const client: SqlClient = {
          async query<R>(text: string, params?: unknown[]) {
            const result = await tx.query<R>(text, params);
            return { rows: result.rows as R[], rowCount: result.rows.length };
          },
          async exec(text: string) {
            await tx.exec(text);
          },
        };
        return fn(client);
      });
    },
    async close() {
      await pglite.close();
    },
  };
}

async function getHandle(): Promise<DbHandle> {
  if (!globalStore.__twiggyDb) {
    globalStore.__twiggyDb = await openHandle();
  }
  return globalStore.__twiggyDb;
}

async function migrate(handle: DbHandle): Promise<void> {
  const files = ["001_init.sql", "002_genie.sql", "003_constraints.sql", "004_group_orders.sql"];
  await handle.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await handle.transaction(async (tx) => {
    await tx.query(`SELECT pg_advisory_xact_lock(7272741)`);
    const applied = await tx.query<{ id: string }>(`SELECT id FROM schema_migrations`);
    const done = new Set(applied.rows.map((row) => row.id));
    for (const file of files) {
      const id = file.replace(/\.sql$/, "");
      if (done.has(id) || done.has(file)) continue;
      const sql = readFileSync(path.join(process.cwd(), "migrations", file), "utf8");
      await tx.exec(sql);
      await tx.query(`INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [id]);
    }
  });
}

export async function pingDb(): Promise<boolean> {
  const result = await query<{ ok: number | string }>(`SELECT 1 AS ok`);
  return Number(result.rows[0]?.ok) === 1;
}

export async function ensureReady(): Promise<void> {
  if (!globalStore.__twiggyReady) {
    globalStore.__twiggyReady = (async () => {
      globalStore.__twiggyBootstrapping = true;
      try {
        const handle = await getHandle();
        await migrate(handle);
        const { seedCatalogue } = await import("./seed");
        await seedCatalogue();
      } finally {
        globalStore.__twiggyBootstrapping = false;
      }
    })().catch((error) => {
      globalStore.__twiggyReady = undefined;
      globalStore.__twiggyBootstrapping = false;
      throw error;
    });
  }
  await globalStore.__twiggyReady;
}

async function readyHandle(): Promise<DbHandle> {
  if (!globalStore.__twiggyBootstrapping) {
    await ensureReady();
  }
  return getHandle();
}

export async function query<T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  const handle = await readyHandle();
  return handle.query<T>(text, params);
}

export async function exec(text: string): Promise<void> {
  const handle = await readyHandle();
  await handle.exec(text);
}

export async function transaction<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T> {
  const handle = await readyHandle();
  return handle.transaction(fn);
}

export async function closeDb(): Promise<void> {
  const handle = globalStore.__twiggyDb;
  globalStore.__twiggyDb = undefined;
  globalStore.__twiggyReady = undefined;
  if (handle) {
    await handle.close();
  }
}

export function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

export function asNumberOrNull(value: unknown): number | null {
  if (value == null) return null;
  const n = asNumber(value);
  return Number.isFinite(n) ? n : null;
}

export function asBoolean(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}
