export type AudioCueKind = 'enter' | 'enter_nav' | 'exit' | 'cue' | 'timer_done';

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;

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
 * Unlocks Web Audio & speechSynthesis once on the first user gesture (proven on iOS Safari & Chrome iOS).
 * IMPORTANT: Do NOT play an HTML5 <audio> element or mutate navigator.audioSession here, as both
 * hijack iOS AVAudioSession away from AVSpeechSynthesizer and silence speechSynthesis.
 */
export function unlockAudioOnFirstGesture(): void {
  if (audioUnlocked) return;
  audioUnlocked = true;

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const silent = new SpeechSynthesisUtterance('');
      silent.volume = 0;
      window.speechSynthesis.speak(silent);
      window.speechSynthesis.cancel();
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
