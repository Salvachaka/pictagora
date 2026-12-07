import type { SyncEnvelope } from '../model/types';
import {
  SyncConflictError,
  type AuthSession,
  type RemoteSyncMeta,
  type SyncProvider,
} from './types';

function resolveBaseUrl(override?: string): string {
  if (override !== undefined) return override.replace(/\/$/, '');
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_SYNC_API_URL
      ? String(import.meta.env.VITE_SYNC_API_URL)
      : '';
  return envUrl.replace(/\/$/, '');
}

export class HttpSyncProvider implements SyncProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(baseUrl?: string, fetchImpl?: typeof fetch) {
    this.baseUrl = resolveBaseUrl(baseUrl);
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  private async request<T>(
    path: string,
    init: RequestInit & { token?: string } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (init.token) {
      headers.Authorization = `Bearer ${init.token}`;
    }

    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data?.error === 'sync_conflict') {
      throw new SyncConflictError(String(data.remoteSyncHash), Number(data.remoteUpdatedAt));
    }
    if (!res.ok) {
      throw new Error(typeof data?.error === 'string' ? data.error : `http_${res.status}`);
    }
    return data as T;
  }

  async register(email: string, password: string): Promise<AuthSession> {
    return this.request<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async login(email: string, password: string): Promise<AuthSession> {
    return this.request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async logout(token: string): Promise<void> {
    await this.request('/api/auth/logout', { method: 'POST', token });
  }

  async getMeta(token: string): Promise<RemoteSyncMeta> {
    return this.request<RemoteSyncMeta>('/api/sync/meta', { method: 'GET', token });
  }

  async pullSnapshot(
    token: string,
  ): Promise<{ syncHash: string; updatedAt: number; envelope: SyncEnvelope }> {
    return this.request('/api/sync/snapshot', { method: 'GET', token });
  }

  async pushSnapshot(
    token: string,
    envelope: SyncEnvelope,
    options: { expectedSyncHash?: string | null; force?: boolean } = {},
  ): Promise<{ syncHash: string; updatedAt: number }> {
    return this.request('/api/sync/snapshot', {
      method: 'PUT',
      token,
      body: JSON.stringify({
        syncHash: envelope.syncHash,
        expectedSyncHash: options.expectedSyncHash ?? undefined,
        force: options.force ?? false,
        envelope,
      }),
    });
  }
}

export function mergeEnvelopesKeepBoth(local: SyncEnvelope, remote: SyncEnvelope): SyncEnvelope {
  const mergedProfiles = new Map(local.profiles.map((p) => [p.id, p]));
  for (const remoteProfile of remote.profiles) {
    if (mergedProfiles.has(remoteProfile.id)) {
      const existing = mergedProfiles.get(remoteProfile.id)!;
      if (existing.syncHash !== remoteProfile.syncHash) {
        const clonedId = `${remoteProfile.id}-cloud-${remote.exportedAt}`;
        mergedProfiles.set(clonedId, {
          ...remoteProfile,
          id: clonedId,
          name: `${remoteProfile.name} (Nube)`,
        });
      }
    } else {
      mergedProfiles.set(remoteProfile.id, remoteProfile);
    }
  }
  return {
    version: 1,
    exportedAt: Date.now(),
    syncHash: `${local.syncHash}-${remote.syncHash}`.slice(0, 16),
    activeProfileId: remote.activeProfileId || local.activeProfileId,
    profiles: Array.from(mergedProfiles.values()),
    customAssets: { ...local.customAssets, ...remote.customAssets },
  };
}
