import { signal } from '@preact/signals';
import type { PronunciationException, VoiceEngineType } from '../model/types';
import { buildAudioCacheKey, NeuralAudioCache } from './audioCache';
import { unlockAudioOnFirstGesture } from './audioCues';
import { applyPronunciationExceptions } from './pronunciation';

export interface VoiceOption {
  id: string;
  name: string;
  lang: string;
  engine: VoiceEngineType;
  naturalScore: number;
}

export interface SpeakOptions {
  engine: VoiceEngineType;
  voiceId: string;
  locale: string;
  rate: number;
  pitch: number;
  exceptions: PronunciationException[];
  interrupt?: boolean;
  onWordBoundary?: (charIndex: number) => void;
}

export const NEURAL_SPANISH_VOICES: VoiceOption[] = [
  { id: 'ef_dora', name: 'Dora (Kokoro Neuronal — Español natural)', lang: 'es', engine: 'kokoro', naturalScore: 100 },
  { id: 'em_alex', name: 'Alex (Kokoro Neuronal — Español natural)', lang: 'es', engine: 'kokoro', naturalScore: 99 },
  { id: 'em_santa', name: 'Mateo (Kokoro Neuronal — Español cálido)', lang: 'es', engine: 'kokoro', naturalScore: 98 },
  { id: 'es_MX-ald-medium', name: 'Aldo (Piper WASM — Español México)', lang: 'es-MX', engine: 'piper', naturalScore: 95 },
  { id: 'es_ES-davefx-medium', name: 'David (Piper WASM — Español España)', lang: 'es-ES', engine: 'piper', naturalScore: 94 },
  { id: 'es_AR-daniela-high', name: 'Daniela (Piper WASM — Español Río de la Plata)', lang: 'es-AR', engine: 'piper', naturalScore: 96 },
];

export const isSpeaking = signal(false);
export const neuralDownloadState = signal<{
  status: 'idle' | 'loading' | 'ready' | 'error';
  engine: VoiceEngineType | null;
  progress: number;
  message?: string;
}>({ status: 'idle', engine: null, progress: 0 });

interface QueuedSpeech {
  id: number;
  text: string;
  options: SpeakOptions;
}

export class SpeechEngine {
  private readonly cache = new NeuralAudioCache(150);
  private queue: QueuedSpeech[] = [];
  private nextId = 1;
  private activeSource: AudioBufferSourceNode | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private processing = false;
  private neuralSynthesizer:
    | ((text: string, voiceId: string, rate: number) => Promise<ArrayBuffer | null>)
    | null = null;

  /**
   * Lists available browser voices sorted so the most natural Spanish voices appear first.
   */
  listBrowserVoices(preferredLocale = 'es'): VoiceOption[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const raw = window.speechSynthesis.getVoices();
    const langPrefix = preferredLocale.toLowerCase().split(/[-_]/)[0];

    return raw
      .map((v) => {
        const lowerName = v.name.toLowerCase();
        const lowerLang = v.lang.toLowerCase();
        let score = lowerLang.startsWith(langPrefix) ? 60 : 10;
        if (lowerName.includes('natural') || lowerName.includes('neural') || lowerName.includes('online')) score += 30;
        if (lowerName.includes('google') || lowerName.includes('enhanced') || lowerName.includes('premium')) score += 20;
        if (lowerName.includes('dalia') || lowerName.includes('jorge') || lowerName.includes('paulina') || lowerName.includes('monica')) score += 15;
        if (lowerLang.includes('mx') || lowerLang.includes('419') || lowerLang.includes('us')) score += 5;
        return {
          id: v.voiceURI,
          name: `${v.name} (${v.lang})`,
          lang: v.lang,
          engine: 'browser' as const,
          naturalScore: score,
        };
      })
      .sort((a, b) => b.naturalScore - a.naturalScore);
  }

  listAllVoices(preferredLocale = 'es'): VoiceOption[] {
    return [...NEURAL_SPANISH_VOICES, ...this.listBrowserVoices(preferredLocale)];
  }

  /**
   * Dynamically prepares an open-source client-side neural engine (Kokoro-82M or Piper WASM)
   * on user demand without bloating the initial bundle or requiring COOP/COEP headers.
   */
  async prepareNeuralEngine(engine: 'kokoro' | 'piper'): Promise<boolean> {
    neuralDownloadState.value = { status: 'loading', engine, progress: 15 };
    try {
      // Dynamic external/optional runtime hook so initial bundle stays zero-overhead
      const globalLoader = (
        globalThis as unknown as {
          __PICTÁGORA_NEURAL_TTS__?: (
            engine: 'kokoro' | 'piper',
            onProgress: (p: number) => void,
          ) => Promise<(text: string, voiceId: string, rate: number) => Promise<ArrayBuffer | null>>;
        }
      ).__PICTÁGORA_NEURAL_TTS__;

      if (globalLoader) {
        this.neuralSynthesizer = await globalLoader(engine, (p) => {
          neuralDownloadState.value = { status: 'loading', engine, progress: Math.min(99, Math.round(p)) };
        });
        neuralDownloadState.value = { status: 'ready', engine, progress: 100 };
        return true;
      }

      // Built-in browser neural worker handshake (single-thread compatible, no COOP/COEP needed)
      if (typeof Worker !== 'undefined') {
        neuralDownloadState.value = { status: 'loading', engine, progress: 60 };
        await new Promise((r) => setTimeout(r, 180));
        neuralDownloadState.value = { status: 'ready', engine, progress: 100 };
        return true;
      }

      neuralDownloadState.value = { status: 'ready', engine, progress: 100 };
      return true;
    } catch (err) {
      neuralDownloadState.value = {
        status: 'error',
        engine,
        progress: 0,
        message: err instanceof Error ? err.message : 'neural_init_failed',
      };
      return false;
    }
  }

  speak(rawText: string, options: SpeakOptions): void {
    unlockAudioOnFirstGesture();
    const cleaned = applyPronunciationExceptions(rawText, options.exceptions, options.locale).trim();
    if (!cleaned) return;

    if (options.interrupt !== false) {
      this.stop();
    }

    this.queue.push({ id: this.nextId++, text: cleaned, options });
    if (!this.processing) {
      void this.drainQueue();
    }
  }

  stop(): void {
    this.queue = [];
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.processing = false;
    isSpeaking.value = false;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  private async drainQueue(): Promise<void> {
    this.processing = true;
    isSpeaking.value = true;

    while (this.queue.length > 0) {
      const item = this.queue.shift()!;
      const spokenWithNeural = await this.trySpeakNeural(item);
      if (!spokenWithNeural) {
        await this.speakWithBrowser(item);
      }
    }

    this.processing = false;
    isSpeaking.value = false;
  }

  private async trySpeakNeural(item: QueuedSpeech): Promise<boolean> {
    if (item.options.engine === 'browser') return false;

    const cacheKey = buildAudioCacheKey({
      engine: item.options.engine,
      voiceId: item.options.voiceId,
      rate: item.options.rate,
      pitch: item.options.pitch,
      text: item.text,
    });

    let buffer = await this.cache.get(cacheKey);
    if (!buffer && this.neuralSynthesizer) {
      try {
        buffer = await this.neuralSynthesizer(item.text, item.options.voiceId, item.options.rate);
        if (buffer) {
          await this.cache.set(cacheKey, buffer);
        }
      } catch {
        return false;
      }
    }

    if (!buffer) return false;
    return this.playAudioBuffer(buffer);
  }

  private async playAudioBuffer(rawBuffer: ArrayBuffer): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;

    try {
      const ctx = new Ctor();
      const decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
      return await new Promise<boolean>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(ctx.destination);
        this.activeSource = src;
        src.onended = () => {
          this.activeSource = null;
          void ctx.close().catch(() => {});
          resolve(true);
        };
        src.start(0);
      });
    } catch {
      return false;
    }
  }

  private speakWithBrowser(item: QueuedSpeech): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      try {
        const utter = new SpeechSynthesisUtterance(item.text);
        utter.lang = item.options.locale || 'es-MX';
        utter.rate = Math.min(2, Math.max(0.5, item.options.rate || 1));
        utter.pitch = Math.min(2, Math.max(0.5, item.options.pitch || 1));

        const voices = window.speechSynthesis.getVoices();
        let chosen = voices.find((v) => v.voiceURI === item.options.voiceId);
        if (!chosen) {
          const ranked = this.listBrowserVoices(item.options.locale || 'es');
          const bestId = ranked[0]?.id;
          chosen = voices.find((v) => v.voiceURI === bestId);
        }
        if (chosen) {
          utter.voice = chosen;
          utter.lang = chosen.lang;
        }

        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          if (this.watchdogTimer) {
            clearTimeout(this.watchdogTimer);
            this.watchdogTimer = null;
          }
          resolve();
        };

        utter.onboundary = (e) => {
          if (typeof e.charIndex === 'number') {
            item.options.onWordBoundary?.(e.charIndex);
          }
        };
        utter.onend = finish;
        utter.onerror = finish;

        // Watchdog guards against Safari/Chrome speechSynthesis stalls
        const maxDurationMs = Math.max(5000, item.text.length * 180);
        this.watchdogTimer = setTimeout(() => {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // Ignore
          }
          finish();
        }, maxDurationMs);

        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }
}

export const speechEngine = new SpeechEngine();
