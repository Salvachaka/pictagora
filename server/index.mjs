import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { openDatabase, purgeExpiredSessions } from './db.mjs';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const DEFAULT_MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024; // 5 MiB

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  const derived = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 254;
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, body, corsHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...corsHeaders,
  });
  res.end(payload);
}

export function createSyncServer(options = {}) {
  const db = options.db ?? openDatabase(options.dbPath);
  const maxSnapshotBytes = Number(options.maxSnapshotBytes ?? process.env.MAX_SNAPSHOT_BYTES ?? DEFAULT_MAX_SNAPSHOT_BYTES);
  const allowedOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';
  const rateLimitWindowMs = Number(options.rateLimitWindowMs ?? 60_000);
  const rateLimitMax = Number(options.rateLimitMax ?? 20);
  const rateBuckets = new Map();

  function getCorsHeaders(req) {
    const reqOrigin = req.headers.origin;
    const allowOrigin =
      allowedOrigin === '*'
        ? reqOrigin || '*'
        : allowedOrigin.split(',').map((s) => s.trim()).includes(reqOrigin)
          ? reqOrigin
          : allowedOrigin.split(',')[0].trim();
    return {
      'Access-Control-Allow-Origin': allowOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      Vary: 'Origin',
    };
  }

  function checkRateLimit(key) {
    const now = Date.now();
    const bucket = rateBuckets.get(key) ?? [];
    const fresh = bucket.filter((ts) => now - ts < rateLimitWindowMs);
    if (fresh.length >= rateLimitMax) {
      rateBuckets.set(key, fresh);
      return false;
    }
    fresh.push(now);
    rateBuckets.set(key, fresh);
    return true;
  }

  function authenticate(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const tokenHash = hashToken(token);
    const now = Date.now();
    const row = db
      .prepare(
        `SELECT s.user_id, s.expires_at, s.revoked_at, u.email
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.deleted_at IS NULL`,
      )
      .get(tokenHash, now);
    if (!row) return null;
    return { userId: String(row.user_id), email: String(row.email), tokenHash };
  }

  const server = http.createServer(async (req, res) => {
    const cors = getCorsHeaders(req);
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;
    const method = req.method || 'GET';

    if (method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }

    try {
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { status: 'ok', service: 'pictagora-sync' }, cors);
        return;
      }

      if (pathname.startsWith('/api/auth/')) {
        const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local');
        if ((pathname === '/api/auth/login' || pathname === '/api/auth/register') && !checkRateLimit(`${ip}:${pathname}`)) {
          sendJson(res, 429, { error: 'rate_limited' }, cors);
          return;
        }
      }

      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req, 16 * 1024);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!isValidEmail(email) || password.length < 8) {
          sendJson(res, 400, { error: 'invalid_credentials_format' }, cors);
          return;
        }

        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing) {
          sendJson(res, 409, { error: 'email_already_registered' }, cors);
          return;
        }

        const userId = crypto.randomUUID();
        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = hashPassword(password, salt);
        const now = Date.now();

        db.prepare(
          'INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)',
        ).run(userId, email, passwordHash, salt, now);

        const token = crypto.randomBytes(32).toString('hex');
        db.prepare(
          'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
        ).run(hashToken(token), userId, now, now + SESSION_TTL_MS);

        sendJson(res, 201, { token, user: { id: userId, email } }, cors);
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req, 16 * 1024);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        const user = db
          .prepare('SELECT id, email, password_hash, password_salt FROM users WHERE email = ? AND deleted_at IS NULL')
          .get(email);

        if (!user || !verifyPassword(password, String(user.password_salt), String(user.password_hash))) {
          sendJson(res, 401, { error: 'invalid_credentials' }, cors);
          return;
        }

        purgeExpiredSessions(db);
        const now = Date.now();
        const token = crypto.randomBytes(32).toString('hex');
        db.prepare(
          'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
        ).run(hashToken(token), String(user.id), now, now + SESSION_TTL_MS);

        sendJson(res, 200, { token, user: { id: String(user.id), email: String(user.email) } }, cors);
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const session = authenticate(req);
        if (session) {
          db.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?').run(Date.now(), session.tokenHash);
        }
        sendJson(res, 200, { ok: true }, cors);
        return;
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const session = authenticate(req);
        if (!session) {
          sendJson(res, 401, { error: 'unauthorized' }, cors);
          return;
        }
        sendJson(res, 200, { user: { id: session.userId, email: session.email } }, cors);
        return;
      }

      if (method === 'GET' && pathname === '/api/sync/meta') {
        const session = authenticate(req);
        if (!session) {
          sendJson(res, 401, { error: 'unauthorized' }, cors);
          return;
        }
        const row = db
          .prepare('SELECT sync_hash, updated_at FROM snapshots WHERE user_id = ?')
          .get(session.userId);
        sendJson(
          res,
          200,
          {
            hasSnapshot: Boolean(row),
            syncHash: row ? String(row.sync_hash) : null,
            updatedAt: row ? Number(row.updated_at) : null,
          },
          cors,
        );
        return;
      }

      if (method === 'GET' && pathname === '/api/sync/snapshot') {
        const session = authenticate(req);
        if (!session) {
          sendJson(res, 401, { error: 'unauthorized' }, cors);
          return;
        }
        const row = db
          .prepare('SELECT sync_hash, payload, updated_at FROM snapshots WHERE user_id = ?')
          .get(session.userId);
        if (!row) {
          sendJson(res, 404, { error: 'snapshot_not_found' }, cors);
          return;
        }
        sendJson(
          res,
          200,
          {
            syncHash: String(row.sync_hash),
            updatedAt: Number(row.updated_at),
            envelope: JSON.parse(String(row.payload)),
          },
          cors,
        );
        return;
      }

      if (method === 'PUT' && pathname === '/api/sync/snapshot') {
        const session = authenticate(req);
        if (!session) {
          sendJson(res, 401, { error: 'unauthorized' }, cors);
          return;
        }

        const body = await readJsonBody(req, maxSnapshotBytes);
        const { syncHash, expectedSyncHash, force, envelope } = body;
        if (typeof syncHash !== 'string' || !syncHash || !envelope || typeof envelope !== 'object') {
          sendJson(res, 400, { error: 'invalid_snapshot_payload' }, cors);
          return;
        }

        const current = db
          .prepare('SELECT sync_hash, payload, updated_at FROM snapshots WHERE user_id = ?')
          .get(session.userId);

        if (
          current &&
          !force &&
          expectedSyncHash !== undefined &&
          String(current.sync_hash) !== String(expectedSyncHash)
        ) {
          sendJson(
            res,
            409,
            {
              error: 'sync_conflict',
              remoteSyncHash: String(current.sync_hash),
              remoteUpdatedAt: Number(current.updated_at),
            },
            cors,
          );
          return;
        }

        const now = Date.now();
        const serialized = JSON.stringify(envelope);

        db.exec('BEGIN IMMEDIATE;');
        try {
          // Preserve previous snapshot in history table (additive, non-destructive)
          if (current) {
            db.prepare(
              'INSERT INTO snapshot_history (user_id, sync_hash, payload, created_at) VALUES (?, ?, ?, ?)',
            ).run(session.userId, String(current.sync_hash), String(current.payload), Number(current.updated_at));
            db.prepare(
              'UPDATE snapshots SET sync_hash = ?, payload = ?, updated_at = ? WHERE user_id = ?',
            ).run(syncHash, serialized, now, session.userId);
          } else {
            db.prepare(
              'INSERT INTO snapshots (user_id, sync_hash, payload, updated_at) VALUES (?, ?, ?, ?)',
            ).run(session.userId, syncHash, serialized, now);
          }
          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        sendJson(res, 200, { ok: true, syncHash, updatedAt: now }, cors);
        return;
      }

      sendJson(res, 404, { error: 'not_found' }, cors);
    } catch (err) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      sendJson(res, status, { error: status === 500 ? 'internal_error' : err.message }, cors);
    }
  });

  return { server, db };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createSyncServer();
  server.listen(port, host, () => {
    console.log(`Pictagora Sync Server listening on http://${host}:${port}`);
  });
}
