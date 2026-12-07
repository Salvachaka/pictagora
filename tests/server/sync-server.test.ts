import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { applyMigrations, purgeExpiredSessions } from '../../server/db.mjs';
import { createSyncServer } from '../../server/index.mjs';

const tempDirs: string[] = [];

function makeTempDbPath(name: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pictagora-test-'));
  tempDirs.push(dir);
  return path.join(dir, name);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Sync Server API & Non-Destructive SQLite Migrations (Isolated DB)', () => {
  it('applies additive migrations from v1 to v2 with ZERO data loss (Golden Rule)', () => {
    const dbFile = makeTempDbPath('migration.sqlite');
    const db = new DatabaseSync(dbFile);
    db.exec('PRAGMA foreign_keys = ON;');

    // Step 1: Apply only migration 001
    applyMigrations(db, 1);
    const now = Date.now();
    db.prepare(
      'INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run('u-1', 'ana@example.com', 'hash', 'salt', now);
    db.prepare(
      'INSERT INTO snapshots (user_id, sync_hash, payload, updated_at) VALUES (?, ?, ?, ?)',
    ).run('u-1', 'abc12345', '{"version":1,"profiles":[{"id":"p1"}]}', now);

    // Insert 1 expired and 1 active session to test scoped purge
    db.prepare(
      'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    ).run('tok-expired', 'u-1', now - 10_000, now - 1000);
    db.prepare(
      'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    ).run('tok-active', 'u-1', now, now + 60_000);

    // Step 2: Apply remaining additive migrations (002+)
    applyMigrations(db);

    const userRow = db.prepare('SELECT id, email FROM users WHERE id = ?').get('u-1') as { id: string; email: string };
    const snapRow = db.prepare('SELECT sync_hash, payload FROM snapshots WHERE user_id = ?').get('u-1') as {
      sync_hash: string;
      payload: string;
    };
    expect(userRow).toEqual({ id: 'u-1', email: 'ana@example.com' });
    expect(snapRow.sync_hash).toBe('abc12345');
    expect(snapRow.payload).toContain('"p1"');

    // Step 3: Scoped expired session purge removes ONLY expired session
    const purged = purgeExpiredSessions(db, now);
    expect(purged).toBe(1);
    const remainingSessions = db.prepare('SELECT token_hash FROM sessions').all() as Array<{ token_hash: string }>;
    expect(remainingSessions.map((s) => s.token_hash)).toEqual(['tok-active']);

    db.close();
  });

  it('handles register, login, snapshot push/pull, conflict detection, and rate limiting', async () => {
    const dbFile = makeTempDbPath('api.sqlite');
    const { server, db } = createSyncServer({
      dbPath: dbFile,
      rateLimitMax: 4,
      rateLimitWindowMs: 60_000,
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      // Health
      const health = await fetch(`${base}/api/health`);
      expect(health.status).toBe(200);

      // Register
      const regRes = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'familia@pictagora.org', password: 'Password123!' }),
      });
      expect(regRes.status).toBe(201);
      const regData = (await regRes.json()) as { token: string; user: { email: string } };
      expect(regData.user.email).toBe('familia@pictagora.org');

      // Push initial snapshot
      const put1 = await fetch(`${base}/api/sync/snapshot`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regData.token}`,
        },
        body: JSON.stringify({
          syncHash: 'hash-v1',
          envelope: { version: 1, syncHash: 'hash-v1', profiles: [{ id: 'p1', name: 'Sofía' }] },
        }),
      });
      expect(put1.status).toBe(200);

      // Login from a second device
      const loginRes = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'familia@pictagora.org', password: 'Password123!' }),
      });
      expect(loginRes.status).toBe(200);
      const loginData = (await loginRes.json()) as { token: string };

      // Pull snapshot on second device
      const pullRes = await fetch(`${base}/api/sync/snapshot`, {
        headers: { Authorization: `Bearer ${loginData.token}` },
      });
      expect(pullRes.status).toBe(200);
      const pulled = (await pullRes.json()) as { syncHash: string; envelope: { profiles: Array<{ name: string }> } };
      expect(pulled.syncHash).toBe('hash-v1');
      expect(pulled.envelope.profiles[0].name).toBe('Sofía');

      // Conflict detection when expectedSyncHash does not match remote
      const conflictRes = await fetch(`${base}/api/sync/snapshot`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginData.token}`,
        },
        body: JSON.stringify({
          syncHash: 'hash-v2',
          expectedSyncHash: 'stale-hash',
          envelope: { version: 1, syncHash: 'hash-v2', profiles: [] },
        }),
      });
      expect(conflictRes.status).toBe(409);

      // Valid update preserves previous version in snapshot_history
      const put2 = await fetch(`${base}/api/sync/snapshot`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginData.token}`,
        },
        body: JSON.stringify({
          syncHash: 'hash-v2',
          expectedSyncHash: 'hash-v1',
          envelope: { version: 1, syncHash: 'hash-v2', profiles: [{ id: 'p1', name: 'Sofía v2' }] },
        }),
      });
      expect(put2.status).toBe(200);
      const historyCount = (db.prepare('SELECT COUNT(*) AS c FROM snapshot_history').get() as { c: number }).c;
      expect(historyCount).toBe(1);

      // Rate limit kicks in after exceeding rateLimitMax attempts on login
      for (let i = 0; i < 4; i++) {
        await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'familia@pictagora.org', password: 'wrong-password' }),
        });
      }
      const rateLimited = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'familia@pictagora.org', password: 'wrong-password' }),
      });
      expect(rateLimited.status).toBe(429);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    }
  });
});
