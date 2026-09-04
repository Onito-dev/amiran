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
const dataDir = path.join(__dirname, "..", ".pgdata");
const PORT = 5432;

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
    await pg.createDatabase("amiran");
  } catch {
    // already exists
  }
  console.log("");
  console.log("=== LOCAL DEV DATABASE READY ===");
  console.log(`DATABASE_URL=postgres://postgres:postgres@localhost:5432/amiran`);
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
