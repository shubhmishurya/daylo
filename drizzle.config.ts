import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { connection } from "./src/server/connection";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/schema.ts",
  out: "./drizzle",
  // Only db:migrate connects. db:generate works without a database.
  ...(process.env.MIGRATION_DATABASE_URL && { dbCredentials: connection(process.env.MIGRATION_DATABASE_URL) }),
});
