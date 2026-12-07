import type { PageLayout, ScanGroup, ScanPattern } from '../model/types';

export interface ScanPosition {
  col: number;
  row: number;
  elementId: string;
}

export interface ScanState {
  active: boolean;
  paused: boolean;
  pattern: ScanPattern;
  phase: 'group' | 'item';
  groupIndex: number;
  itemIndex: number;
  highlightedPositions: ScanPosition[];
  activeGroupLabel?: string;
  activeGroupColor?: string;
}

interface ScanBucket {
  id: string;
  label?: string;
  color?: string;
  stayInside: boolean;
  items: ScanPosition[];
}

export function buildScanBuckets(
  layout: PageLayout,
  pattern: ScanPattern,
  isVisible: (elementId: string) => boolean = () => true,
): ScanBucket[] {
  const visibleMap = new Map<string, ScanPosition>();
  for (const p of layout.placements) {
    if (!p.visible || !isVisible(p.elementId)) continue;
    visibleMap.set(`${p.col},${p.row}`, {
      col: p.col,
      row: p.row,
      elementId: p.elementId,
    });
  }

  if (pattern === 'linear') {
    const items: ScanPosition[] = [];
    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        const pos = visibleMap.get(`${c},${r}`);
        if (pos) items.push(pos);
      }
    }
    return items.length > 0 ? [{ id: 'linear-all', stayInside: false, items }] : [];
  }

  if (pattern === 'scan_groups' && layout.scanGroups.length > 0) {
    const sortedGroups: ScanGroup[] = [...layout.scanGroups].sort(
      (a, b) => a.scanOrder - b.scanOrder,
    );
    const buckets: ScanBucket[] = [];
    for (const g of sortedGroups) {
      const items: ScanPosition[] = [];
      for (const pos of g.positions) {
        const found = visibleMap.get(`${pos.col},${pos.row}`);
        if (found) items.push(found);
      }
      if (items.length > 0) {
        buckets.push({
          id: g.id,
          label: g.audioCue || g.name,
          color: g.color,
          stayInside: g.stayInside,
          items,
        });
      }
    }
    if (buckets.length > 0) return buckets;
  }

  // Default: row_col scanning
  const buckets: ScanBucket[] = [];
  for (let r = 0; r < layout.rows; r++) {
    const items: ScanPosition[] = [];
    for (let c = 0; c < layout.cols; c++) {
      const pos = visibleMap.get(`${c},${r}`);
      if (pos) items.push(pos);
    }
    if (items.length > 0) {
      buckets.push({
        id: `row-${r}`,
        label: `Fila ${r + 1}`,
        stayInside: false,
        items,
      });
    }
  }
  return buckets;
}

export class ScanController {
  private buckets: ScanBucket[] = [];
  private pattern: ScanPattern = 'row_col';
  private phase: 'group' | 'item' = 'group';
  private groupIndex = 0;
  private itemIndex = 0;
  private active = false;
  private paused = false;

  configure(
    layout: PageLayout,
    pattern: ScanPattern,
    isVisible?: (elementId: string) => boolean,
  ): ScanState {
    this.pattern = pattern;
    this.buckets = buildScanBuckets(layout, pattern, isVisible);
    this.groupIndex = 0;
    this.itemIndex = 0;
    this.phase = pattern === 'linear' ? 'item' : 'group';
    return this.getState();
  }

  start(): ScanState {
    this.active = true;
    this.paused = false;
    this.groupIndex = 0;
    this.itemIndex = 0;
    this.phase = this.pattern === 'linear' ? 'item' : 'group';
    return this.getState();
  }

  pause(): ScanState {
    this.paused = true;
    return this.getState();
  }

  resume(): ScanState {
    if (this.active) this.paused = false;
    return this.getState();
  }

  stop(): ScanState {
    this.active = false;
    this.paused = false;
    return this.getState();
  }

  step(): ScanState {
    if (!this.active || this.paused || this.buckets.length === 0) {
      return this.getState();
    }

    if (this.phase === 'group') {
      this.groupIndex = (this.groupIndex + 1) % this.buckets.length;
    } else {
      const bucket = this.buckets[this.groupIndex];
      if (!bucket || bucket.items.length === 0) {
        this.phase = 'group';
        return this.getState();
      }
      this.itemIndex = (this.itemIndex + 1) % bucket.items.length;
    }

    return this.getState();
  }

  select(): { activatedElementId: string | null; state: ScanState } {
    if (!this.active || this.paused || this.buckets.length === 0) {
      return { activatedElementId: null, state: this.getState() };
    }

    const bucket = this.buckets[this.groupIndex];
    if (!bucket || bucket.items.length === 0) {
      return { activatedElementId: null, state: this.getState() };
    }

    if (this.phase === 'group') {
      if (bucket.items.length === 1) {
        const chosen = bucket.items[0].elementId;
        if (!bucket.stayInside) {
          this.groupIndex = 0;
        }
        return { activatedElementId: chosen, state: this.getState() };
      }
      this.phase = 'item';
      this.itemIndex = 0;
      return { activatedElementId: null, state: this.getState() };
    }

    const chosen = bucket.items[this.itemIndex]?.elementId ?? null;
    if (this.pattern !== 'linear' && !bucket.stayInside) {
      this.phase = 'group';
      this.groupIndex = 0;
      this.itemIndex = 0;
    } else if (bucket.stayInside) {
      this.itemIndex = 0;
    }
    return { activatedElementId: chosen, state: this.getState() };
  }

  getState(): ScanState {
    if (!this.active || this.buckets.length === 0) {
      return {
        active: this.active,
        paused: this.paused,
        pattern: this.pattern,
        phase: this.phase,
        groupIndex: this.groupIndex,
        itemIndex: this.itemIndex,
        highlightedPositions: [],
      };
    }

    const bucket = this.buckets[this.groupIndex];
    if (!bucket) {
      return {
        active: this.active,
        paused: this.paused,
        pattern: this.pattern,
        phase: this.phase,
        groupIndex: 0,
        itemIndex: 0,
        highlightedPositions: [],
      };
    }

    const highlightedPositions =
      this.phase === 'group'
        ? bucket.items
        : bucket.items[this.itemIndex]
          ? [bucket.items[this.itemIndex]]
          : [];

    return {
      active: this.active,
      paused: this.paused,
      pattern: this.pattern,
      phase: this.phase,
      groupIndex: this.groupIndex,
      itemIndex: this.itemIndex,
      highlightedPositions,
      activeGroupLabel: bucket.label,
      activeGroupColor: bucket.color,
    };
  }
}

export class DwellTracker {
  private targetId: string | null = null;
  private startedAt = 0;
  private durationMs = 900;

  enter(elementId: string, durationMs: number, now = Date.now()): void {
    this.targetId = elementId;
    this.durationMs = Math.max(150, durationMs);
    this.startedAt = now;
  }

  leave(elementId?: string): void {
    if (!elementId || this.targetId === elementId) {
      this.targetId = null;
      this.startedAt = 0;
    }
  }

  tick(now = Date.now()): { targetId: string | null; progress: number; triggered: boolean } {
    if (!this.targetId) {
      return { targetId: null, progress: 0, triggered: false };
    }
    const elapsed = Math.max(0, now - this.startedAt);
    const progress = Math.min(1, elapsed / this.durationMs);
    if (progress >= 1) {
      const triggeredId = this.targetId;
      this.targetId = null;
      this.startedAt = 0;
      return { targetId: triggeredId, progress: 1, triggered: true };
    }
    return { targetId: this.targetId, progress, triggered: false };
  }
}

export class AuditoryTouchTracker {
  private previewedElementId: string | null = null;

  tap(elementId: string): 'preview' | 'activate' {
    if (this.previewedElementId === elementId) {
      this.previewedElementId = null;
      return 'activate';
    }
    this.previewedElementId = elementId;
    return 'preview';
  }

  reset(): void {
    this.previewedElementId = null;
  }

  getPreviewedId(): string | null {
    return this.previewedElementId;
  }
}
