import type { SyncEnvelope } from '../model/types';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface RemoteSyncMeta {
  hasSnapshot: boolean;
  syncHash: string | null;
  updatedAt: number | null;
}

export class SyncConflictError extends Error {
  readonly remoteSyncHash: string;
  readonly remoteUpdatedAt: number;

  constructor(remoteSyncHash: string, remoteUpdatedAt: number) {
    super('Sync conflict detected');
    this.name = 'SyncConflictError';
    this.remoteSyncHash = remoteSyncHash;
    this.remoteUpdatedAt = remoteUpdatedAt;
  }
}

export interface SyncProvider {
  register(email: string, password: string): Promise<AuthSession>;
  login(email: string, password: string): Promise<AuthSession>;
  logout(token: string): Promise<void>;
  getMeta(token: string): Promise<RemoteSyncMeta>;
  pullSnapshot(token: string): Promise<{ syncHash: string; updatedAt: number; envelope: SyncEnvelope }>;
  pushSnapshot(
    token: string,
    envelope: SyncEnvelope,
    options?: { expectedSyncHash?: string | null; force?: boolean },
  ): Promise<{ syncHash: string; updatedAt: number }>;
}
