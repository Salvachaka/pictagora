export type AudioCueKind = 'enter' | 'enter_nav' | 'exit' | 'cue' | 'timer_done';

let sharedAudioCtx: AudioContext | null = null;
let silentPrimerAudio: HTMLAudioElement | null = null;
let audioUnlocked = false;
let visibilityHookAttached = false;

// 1-sample silent PCM WAV (46 bytes) — playing a non-muted silent <audio> element on a user tap
// switches iOS Safari & Chrome iOS (WKWebView) from Ambient to Media Playback audio session,
// which helps bypass the hardware Silent Mode switch.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

/**
 * Configures iOS playback audioSession + silent HTML5 <audio> primer (so AAC audio uses the
 * Media Playback channel instead of Ambient) and wakes CoreAudio / voice list on user gesture.
 */
export function unlockAudioOnFirstGesture(): void {
  if (typeof document !== 'undefined' && !visibilityHookAttached) {
    visibilityHookAttached = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        audioUnlocked = false;
      }
    });
  }

  if (typeof navigator !== 'undefined' && 'audioSession' in navigator) {
    try {
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session && session.type !== 'playback') {
        session.type = 'playback';
      }
    } catch {
      // Ignore unsupported audioSession environments
    }
  }

  if (audioUnlocked) return;
  audioUnlocked = true;

  if (typeof Audio !== 'undefined') {
    try {
      if (!silentPrimerAudio) {
        silentPrimerAudio = new Audio(SILENT_WAV_DATA_URI);
        silentPrimerAudio.setAttribute('playsinline', '');
        silentPrimerAudio.preload = 'auto';
        silentPrimerAudio.volume = 0.01;
      }
      void silentPrimerAudio.play().catch(() => {});
    } catch {
      // Ignore restricted environments
    }
  }

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // Ignore browser restrictions
    }
  }
}

export function playAudioCue(kind: AudioCueKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  const specs: Record<AudioCueKind, { freq: number; endFreq: number; dur: number; vol: number; type: OscillatorType }> = {
    enter: { freq: 520, endFreq: 560, dur: 0.045, vol: 0.06, type: 'sine' },
    enter_nav: { freq: 440, endFreq: 660, dur: 0.075, vol: 0.07, type: 'triangle' },
    exit: { freq: 390, endFreq: 340, dur: 0.04, vol: 0.05, type: 'sine' },
    cue: { freq: 620, endFreq: 620, dur: 0.035, vol: 0.04, type: 'sine' },
    timer_done: { freq: 587, endFreq: 880, dur: 0.35, vol: 0.12, type: 'triangle' },
  };

  const s = specs[kind];
  osc.type = s.type;
  osc.frequency.setValueAtTime(s.freq, now);
  osc.frequency.exponentialRampToValueAtTime(s.endFreq, now + s.dur);
  gain.gain.setValueAtTime(s.vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + s.dur);

  osc.start(now);
  osc.stop(now + s.dur);
}
