/**
 * Database module using Node.js built-in SQLite (node:sqlite).
 *
 * Node.js 22+ includes a built-in synchronous SQLite implementation via
 * the DatabaseSync class. This provides the same synchronous, high-performance
 * access pattern as better-sqlite3 without requiring native compilation.
 *
 * The wrapper below adds a transaction() helper and pragma() method to match
 * the better-sqlite3 API that the rest of the codebase relies on.
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite');
import config from './config';

/** Statement interface matching the subset of better-sqlite3 we use */
export interface Statement {
  run(...params: unknown[]): { changes: number; lastInsertRowid: number };
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

/** Database interface matching the subset of better-sqlite3 we use */
export interface AppDatabase {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
  pragma(pragma: string): unknown;
  transaction<T>(fn: () => T): () => T;
}

/**
 * Wraps a Node.js DatabaseSync instance with better-sqlite3-compatible
 * pragma() and transaction() methods.
 */
function wrapDatabase(raw: InstanceType<typeof DatabaseSync>): AppDatabase {
  return {
    exec(sql: string): void {
      raw.exec(sql);
    },

    prepare(sql: string): Statement {
      return raw.prepare(sql);
    },

    close(): void {
      raw.close();
    },

    pragma(pragma: string): unknown {
      const stmt = raw.prepare(`PRAGMA ${pragma}`);
      return stmt.get();
    },

    transaction<T>(fn: () => T): () => T {
      return () => {
        raw.exec('BEGIN');
        try {
          const result = fn();
          raw.exec('COMMIT');
          return result;
        } catch (err) {
          raw.exec('ROLLBACK');
          throw err;
        }
      };
    },
  };
}

let db: AppDatabase;

export function getDatabase(): AppDatabase {
  if (!db) {
    const raw = new DatabaseSync(config.dbPath);
    db = wrapDatabase(raw);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
  }
  return db;
}

export function initializeSchema(database: AppDatabase): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS feature_groups (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      description TEXT,
      entity_type TEXT NOT NULL CHECK(entity_type IN ('user', 'merchant', 'loan', 'transaction')),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS features (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES feature_groups(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      data_type TEXT NOT NULL CHECK(data_type IN ('int', 'float', 'string', 'boolean', 'json')),
      version INTEGER NOT NULL DEFAULT 1,
      ttl_seconds INTEGER DEFAULT 86400,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(group_id, name, version)
    );

    CREATE TABLE IF NOT EXISTS feature_values (
      id TEXT PRIMARY KEY,
      feature_id TEXT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
      entity_id TEXT NOT NULL,
      value TEXT NOT NULL,
      ingested_at TEXT DEFAULT (datetime('now')),
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ingestion_jobs (
      id TEXT PRIMARY KEY,
      feature_group_id TEXT NOT NULL REFERENCES feature_groups(id),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'running', 'completed', 'failed')),
      records_total INTEGER DEFAULT 0,
      records_processed INTEGER DEFAULT 0,
      records_failed INTEGER DEFAULT 0,
      started_at TEXT,
      completed_at TEXT,
      error_message TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_feature_values_feature_entity ON feature_values(feature_id, entity_id);
    CREATE INDEX IF NOT EXISTS idx_feature_values_expires ON feature_values(expires_at);
    CREATE INDEX IF NOT EXISTS idx_features_group ON features(group_id);
    CREATE INDEX IF NOT EXISTS idx_ingestion_status ON ingestion_jobs(status);
  `);
}

export function closeDatabase(): void {
  if (db) {
    db.close();
  }
}

export function setDatabase(database: AppDatabase): void {
  db = database;
}

/**
 * Create a new in-memory database for testing.
 * Returns a wrapped AppDatabase instance.
 */
export function createInMemoryDatabase(): AppDatabase {
  const raw = new DatabaseSync(':memory:');
  const wrapped = wrapDatabase(raw);
  wrapped.pragma('foreign_keys = ON');
  return wrapped;
}
