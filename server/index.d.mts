import type { Server } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';

export interface SyncServerOptions {
  db?: DatabaseSync;
  dbPath?: string;
  corsOrigin?: string;
  maxSnapshotBytes?: number;
  rateLimitWindowMs?: number;
  rateLimitMax?: number;
}

export function createSyncServer(options?: SyncServerOptions): {
  server: Server;
  db: DatabaseSync;
};
