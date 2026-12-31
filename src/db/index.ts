import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { io } from "next/cache";
import { Pool, type PoolClient } from "pg";
import * as schema from "./schema";

type Connected = Parameters<Pool["connect"]>[0];

/**
 * Abrir uma conexão sorteia um número, e o Next não aceita isso enquanto pré-renderiza uma página.
 * `io()` deixa a consulta para a hora do pedido; dentro de "use cache" e fora de páginas, não faz nada.
 */
class RequestPool extends Pool {
  connect(): Promise<PoolClient>;
  connect(done: Connected): void;
  connect(done?: Connected): Promise<PoolClient> | void {
    if (!done) return io().then(() => super.connect());
    io().then(
      () => super.connect(done),
      (e: Error) => done(e, undefined, () => {}),
    );
  }
}

// Abrir uma conexão com o Neon custa ~10 consultas, então as ociosas ficam abertas por alguns minutos.
// O mesmo driver atende Postgres local e Neon (via connection string "pooled").
const globalForDb = globalThis as unknown as { requestPool?: Pool };

const pool =
  globalForDb.requestPool ??
  new RequestPool({ connectionString: process.env.DATABASE_URL, max: 10, idleTimeoutMillis: 4 * 60_000, keepAlive: true });
if (process.env.NODE_ENV !== "production") globalForDb.requestPool = pool;

export const db = drizzle(pool, { schema });
