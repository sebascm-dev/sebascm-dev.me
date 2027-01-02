import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy env.example to .env.local and fill it in."
  );
}

// Next recarga los módulos en caliente durante el desarrollo. Sin esta caché
// cada recarga abriría un Pool nuevo y agotaría las conexiones de Postgres.
const globalForDb = globalThis as typeof globalThis & {
  __dbPool?: Pool;
};

// En Supabase Cloud + Vercel Fluid Compute usamos el Transaction Pooler (puerto 6543)
// con conexiones vivas 30 s para reutilizar sockets calientes entre navegaciones.
const pool =
  globalForDb.__dbPool ??
  (() => {
    const created = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    // Evita que una desconexión inactiva del pooler de Supabase tumbe el proceso con un evento 'error' sin manejar.
    created.on?.("error", (err) => {
      console.error("[db pool error]", err);
    });
    return created;
  })();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__dbPool = pool;
}

export const db = drizzle(pool, { schema });
