export type AudioCueKind = 'enter' | 'enter_nav' | 'exit' | 'cue' | 'timer_done';

let sharedAudioCtx: AudioContext | null = null;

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
 * Unlocks Web Audio & warms up speechSynthesis on user pointer gestures (required on iOS/iPadOS/Android).
 * IMPORTANT: Never call speechSynthesis.speak('') + cancel() here, as an immediate cancel()
 * right before a real utterance silently drops speech on Chrome Android and Safari.
 */
export function unlockAudioOnFirstGesture(): void {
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
