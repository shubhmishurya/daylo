import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { connection } from "./connection";
import * as schema from "./schema";

/** Services accept this type, so tests can pass a PGlite database. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let database: Db | undefined;

/** Connects on first use, so a build needs no database. */
export function db(): Db {
  if (!database) {
    const pool = new Pool({ ...connection(process.env.DATABASE_URL), max: 3, idleTimeoutMillis: 10_000 });
    // Without this, a dropped idle connection would stop the whole process.
    pool.on("error", (error) => console.error({ error: error.name }));
    database = drizzle(pool, { schema });
  }
  return database;
}
