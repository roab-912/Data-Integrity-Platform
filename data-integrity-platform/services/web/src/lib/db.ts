import { Pool } from "pg";
import { env } from "./env";

/**
 * Shared PostgreSQL pool for the SaaS tables (users, subscriptions, …).
 * Reuses the same database as the core API.
 *
 * In dev, Next.js hot-reload re-evaluates modules; cache the pool on globalThis
 * to avoid exhausting connections.
 */
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString: env.databaseUrl,
    max: parseInt(process.env.DB_POOL_MAX || "10", 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

if (!env.isProd) globalForPg.pgPool = pool;
