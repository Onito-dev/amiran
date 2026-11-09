/**
 * Starts a local embedded PostgreSQL instance for development and prints
 * a ready-to-paste DATABASE_URL. Data lives in .pgdata/ (gitignored).
 *
 *   node scripts/dev-db.mjs          # start, print URL, keep running
 */
import EmbeddedPostgres from "embedded-postgres";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Override with PGPORT / PGDATA_DIR when 5432 or the default dir is taken
// (e.g. another local Postgres already running).
const PORT = Number(process.env.PGPORT) || 5432;
const dataDir = path.resolve(__dirname, "..", process.env.PGDATA_DIR || ".pgdata");

async function main() {
  if (!fs.existsSync(dataDir)) {
    console.log("[dev-db] initializing data directory...");
  }
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: true,
    // Force a UTF-8 cluster: on Persian Windows the OS default locale yields
    // WIN1256, which cannot store Persian text.
    initdbFlags: ["--no-locale", "--encoding=UTF8"],
  });

  await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase("amirant");
  } catch {
    // already exists
  }
  console.log("");
  console.log("=== LOCAL DEV DATABASE READY ===");
  console.log(`DATABASE_URL=postgres://postgres:postgres@localhost:${PORT}/amirant`);
  console.log("================================");
  console.log("[dev-db] running. Press Ctrl+C to stop.");

  const shutdown = async () => {
    try {
      await pg.stop();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[dev-db] failed:", err.message);
  process.exit(1);
});
