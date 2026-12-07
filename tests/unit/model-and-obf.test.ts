import { describe, expect, it } from 'vitest';
import {
  createNavigationState,
  executeElementCommands,
  findWordPaths,
  resolvePageLayout,
} from '../../src/core/model/commandEngine';
import { exportPageSetToObz, importObzToPageSet } from '../../src/core/model/obfAdapter';
import { createCoreEsPageSet } from '../../src/data/presets/es';

describe('AAC Model, PageLayouts, VisitMode & OBF/OBZ roundtrip', () => {
  it('preserves cells, roles, commands and multi-layout placements across .obz roundtrip', () => {
    const original = createCoreEsPageSet();
    // Mark one placement hidden to verify progressive disclosure preservation
    original.pages['page-home'].layouts['4x4'].placements[0].visible = false;

    const zipBytes = exportPageSetToObz(original);
    expect(zipBytes.byteLength).toBeGreaterThan(100);

    const restored = importObzToPageSet(zipBytes);
    expect(restored.homePageId).toBe(original.homePageId);
    expect(Object.keys(restored.pages).sort()).toEqual(Object.keys(original.pages).sort());

    const homeLayout4x4 = resolvePageLayout(restored.pages['page-home'], '4x4');
    const homeLayout6x6 = resolvePageLayout(restored.pages['page-home'], '6x6');
    expect(homeLayout4x4.cols).toBe(4);
    expect(homeLayout6x6.cols).toBe(6);
    expect(homeLayout4x4.placements[0].visible).toBe(false);

    const foodLink = restored.elements['nav-comida'];
    expect(foodLink.role).toBe('navigation');
    expect(foodLink.commands[0]).toEqual({ type: 'link', pageId: 'page-food', isVisit: true });
  });

  it('handles VisitMode auto-return, extend_visit, and cancel_visit accurately', () => {
    const ps = createCoreEsPageSet();
    let nav = createNavigationState(ps);

    // 1. Navigate to food via Visit link
    const visitStep = executeElementCommands(ps, nav, ps.elements['nav-comida']);
    nav = visitStep.nav;
    expect(nav.currentPageId).toBe('page-food');
    expect(nav.visit.active).toBe(true);
    expect(nav.visit.returnPageId).toBe('page-home');

    // 2. Tap 'agua' -> should append & auto-return to page-home
    const pickWater = executeElementCommands(ps, nav, ps.elements['food-agua']);
    expect(pickWater.effects.appendTokens[0].text).toBe('agua');
    expect(pickWater.nav.currentPageId).toBe('page-home');
    expect(pickWater.nav.visit.active).toBe(false);

    // 3. Re-enter food and trigger extend_visit -> stays on page-food after tapping 'pan'
    nav = executeElementCommands(ps, pickWater.nav, ps.elements['nav-comida']).nav;
    nav = executeElementCommands(ps, nav, ps.elements['sys-stay']).nav;
    expect(nav.visit.extended).toBe(true);

    const pickBread = executeElementCommands(ps, nav, ps.elements['food-pan']);
    expect(pickBread.nav.currentPageId).toBe('page-food');

    // 4. Cancel visit clears visit state
    const canceled = executeElementCommands(ps, pickBread.nav, {
      id: 'tmp-cancel',
      elementType: 'button',
      label: 'cancel',
      role: 'custom',
      commands: [{ type: 'cancel_visit' }],
    });
    expect(canceled.nav.visit.active).toBe(false);
  });

  it('finds nested word paths via BFS and respects includeHidden option', () => {
    const ps = createCoreEsPageSet();
    // Hide 'fruta' on page-food
    const frutaPlacement = ps.pages['page-food'].layouts['4x4'].placements.find(
      (p) => p.elementId === 'food-fruta',
    );
    expect(frutaPlacement).toBeDefined();
    frutaPlacement!.visible = false;

    const withHidden = findWordPaths(ps, 'page-home', 'fruta', { includeHidden: true });
    expect(withHidden.length).toBeGreaterThan(0);
    expect(withHidden[0].steps.map((s) => s.elementId)).toEqual(['nav-comida', 'food-fruta']);
    expect(withHidden[0].includesHidden).toBe(true);

    const withoutHidden = findWordPaths(ps, 'page-home', 'fruta', { includeHidden: false });
    expect(withoutHidden.length).toBe(0);
  });
});
