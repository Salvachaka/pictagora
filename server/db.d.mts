import type { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath?: string): DatabaseSync;
export function applyMigrations(db: DatabaseSync, maxVersion?: number): void;
export function purgeExpiredSessions(db: DatabaseSync, nowMs?: number): number;
