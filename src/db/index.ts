import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Abrir uma conexão com o Neon custa ~10 consultas, então as ociosas ficam abertas por alguns minutos.
// O mesmo driver atende Postgres local e Neon (via connection string "pooled").
const globalForDb = globalThis as unknown as { pool?: Pool };

const pool =
  globalForDb.pool ??
  new Pool({ connectionString: process.env.DATABASE_URL, max: 10, idleTimeoutMillis: 4 * 60_000, keepAlive: true });
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle(pool, { schema });
