import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/**
 * Opens SQLite safely respecting the Golden Rule:
 * - WAL mode + foreign_keys ON
 * - Additive, idempotent versioned migrations only (never drops/wipes)
 * - Default DB_PATH lives outside source tree (./data/pictagora.sqlite)
 */
export function openDatabase(dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'pictagora.sqlite')) {
  const isMemory = dbPath === ':memory:';
  if (!isMemory) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  applyMigrations(db);
  return db;
}

export function applyMigrations(db, maxVersion = Infinity) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all();
  const appliedSet = new Set(appliedRows.map((r) => Number(r.version)));

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.*\.sql$/.test(f))
    .sort();

  for (const file of files) {
    const version = Number.parseInt(file.split('_')[0], 10);
    if (version > maxVersion || appliedSet.has(version)) {
      continue;
    }
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        version,
        file,
        Date.now(),
      );
      db.exec(`PRAGMA user_version = ${version};`);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
}

/**
 * Permitted scoped cleanup of expired session tokens only (never user data/snapshots).
 */
export function purgeExpiredSessions(db, nowMs = Date.now()) {
  const stmt = db.prepare('DELETE FROM sessions WHERE expires_at < ?');
  const result = stmt.run(nowMs);
  return Number(result.changes ?? 0);
}
