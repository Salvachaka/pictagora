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
  localService?: boolean;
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
export const browserVoicesVersion = signal(0);
export const lastSpeechStatus = signal('');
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

function normalizeLocaleTag(locale: string): string {
  const clean = (locale || 'es').trim();
  if (!clean) return 'es-MX';
  if (clean.toLowerCase() === 'es') return 'es-MX';
  return clean;
}

export class SpeechEngine {
  private readonly cache = new NeuralAudioCache(150);
  private queue: QueuedSpeech[] = [];
  private nextId = 1;
  private generation = 0;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private processing = false;
  private neuralSynthesizer:
    | ((text: string, voiceId: string, rate: number) => Promise<ArrayBuffer | null>)
    | null = null;

  constructor() {
    this.initBrowserHooks();
  }

  private initBrowserHooks(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.getVoices();
      const onVoicesChanged = () => {
        browserVoicesVersion.value += 1;
      };
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
      } else {
        window.speechSynthesis.onvoiceschanged = onVoicesChanged;
      }
    } catch {
      // Ignore restricted environments
    }
  }

  /**
   * Lists available browser voices sorted so reliable local voices matching the target language
   * ALWAYS rank above remote/cloud voices and other languages.
   */
  listBrowserVoices(preferredLocale = 'es'): VoiceOption[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const raw = window.speechSynthesis.getVoices();
    const langPrefix = preferredLocale.toLowerCase().split(/[-_]/)[0];

    return raw
      .map((v) => {
        const lowerName = v.name.toLowerCase();
        const lowerLang = v.lang.toLowerCase();
        const langMatches =
          lowerLang === langPrefix ||
          lowerLang.startsWith(`${langPrefix}-`) ||
          lowerLang.startsWith(`${langPrefix}_`);

        // Language match is a strict tier (+200) so non-matching languages never beat target language
        let score = langMatches ? 200 : 10;

        // Strongly prefer on-device localService voices over flaky cloud/online voices
        if (v.localService) {
          score += 60;
        }
        if (v.default && langMatches) {
          score += 10;
        }

        // Deprioritize iOS novelty voices & unloaded Enhanced/Premium variants in automatic selection
        if (
          lowerName.includes('eddy') ||
          lowerName.includes('flo') ||
          lowerName.includes('grandma') ||
          lowerName.includes('grandpa') ||
          lowerName.includes('reed') ||
          lowerName.includes('rocko') ||
          lowerName.includes('sandy') ||
          lowerName.includes('shelley')
        ) {
          score -= 40;
        }

        if (lowerName.includes('natural') || lowerName.includes('neural')) score += 20;
        if (
          lowerName.includes('paulina') ||
          lowerName.includes('monica') ||
          lowerName.includes('mónica') ||
          lowerName.includes('dalia') ||
          lowerName.includes('jorge') ||
          lowerName.includes('sabina') ||
          lowerName.includes('helena') ||
          lowerName.includes('raul') ||
          lowerName.includes('raúl') ||
          lowerName.includes('juan')
        ) {
          score += 15;
        }
        if (lowerName.includes('enhanced') || lowerName.includes('premium')) {
          score -= 5;
        }
        if (lowerLang.includes('mx') || lowerLang.includes('419') || lowerLang.includes('us')) {
          score += 6;
        }

        return {
          id: v.voiceURI,
          name: `${v.name} (${v.lang})${v.localService ? '' : ' • Online'}`,
          lang: v.lang,
          engine: 'browser' as const,
          naturalScore: score,
          localService: v.localService,
        };
      })
      .sort((a, b) => b.naturalScore - a.naturalScore);
  }

  listAllVoices(preferredLocale = 'es'): VoiceOption[] {
    return [...NEURAL_SPANISH_VOICES, ...this.listBrowserVoices(preferredLocale)];
  }

  async prepareNeuralEngine(engine: 'kokoro' | 'piper'): Promise<boolean> {
    neuralDownloadState.value = { status: 'loading', engine, progress: 15 };
    try {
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
      this.resetPlayback(true);
    }

    this.queue.push({ id: this.nextId++, text: cleaned, options });
    if (!this.processing) {
      void this.drainQueue(this.generation);
    }
  }

  stop(): void {
    this.resetPlayback(true);
    isSpeaking.value = false;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  private clearTimers(): void {
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private resetPlayback(cancelBrowserSynth: boolean): void {
    this.generation += 1;
    this.queue = [];
    this.clearTimers();
    this.activeUtterance = null;

    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }

    if (cancelBrowserSynth && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        // Always flush WebKit/Chrome queue on interrupt so iOS zombie states cannot block future speech
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    this.processing = false;
  }

  private async drainQueue(gen: number): Promise<void> {
    this.processing = true;
    isSpeaking.value = true;

    while (this.queue.length > 0 && gen === this.generation) {
      const item = this.queue.shift()!;
      const spokenWithNeural = await this.trySpeakNeural(item, gen);
      if (gen !== this.generation) return;

      if (!spokenWithNeural) {
        // Exactly 1 microtask after synth.cancel() (via trySpeakNeural) stays inside the same
        // user-gesture activation checkpoint on iOS WebKit while allowing cancel() to flush cleanly.
        await this.speakWithBrowser(item, gen, false);
      }
    }

    if (gen === this.generation) {
      this.processing = false;
      isSpeaking.value = false;
    }
  }

  private async trySpeakNeural(item: QueuedSpeech, gen: number): Promise<boolean> {
    if (item.options.engine === 'browser') return false;

    const cacheKey = buildAudioCacheKey({
      engine: item.options.engine,
      voiceId: item.options.voiceId,
      rate: item.options.rate,
      pitch: item.options.pitch,
      text: item.text,
    });

    let buffer = await this.cache.get(cacheKey);
    if (gen !== this.generation) return false;

    if (!buffer && this.neuralSynthesizer) {
      try {
        buffer = await this.neuralSynthesizer(item.text, item.options.voiceId, item.options.rate);
        if (gen !== this.generation) return false;
        if (buffer) {
          await this.cache.set(cacheKey, buffer);
        }
      } catch {
        return false;
      }
    }

    if (!buffer || gen !== this.generation) return false;
    return this.playAudioBuffer(buffer, gen);
  }

  private async playAudioBuffer(rawBuffer: ArrayBuffer, gen: number): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;

    try {
      const ctx = new Ctor();
      const decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
      if (gen !== this.generation) {
        void ctx.close().catch(() => {});
        return false;
      }
      return await new Promise<boolean>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(ctx.destination);
        this.activeSource = src;
        src.onended = () => {
          if (this.activeSource === src) {
            this.activeSource = null;
          }
          void ctx.close().catch(() => {});
          resolve(true);
        };
        src.start(0);
      });
    } catch {
      return false;
    }
  }

  private speakWithBrowser(
    item: QueuedSpeech,
    gen: number,
    useDefaultFallback: boolean,
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || gen !== this.generation) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      try {
        const synth = window.speechSynthesis;
        const normalizedLocale = normalizeLocaleTag(item.options.locale);
        const langPrefix = normalizedLocale.toLowerCase().split(/[-_]/)[0];

        const utter = new SpeechSynthesisUtterance(item.text);
        utter.lang = normalizedLocale;
        utter.rate = Math.min(2, Math.max(0.5, item.options.rate || 1));
        utter.pitch = Math.min(2, Math.max(0.5, item.options.pitch || 1));

        let chosenLabel = 'OS default';
        if (!useDefaultFallback) {
          const voices = synth.getVoices();
          let chosen = item.options.voiceId
            ? voices.find((v) => v.voiceURI === item.options.voiceId)
            : undefined;

          if (!chosen) {
            const ranked = this.listBrowserVoices(normalizedLocale).filter((v) => {
              const l = v.lang.toLowerCase();
              return l === langPrefix || l.startsWith(`${langPrefix}-`) || l.startsWith(`${langPrefix}_`);
            });
            const bestId = ranked[0]?.id;
            if (bestId) {
              chosen = voices.find((v) => v.voiceURI === bestId);
            }
          }

          if (chosen) {
            utter.voice = chosen;
            utter.lang = chosen.lang;
            chosenLabel = `${chosen.name} (${chosen.lang})`;
          }
        }

        // Retain strong reference so Chrome/Safari GC cannot drop utterance mid-speech
        this.activeUtterance = utter;
        lastSpeechStatus.value = `enviado → ${chosenLabel} (${synth.getVoices().length} voces)`;

        let started = false;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          if (gen === this.generation) {
            this.clearTimers();
            if (this.activeUtterance === utter) {
              this.activeUtterance = null;
            }
          }
          resolve();
        };

        utter.onstart = () => {
          started = true;
          lastSpeechStatus.value = `reproduciendo → ${chosenLabel}`;
        };

        utter.onboundary = (e) => {
          if (gen !== this.generation) return;
          if (typeof e.charIndex === 'number') {
            item.options.onWordBoundary?.(e.charIndex);
          }
        };

        utter.onend = () => {
          lastSpeechStatus.value = `ok → ${chosenLabel}`;
          finish();
        };

        utter.onerror = (ev) => {
          const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error ?? '';
          if (gen !== this.generation || errCode === 'canceled' || errCode === 'interrupted') {
            finish();
            return;
          }

          lastSpeechStatus.value = `error (${errCode || 'unknown'}) → ${chosenLabel}`;

          // If a chosen/online voice errored, retry once with OS default voice (voice = null)
          if (!useDefaultFallback) {
            if (gen === this.generation) {
              this.clearTimers();
              if (this.activeUtterance === utter) {
                this.activeUtterance = null;
              }
            }
            finished = true;
            void this.speakWithBrowser(item, gen, true).then(resolve);
            return;
          }

          finish();
        };

        if (synth.paused) {
          synth.resume();
        }

        // Watchdog guards against Safari/Chrome speechSynthesis stalls
        const maxDurationMs = Math.max(3000, item.text.length * 200);
        this.watchdogTimer = setTimeout(() => {
          if (gen !== this.generation) return;
          try {
            if (synth.speaking || synth.pending) {
              synth.cancel();
            }
          } catch {
            // Ignore
          }
          finish();
        }, maxDurationMs);

        // Poll completion / unstick paused state for iOS WKWebView where onend sometimes doesn't fire
        this.pollTimer = setInterval(() => {
          if (finished || gen !== this.generation) return;
          try {
            if (synth.paused) {
              synth.resume();
            }
            if (started && !synth.speaking && !synth.pending) {
              finish();
            }
          } catch {
            // Ignore
          }
        }, 250);

        // Synchronous speak inside the active user gesture (required by iOS Safari & Chrome iOS)
        synth.speak(utter);
      } catch {
        resolve();
      }
    });
  }
}

export const speechEngine = new SpeechEngine();
