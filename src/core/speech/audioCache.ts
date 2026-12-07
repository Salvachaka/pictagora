export interface AudioCacheKeyInput {
  engine: string;
  voiceId: string;
  rate: number;
  pitch: number;
  text: string;
}

export function buildAudioCacheKey(input: AudioCacheKeyInput): string {
  const normText = input.text.trim().replace(/\s+/g, ' ').toLowerCase();
  const raw = `${input.engine}|${input.voiceId}|${input.rate.toFixed(2)}|${input.pitch.toFixed(2)}|${normText}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `aud_${(hash >>> 0).toString(16).padStart(8, '0')}_${normText.length}`;
}

/**
 * Regenerable neural TTS audio cache with strict LRU eviction (memory + OPFS).
 * Never stores user profiles, boards, or uploaded media.
 */
export class NeuralAudioCache {
  private readonly maxEntries: number;
  private readonly mem = new Map<string, ArrayBuffer>();

  constructor(maxEntries = 120) {
    this.maxEntries = maxEntries;
  }

  async get(key: string): Promise<ArrayBuffer | null> {
    if (this.mem.has(key)) {
      const buf = this.mem.get(key)!;
      // Refresh LRU position
      this.mem.delete(key);
      this.mem.set(key, buf);
      return buf;
    }

    const opfsBuf = await this.readOpfs(key);
    if (opfsBuf) {
      this.setMemory(key, opfsBuf);
      return opfsBuf;
    }
    return null;
  }

  async set(key: string, audio: ArrayBuffer): Promise<void> {
    this.setMemory(key, audio);
    await this.writeOpfs(key, audio);
  }

  size(): number {
    return this.mem.size;
  }

  private setMemory(key: string, audio: ArrayBuffer): void {
    if (this.mem.has(key)) {
      this.mem.delete(key);
    }
    this.mem.set(key, audio);
    while (this.mem.size > this.maxEntries) {
      const oldestKey = this.mem.keys().next().value;
      if (oldestKey) {
        this.mem.delete(oldestKey);
        void this.deleteOpfs(oldestKey);
      } else {
        break;
      }
    }
  }

  private async getOpfsDir(): Promise<FileSystemDirectoryHandle | null> {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    try {
      const root = await navigator.storage.getDirectory();
      return await root.getDirectoryHandle('pictagora-tts-cache', { create: true });
    } catch {
      return null;
    }
  }

  private async readOpfs(key: string): Promise<ArrayBuffer | null> {
    const dir = await this.getOpfsDir();
    if (!dir) return null;
    try {
      const handle = await dir.getFileHandle(`${key}.wav`);
      const file = await handle.getFile();
      return await file.arrayBuffer();
    } catch {
      return null;
    }
  }

  private async writeOpfs(key: string, audio: ArrayBuffer): Promise<void> {
    const dir = await this.getOpfsDir();
    if (!dir) return;
    try {
      const handle = await dir.getFileHandle(`${key}.wav`, { create: true });
      const writable = await handle.createWritable();
      await writable.write(audio);
      await writable.close();
    } catch {
      // Ignore OPFS quota errors; memory cache still works
    }
  }

  private async deleteOpfs(key: string): Promise<void> {
    const dir = await this.getOpfsDir();
    if (!dir) return;
    try {
      await dir.removeEntry(`${key}.wav`);
    } catch {
      // File may not exist
    }
  }
}
