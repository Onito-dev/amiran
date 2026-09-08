import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";
import fs from "fs";

dotenv.config();

// Mirrors src/db/index.ts precedence. DATABASE_URL_FILE supports Docker/Coolify
// secret files (e.g. a mounted Coolify "Secret" stored at /run/secrets/...).
const connectionString =
  process.env.DATABASE_URL_FILE
    ? fs.readFileSync(process.env.DATABASE_URL_FILE, "utf8").trim()
    : process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL;

const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER || process.env.SQL_USER || '';
const password = process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD || '';

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["public"],
  dbCredentials: connectionString
    ? { url: connectionString }
    : {
        host: sqlHost || "localhost",
        user,
        password,
        database: sqlDbName || "postgres",
        ssl: false,
      },
  verbose: true,
});
