import { describe, expect, it } from 'vitest';
import {
  AuditoryTouchTracker,
  DwellTracker,
  ScanController,
} from '../../src/core/access/accessController';
import { buildAudioCacheKey, NeuralAudioCache } from '../../src/core/speech/audioCache';
import { applyPronunciationExceptions } from '../../src/core/speech/pronunciation';
import { SpeechEngine } from '../../src/core/speech/speechEngine';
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
});
