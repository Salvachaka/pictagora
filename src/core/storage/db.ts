import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { LocalBackup, UsageRecord, UserProfile } from '../model/types';

interface PictagoraDbSchema extends DBSchema {
  profiles: {
    key: string;
    value: UserProfile;
  };
  assets: {
    key: string;
    value: { id: string; dataUrl: string; updatedAt: number };
  };
  usage: {
    key: string;
    value: UsageRecord;
    indexes: { 'by-profile': string; 'by-timestamp': number };
  };
  backups: {
    key: string;
    value: LocalBackup;
    indexes: { 'by-date': number };
  };
  meta: {
    key: string;
    value: { key: string; value: string };
  };
}

const DB_NAME = 'pictagora-local';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PictagoraDbSchema>> | null = null;

/**
 * Opens local IndexedDB strictly preserving all user data across upgrades (Golden Rule).
 */
export function getLocalDb(): Promise<IDBPDatabase<PictagoraDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PictagoraDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profiles')) {
          db.createObjectStore('profiles', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('assets')) {
          db.createObjectStore('assets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('usage')) {
          const store = db.createObjectStore('usage', { keyPath: 'id' });
          store.createIndex('by-profile', 'profileId');
          store.createIndex('by-timestamp', 'timestamp');
        }
        if (!db.objectStoreNames.contains('backups')) {
          const store = db.createObjectStore('backups', { keyPath: 'id' });
          store.createIndex('by-date', 'createdAt');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export function resetLocalDbConnectionForTests(): void {
  dbPromise = null;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export async function listProfiles(): Promise<UserProfile[]> {
  const db = await getLocalDb();
  const all = await db.getAll('profiles');
  return all.filter((p) => !p.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  const db = await getLocalDb();
  await db.put('profiles', profile);
}

export async function softDeleteProfile(profileId: string): Promise<void> {
  const db = await getLocalDb();
  const existing = await db.get('profiles', profileId);
  if (!existing) return;
  await db.put('profiles', {
    ...existing,
    deletedAt: Date.now(),
    updatedAt: Date.now(),
  });
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getLocalDb();
  const row = await db.get('meta', key);
  return row ? row.value : null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getLocalDb();
  await db.put('meta', { key, value });
}

export async function saveCustomAsset(id: string, dataUrl: string): Promise<void> {
  const db = await getLocalDb();
  await db.put('assets', { id, dataUrl, updatedAt: Date.now() });
}

export async function getAllCustomAssets(): Promise<Record<string, string>> {
  const db = await getLocalDb();
  const rows = await db.getAll('assets');
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.id] = row.dataUrl;
  }
  return map;
}

export async function logUsageRecord(record: UsageRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('usage', record);
}

export async function listUsageRecords(profileId: string): Promise<UsageRecord[]> {
  const db = await getLocalDb();
  return db.getAllFromIndex('usage', 'by-profile', profileId);
}

/**
 * Always invoked before applying cloud restore or external .obz / JSON import.
 */
export async function createLocalBackup(
  reason: LocalBackup['reason'],
  snapshotPayload: unknown,
): Promise<LocalBackup> {
  const db = await getLocalDb();
  const backup: LocalBackup = {
    id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reason,
    createdAt: Date.now(),
    payload: JSON.stringify(snapshotPayload),
  };
  await db.put('backups', backup);
  return backup;
}

export async function getLatestLocalBackup(): Promise<LocalBackup | null> {
  const db = await getLocalDb();
  const all = await db.getAllFromIndex('backups', 'by-date');
  if (all.length === 0) return null;
  return all[all.length - 1];
}

/**
 * Compresses user-uploaded image files to <= 512px WebP/JPEG to protect offline storage quotas.
 */
export async function compressImageFile(file: File, maxDimension = 512): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Image read failed'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const webp = canvas.toDataURL('image/webp', 0.82);
      resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
