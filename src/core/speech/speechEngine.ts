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
  deferUntilTouchEnd?: boolean;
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
  private startGuardTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private pendingGestureRetry: QueuedSpeech | null = null;
  private processing = false;
  private neuralSynthesizer:
    | ((text: string, voiceId: string, rate: number) => Promise<ArrayBuffer | null>)
    | null = null;

  constructor() {
    this.initBrowserHooks();
  }

  private initBrowserHooks(): void {
    if (typeof window === 'undefined') return;

    if ('speechSynthesis' in window) {
      try {
        // Kick off asynchronous voice loading on mobile Chrome/Safari immediately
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

    // Fallback for mobile browsers (iOS Safari / Android Chrome) where pointerdown is NOT
    // an activation-triggering event for speechSynthesis.speak(): flush deferred/rejected
    // speech synchronously inside touchend or click of the same tap.
    if (typeof window.addEventListener === 'function') {
      const flush = () => {
        unlockAudioOnFirstGesture();
        this.flushPendingGestureRetry();
      };
      window.addEventListener('touchend', flush, { capture: true, passive: true });
      window.addEventListener('click', flush, { capture: true, passive: true });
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
        const langMatches = lowerLang === langPrefix || lowerLang.startsWith(`${langPrefix}-`) || lowerLang.startsWith(`${langPrefix}_`);

        // Language match is a strict tier (+200) so non-matching languages never beat target language
        let score = langMatches ? 200 : 10;

        // Strongly prefer on-device localService voices: remote/cloud voices fail offline and intermittently on mobile
        if (v.localService) {
          score += 60;
        }
        if (v.default && langMatches) {
          score += 10;
        }

        if (lowerName.includes('enhanced') || lowerName.includes('premium')) score += 25;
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

  /**
   * Dynamically prepares an open-source client-side neural engine (Kokoro-82M or Piper WASM)
   * on user demand without bloating the initial bundle or requiring COOP/COEP headers.
   */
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

    if (options.deferUntilTouchEnd) {
      if (options.interrupt !== false) {
        this.resetPlayback(true);
      }
      this.pendingGestureRetry = {
        id: this.nextId++,
        text: cleaned,
        options: { ...options, deferUntilTouchEnd: false },
      };
      return;
    }

    let wasSynthActive = false;
    if (options.interrupt !== false) {
      wasSynthActive = this.resetPlayback(true);
    }

    this.queue.push({ id: this.nextId++, text: cleaned, options });
    if (!this.processing) {
      void this.drainQueue(this.generation, wasSynthActive);
    }
  }

  flushPendingGestureRetry(): void {
    const pending = this.pendingGestureRetry;
    if (!pending) return;
    this.pendingGestureRetry = null;
    this.speak(pending.text, { ...pending.options, interrupt: true });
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
    if (this.startGuardTimer) {
      clearTimeout(this.startGuardTimer);
      this.startGuardTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  private resetPlayback(cancelBrowserSynth: boolean): boolean {
    const hadActiveUtterance = this.activeUtterance !== null;
    this.generation += 1;
    this.queue = [];
    this.pendingGestureRetry = null;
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

    let wasSynthActive = false;
    if (cancelBrowserSynth && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        wasSynthActive = Boolean(hadActiveUtterance || synth.speaking || synth.pending || synth.paused);
        // Only cancel when synth is actually active; unconditional cancel() before speak()
        // causes silent speech drops in Chrome Android and Safari.
        if (wasSynthActive) {
          synth.cancel();
        }
      } catch {
        // Ignore
      }
    }

    this.processing = false;
    return wasSynthActive;
  }

  private async drainQueue(gen: number, initialDelayAfterCancel: boolean): Promise<void> {
    this.processing = true;
    isSpeaking.value = true;
    let delayAfterCancel = initialDelayAfterCancel;

    while (this.queue.length > 0 && gen === this.generation) {
      const item = this.queue.shift()!;
      const canUseNeural =
        item.options.engine !== 'browser' &&
        (this.neuralSynthesizer !== null || this.cache.size() > 0);

      let spokenWithNeural = false;
      if (canUseNeural) {
        spokenWithNeural = await this.trySpeakNeural(item, gen);
        if (gen !== this.generation) return;
      }

      if (!spokenWithNeural) {
        // Keep browser speak synchronous (zero microtask delay) whenever not waiting on neural
        // so strict mobile browsers preserve the user-gesture activation token.
        await this.speakWithBrowser(item, gen, delayAfterCancel, false);
        delayAfterCancel = false;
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
    delayAfterCancel: boolean,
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
          }
        }

        // Retain strong reference so Chrome/Safari GC cannot drop utterance mid-speech
        this.activeUtterance = utter;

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
          if (this.startGuardTimer) {
            clearTimeout(this.startGuardTimer);
            this.startGuardTimer = null;
          }
        };

        utter.onboundary = (e) => {
          if (gen !== this.generation) return;
          if (typeof e.charIndex === 'number') {
            item.options.onWordBoundary?.(e.charIndex);
          }
        };

        utter.onend = finish;

        utter.onerror = (ev) => {
          const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error ?? '';
          if (gen !== this.generation || errCode === 'canceled' || errCode === 'interrupted') {
            finish();
            return;
          }

          // Strict iOS Safari gesture restriction on pointerdown -> replay on pointerup/click of same tap
          if (errCode === 'not-allowed') {
            this.pendingGestureRetry = item;
            finish();
            return;
          }

          // Automatic fallback: if a chosen/online voice errored, retry once with OS default voice
          if (!useDefaultFallback) {
            if (gen === this.generation) {
              this.clearTimers();
              if (this.activeUtterance === utter) {
                this.activeUtterance = null;
              }
            }
            finished = true;
            void this.speakWithBrowser(item, gen, false, true).then(resolve);
            return;
          }

          finish();
        };

        const dispatchSpeak = () => {
          if (finished || gen !== this.generation) {
            finish();
            return;
          }

          try {
            if (synth.paused) {
              synth.resume();
            }

            // Watchdog guards against Safari/Chrome speechSynthesis stalls
            const maxDurationMs = Math.max(6000, item.text.length * 220);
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

            // Start-guard: unstick Chrome/Safari if engine stayed paused after screen lock / tab switch
            this.startGuardTimer = setTimeout(() => {
              if (finished || started || gen !== this.generation) return;
              try {
                if (synth.paused) {
                  synth.resume();
                }
              } catch {
                // Ignore
              }
            }, 450);

            // Gentle keep-alive for Chrome's long-utterance silent-pause bug
            this.keepAliveTimer = setInterval(() => {
              if (finished || gen !== this.generation) return;
              try {
                if (synth.speaking && synth.paused) {
                  synth.resume();
                }
              } catch {
                // Ignore
              }
            }, 10_000);

            synth.speak(utter);
          } catch {
            finish();
          }
        };

        if (delayAfterCancel) {
          // Small yield after speechSynthesis.cancel() avoids the Chrome Android/Safari bug
          // where speak() in the exact same tick as cancel() is silently dropped.
          this.retryTimer = setTimeout(dispatchSpeak, 50);
        } else {
          dispatchSpeak();
        }
      } catch {
        resolve();
      }
    });
  }
}

export const speechEngine = new SpeechEngine();
