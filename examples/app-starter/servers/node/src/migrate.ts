import { readdir, readFile } from "node:fs/promises";
import type pg from "pg";

// Beside dist/, so it is found wherever the server is started from.
const MIGRATIONS = new URL("../migrations/", import.meta.url);

// Any number works, as long as every release of this app uses the same one.
const MIGRATION_LOCK = 7226321;

/**
 * Applies the files in migrations/ that this database has not had yet, in name order. It is one transaction: all of
 * them apply or none do, and a second release waits for the first to finish.
 */
export async function migrate(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL)",
    );
    const files = (await readdir(MIGRATIONS)).filter((name) => name.endsWith(".sql")).sort();
    for (const name of files) {
      const recorded = await client.query(
        "INSERT INTO schema_migrations (name, applied_at) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [name, new Date()],
      );
      if (recorded.rowCount) await client.query(await readFile(new URL(name, MIGRATIONS), "utf8"));
    }
    await client.query("COMMIT");
  } finally {
    client.release(true); // Closing the connection undoes a transaction that did not commit.
  }
}
