// The app's server: a JSON API for the web app, checked by Custd sign-in and stored in PostgreSQL.
//
//   node dist/server.js             serve the API
//   node dist/server.js --migrate   bring the database up to date, then exit
//   node dist/server.js --digest    count tasks and email the totals, then exit
import { createServer } from "node:http";
import { CustdClient } from "@haakco/custd-sdk";
import { createApp } from "./app.js";
import { runDailyDigest } from "./digest.js";
import { MemoryTaskStore } from "./memory-store.js";
import { migrate } from "./migrate.js";
import { connectPool, PostgresTaskStore } from "./postgres-store.js";
import type { TaskStore } from "./store.js";

// How long requests in hand may take to finish once the server is told to stop.
const DRAIN_MS = 10_000;

const { DATABASE_URL, DIGEST_RECIPIENT_EMAIL, HOST = "0.0.0.0", PORT = "8080" } = process.env;

/** Uses PostgreSQL when DATABASE_URL is set, and memory for a first look without a database. */
async function openStore(): Promise<TaskStore> {
  return DATABASE_URL ? new PostgresTaskStore(await connectPool(DATABASE_URL)) : new MemoryTaskStore();
}

async function runMigrate(): Promise<void> {
  if (!DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const pool = await connectPool(DATABASE_URL);
  try {
    await migrate(pool);
  } finally {
    await pool.end();
  }
}

async function runDigest(): Promise<void> {
  const store = await openStore();
  try {
    const email = DIGEST_RECIPIENT_EMAIL
      ? { client: CustdClient.fromEnvironment(), recipient: DIGEST_RECIPIENT_EMAIL }
      : undefined;
    console.log(JSON.stringify(await runDailyDigest(store, email)));
  } finally {
    await store.close();
  }
}

async function serve(): Promise<void> {
  const store = await openStore();
  const server = createServer(createApp(CustdClient.fromEnvironment(), store));
  server.listen(Number(PORT), HOST, () => console.log(`listening on ${HOST}:${PORT}, storage ${store.storageName}`));

  const stop = () => {
    setTimeout(() => {
      console.error("closing requests that did not finish");
      process.exit(0);
    }, DRAIN_MS);
    server.close(async () => {
      await store.close();
      process.exit(0);
    });
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

if (process.argv.includes("--migrate")) await runMigrate();
else if (process.argv.includes("--digest")) await runDigest();
else await serve();
