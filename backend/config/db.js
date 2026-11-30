const { Pool } = require("pg");

// Serverless-safe Postgres connection (Neon).
//
// On Vercel each request may hit a fresh function instance, so the pool (and
// the one-time "connect + ensure schema" promise) is cached on `global` and
// reused across warm invocations. On an always-on server (server.js) this
// simply connects once.
//
// Use Neon's *pooled* connection string (host contains `-pooler`) as
// DATABASE_URL on Vercel. The Neon Vercel integration sets it automatically.
let cached = global._pgConn;
if (!cached) {
  cached = global._pgConn = { pool: null, ready: null };
}

const SCHEMA_SQL = require("../db/schema");
// Arbitrary constant key so concurrent cold starts don't run DDL in parallel.
const SCHEMA_LOCK_KEY = 4815162342;

const getPool = () => {
  if (cached.pool) return cached.pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not defined in environment variables");
  }

  cached.pool = new Pool({
    connectionString,
    // Keep the pool small — serverless instances are short-lived.
    max: Number(process.env.PG_POOL_MAX) || 5,
    idleTimeoutMillis: 10000,
    // Neon may need a moment to wake a suspended compute.
    connectionTimeoutMillis: 10000,
  });
  cached.pool.on("error", (err) => {
    console.error("❌ Postgres pool error:", err.message);
  });
  return cached.pool;
};

const query = (text, params) => getPool().query(text, params);

// Run `fn(client)` inside a transaction; commits on success, rolls back on error.
const withTransaction = async (fn) => {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

// Create tables/indexes if they don't exist yet (idempotent).
const ensureSchema = async () => {
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [SCHEMA_LOCK_KEY]);
    await client.query(SCHEMA_SQL);
  });
};

const connectDB = async () => {
  if (!cached.ready) {
    cached.ready = (async () => {
      const pool = getPool();
      if (process.env.DB_AUTO_MIGRATE === "false") {
        await pool.query("SELECT 1");
      } else {
        await ensureSchema();
      }
      console.log("✅ Postgres connected");
      return pool;
    })().catch((error) => {
      // Reset so the next request can retry instead of being stuck on a
      // rejected promise. Throw (don't process.exit) so serverless functions
      // stay alive.
      cached.ready = null;
      console.error("❌ Postgres Connection Error:", error.message);
      throw error;
    });
  }
  return cached.ready;
};

const closeDB = async () => {
  if (cached.pool) {
    await cached.pool.end();
    cached.pool = null;
    cached.ready = null;
  }
};

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.query = query;
module.exports.withTransaction = withTransaction;
module.exports.ensureSchema = ensureSchema;
module.exports.closeDB = closeDB;
