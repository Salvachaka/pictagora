import { describe, expect, it, vi } from 'vitest';
import {
  AuditoryTouchTracker,
  DwellTracker,
  ScanController,
} from '../../src/core/access/accessController';
import { buildAudioCacheKey, NeuralAudioCache } from '../../src/core/speech/audioCache';
import { applyPronunciationExceptions } from '../../src/core/speech/pronunciation';
import { isSpeaking, SpeechEngine } from '../../src/core/speech/speechEngine';
import { createCoreEsPageSet } from '../../src/data/presets/es';

describe('Accessibility state machines & Speech utilities', () => {
  it('supports row_col, linear, and custom scan_groups scanning', () => {
    const ps = createCoreEsPageSet();
    const layout = ps.pages['page-home'].layouts['4x4'];
    const scanner = new ScanController();

    // 1. row_col
    scanner.configure(layout, 'row_col');
    let st = scanner.start();
    expect(st.phase).toBe('group');
    expect(st.highlightedPositions.length).toBe(4); // Row 0 has 4 items

    // Select row 0 -> enters item phase
    const enterRow = scanner.select();
    expect(enterRow.activatedElementId).toBeNull();
    expect(enterRow.state.phase).toBe('item');
    expect(enterRow.state.highlightedPositions).toHaveLength(1);

    // Step to column 1 ('quiero') and select
    scanner.step();
    const pick = scanner.select();
    expect(pick.activatedElementId).toBe('core-quiero');
    expect(pick.state.phase).toBe('group');

    // 2. scan_groups
    scanner.configure(layout, 'scan_groups');
    st = scanner.start();
    expect(st.activeGroupLabel).toBe('Personas y acciones');
    expect(st.highlightedPositions.length).toBe(8);
    st = scanner.step();
    expect(st.activeGroupLabel).toBe('Respuestas y carpetas');

    // 3. linear
    scanner.configure(layout, 'linear');
    st = scanner.start();
    expect(st.phase).toBe('item');
    expect(st.highlightedPositions).toHaveLength(1);
    const linearPick = scanner.select();
    expect(linearPick.activatedElementId).toBe('core-yo');
  });

  it('tracks dwell progress and auditory touch two-step confirmation', () => {
    const dwell = new DwellTracker();
    dwell.enter('core-yo', 800, 1000);
    const mid = dwell.tick(1400);
    expect(mid.triggered).toBe(false);
    expect(mid.progress).toBeCloseTo(0.5);
    const done = dwell.tick(1800);
    expect(done.triggered).toBe(true);
    expect(done.targetId).toBe('core-yo');

    const aud = new AuditoryTouchTracker();
    expect(aud.tap('core-agua')).toBe('preview');
    expect(aud.tap('core-agua')).toBe('activate');
    expect(aud.tap('core-agua')).toBe('preview');
  });

  it('applies pronunciation exceptions, LRU audio cache, and queue cancellation', async () => {
    const output = applyPronunciationExceptions(
      'Hola CAA en WiFi',
      [
        { id: '1', from: 'CAA', to: 'comunicación aumentativa', locale: 'es' },
        { id: '2', from: 'WiFi', to: 'guai fai', locale: 'es' },
      ],
      'es-MX',
    );
    expect(output).toBe('Hola comunicación aumentativa en guai fai');

    const k1 = buildAudioCacheKey({ engine: 'kokoro', voiceId: 'ef_dora', rate: 1, pitch: 1, text: 'Hola' });
    const k2 = buildAudioCacheKey({ engine: 'kokoro', voiceId: 'ef_dora', rate: 1, pitch: 1, text: '  hola ' });
    expect(k1).toBe(k2);

    const cache = new NeuralAudioCache(2);
    await cache.set('a', new Uint8Array([1]).buffer);
    await cache.set('b', new Uint8Array([2]).buffer);
    await cache.set('c', new Uint8Array([3]).buffer);
    expect(cache.size()).toBe(2);
    expect(await cache.get('a')).toBeNull();
    expect(await cache.get('c')).not.toBeNull();

    const engine = new SpeechEngine();
    engine.stop();
    expect(engine.getQueueLength()).toBe(0);
  });

  it('speaks synchronously when idle, prioritizes local Spanish voices, and recovers from errors/interrupts', async () => {
    vi.useFakeTimers();

    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      onboundary: ((ev: { charIndex: number }) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    const spoken: MockUtterance[] = [];
    let cancelCount = 0;
    const mockVoices = [
      { voiceURI: 'en-online', name: 'Google US English Natural', lang: 'en-US', localService: false, default: false },
      { voiceURI: 'es-online', name: 'Google español Online', lang: 'es-ES', localService: false, default: false },
      { voiceURI: 'es-local', name: 'Paulina', lang: 'es-MX', localService: true, default: false },
    ] as unknown as SpeechSynthesisVoice[];

    const mockSynth = {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => mockVoices,
      speak: (u: MockUtterance) => {
        spoken.push(u);
        mockSynth.speaking = true;
      },
      cancel: () => {
        cancelCount += 1;
        mockSynth.speaking = false;
        mockSynth.pending = false;
      },
      resume: () => {
        mockSynth.paused = false;
      },
      addEventListener: () => {},
    };

    const origWindow = globalThis.window;
    const origUtter = globalThis.SpeechSynthesisUtterance;
    Object.defineProperty(globalThis, 'window', {
      value: { speechSynthesis: mockSynth, addEventListener: () => {} },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: MockUtterance,
      configurable: true,
    });

    try {
      const engine = new SpeechEngine();

      // 1. Voice ranking: local Spanish strictly beats online Spanish & online English
      const ranked = engine.listBrowserVoices('es');
      expect(ranked[0].id).toBe('es-local');
      expect(ranked[1].id).toBe('es-online');
      expect(ranked[2].id).toBe('en-online');

      // 2. Idle speak is 100% synchronous with ZERO unnecessary cancel()
      engine.speak('yo', {
        engine: 'browser',
        voiceId: '',
        locale: 'es',
        rate: 1,
        pitch: 1,
        exceptions: [],
      });
      expect(cancelCount).toBe(0);
      expect(spoken).toHaveLength(1);
      expect(spoken[0].voice?.voiceURI).toBe('es-local');
      expect(isSpeaking.value).toBe(true);

      // 3. Rapid interrupt cancels active utterance and schedules new speech cleanly without stale onerror race
      const firstUtter = spoken[0];
      engine.speak('quiero', {
        engine: 'browser',
        voiceId: 'es-online',
        locale: 'es',
        rate: 1,
        pitch: 1,
        exceptions: [],
      });
      expect(cancelCount).toBe(1);
      // Stale onerror from canceled first utterance must NOT break second utterance
      firstUtter.onerror?.({ error: 'canceled' });
      vi.advanceTimersByTime(60);
      expect(spoken).toHaveLength(2);
      expect(spoken[1].text).toBe('quiero');
      expect(spoken[1].voice?.voiceURI).toBe('es-online');
      expect(isSpeaking.value).toBe(true);

      // 4. Online voice error triggers automatic fallback retry with default OS voice (voice = null)
      spoken[1].onerror?.({ error: 'network' });
      await Promise.resolve();
      expect(spoken).toHaveLength(3);
      expect(spoken[2].text).toBe('quiero');
      expect(spoken[2].voice).toBeNull();
      expect(spoken[2].lang).toBe('es-MX');

      // Finish utterance
      mockSynth.speaking = false;
      spoken[2].onend?.();
      await Promise.resolve();
      await Promise.resolve();
      expect(isSpeaking.value).toBe(false);

      // 5. 'not-allowed' queues gesture retry and flushes cleanly on pointerup/click
      engine.speak('agua', {
        engine: 'browser',
        voiceId: '',
        locale: 'es',
        rate: 1,
        pitch: 1,
        exceptions: [],
      });
      expect(spoken).toHaveLength(4);
      mockSynth.speaking = false;
      spoken[3].onerror?.({ error: 'not-allowed' });
      await Promise.resolve();
      engine.flushPendingGestureRetry();
      vi.advanceTimersByTime(60);
      expect(spoken).toHaveLength(5);
      expect(spoken[4].text).toBe('agua');

      // 6. deferUntilTouchEnd defers mobile pointerdown speech until touchend/click flush
      mockSynth.speaking = false;
      spoken[4].onend?.();
      await Promise.resolve();
      await Promise.resolve();
      engine.speak('hola', {
        engine: 'browser',
        voiceId: '',
        locale: 'es',
        rate: 1,
        pitch: 1,
        exceptions: [],
        deferUntilTouchEnd: true,
      });
      expect(spoken).toHaveLength(5); // Not dispatched during touch pointerdown
      engine.flushPendingGestureRetry(); // Dispatched synchronously on touchend/click
      expect(spoken).toHaveLength(6);
      expect(spoken[5].text).toBe('hola');

      engine.stop();
    } finally {
      vi.useRealTimers();
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true });
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { value: origUtter, configurable: true });
    }
  });
});
