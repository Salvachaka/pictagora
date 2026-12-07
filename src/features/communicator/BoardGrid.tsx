import { t } from '../../core/i18n';
import type { AacElement, ElementPlacement } from '../../core/model/types';
import {
  activateElement,
  activeLayout,
  activeModalSignal,
  activePage,
  activePageSet,
  activeProfile,
  auditoryPreviewIdSignal,
  dwellStateSignal,
  dwellTracker,
  editModeSignal,
  guidedSearchSignal,
  isElementAllowedByVocabPlanner,
  navSignal,
  scanStateSignal,
  selectedCellPosSignal,
  swapSourceSignal,
  updateActivePageSet,
} from '../../state/appStore';
import { SymbolView } from './SymbolView';

let lastGridPointerType = 'mouse';

export function BoardGrid() {
  const page = activePage.value;
  const layout = activeLayout.value;
  const ps = activePageSet.value;
  const settings = activeProfile.value.settings;
  const isEditing = editModeSignal.value;
  const scanState = scanStateSignal.value;
  const dwellState = dwellStateSignal.value;
  const auditoryPreviewId = auditoryPreviewIdSignal.value;
  const guided = guidedSearchSignal.value;
  const nav = navSignal.value;

  if (!page || !layout) {
    return (
      <div class="flex flex-1 items-center justify-center p-4 text-sm text-[var(--ink-muted)]">
        {t('communicator.noPageFound')}
      </div>
    );
  }

  const placementMap = new Map<string, ElementPlacement>();
  for (const p of layout.placements) {
    placementMap.set(`${p.col},${p.row}`, p);
  }

  const scannedCoords = new Set(
    scanState.highlightedPositions.map((pos) => `${pos.col},${pos.row}`),
  );

  // Guided step on current page
  const guidedStep = guided?.steps.find((s) => s.pageId === page.id);

  const handleCellEditClick = async (col: number, row: number, element: AacElement | null) => {
    const swapSrc = swapSourceSignal.value;
    if (swapSrc) {
      if (swapSrc.col !== col || swapSrc.row !== row) {
        await updateActivePageSet((cur) => {
          const curPage = cur.pages[page.id];
          const curLayout = curPage.layouts[layout.dimensionKey];
          const nextPlacements = curLayout.placements.map((pl) => {
            if (pl.col === swapSrc.col && pl.row === swapSrc.row) {
              return { ...pl, col, row };
            }
            if (pl.col === col && pl.row === row) {
              return { ...pl, col: swapSrc.col, row: swapSrc.row };
            }
            return pl;
          });
          return {
            ...cur,
            pages: {
              ...cur.pages,
              [page.id]: {
                ...curPage,
                updatedAt: Date.now(),
                layouts: {
                  ...curPage.layouts,
                  [layout.dimensionKey]: { ...curLayout, placements: nextPlacements },
                },
              },
            },
          };
        });
      }
      swapSourceSignal.value = null;
      return;
    }

    selectedCellPosSignal.value = { col, row, elementId: element?.id ?? null };
    activeModalSignal.value = 'editor';
  };

  const cells = [];
  for (let row = 0; row < layout.rows; row++) {
    for (let col = 0; col < layout.cols; col++) {
      const placement = placementMap.get(`${col},${row}`);
      const element = placement ? ps.elements[placement.elementId] : undefined;
      const validElement = element && !element.deletedAt ? element : null;
      const isHiddenByPlacement = placement ? !placement.visible : false;
      const allowedByVocab = validElement ? isElementAllowedByVocabPlanner(ps, validElement) : true;

      if (!validElement || ((isHiddenByPlacement || !allowedByVocab) && !isEditing)) {
        // Motor-plan invariant: reserve exact spatial slot even when cell is empty/hidden
        cells.push(
          <div
            key={`${col}-${row}`}
            class={
              isEditing
                ? 'flex items-center justify-center rounded-xl border-2 border-dashed border-[var(--border-subtle)] bg-transparent text-xs font-semibold text-[var(--ink-muted)] hover:border-teal-600'
                : 'pointer-events-none rounded-xl border border-transparent'
            }
            onClick={isEditing ? () => void handleCellEditClick(col, row, null) : undefined}
            role={isEditing ? 'button' : undefined}
            aria-label={isEditing ? `${t('communicator.emptySlot')} ${col + 1},${row + 1}` : undefined}
          >
            {isEditing ? '+' : null}
          </div>,
        );
        continue;
      }

      const isScanned = scanState.active && scannedCoords.has(`${col},${row}`);
      const isGuided = guidedStep?.elementId === validElement.id;
      const isPreviewed = auditoryPreviewId === validElement.id;
      const isDwellTarget = dwellState.targetId === validElement.id;
      const isFolder =
        validElement.linkIndicator === 'folder' ||
        validElement.commands.some((c) => c.type === 'link');

      const roleClass = `aac-role-${validElement.role}`;
      const customStyle: Record<string, string> = {};
      if (!settings.highContrast && validElement.backgroundColor) {
        customStyle['--cell-bg'] = validElement.backgroundColor;
      }
      if (!settings.highContrast && validElement.borderColor) {
        customStyle['--cell-border'] = validElement.borderColor;
      }

      const handlePointerDown = (e: PointerEvent) => {
        lastGridPointerType = e.pointerType || 'mouse';
        if (isEditing) return;
        // On touchscreens (iOS Safari / Chrome iOS / Android), pointerdown is NOT a valid
        // user gesture for speechSynthesis.speak(); touch taps always activate inside onClick.
        if (
          lastGridPointerType !== 'touch' &&
          (settings.accessMethod === 'touch_enter' || settings.accessMethod === 'auditory_touch')
        ) {
          activateElement(validElement);
        }
      };

      const handleClick = (e: MouseEvent) => {
        if (isEditing) {
          void handleCellEditClick(col, row, validElement);
          return;
        }
        // Always handle touch taps, keyboard activation (detail === 0), and touch_exit/dwell/scanning inside click
        // so iOS WebKit and Android Chrome ALWAYS receive a valid synchronous click gesture for speechSynthesis.
        if (
          e.detail === 0 ||
          lastGridPointerType === 'touch' ||
          settings.accessMethod === 'touch_exit' ||
          settings.accessMethod === 'mouse_dwell' ||
          settings.accessMethod === 'scanning'
        ) {
          activateElement(validElement);
        }
      };

      const handlePointerEnter = () => {
        if (isEditing || settings.accessMethod !== 'mouse_dwell') return;
        const duration = validElement.accessOverrides?.dwellTimeMs ?? settings.dwellTimeMs;
        dwellTracker.enter(validElement.id, duration);
      };

      const handlePointerLeave = () => {
        if (settings.accessMethod === 'mouse_dwell') {
          dwellTracker.leave(validElement.id);
          dwellStateSignal.value = { targetId: null, progress: 0 };
        }
      };

      cells.push(
        <button
          key={`${col}-${row}`}
          type="button"
          data-cell-id={validElement.id}
          data-col={col}
          data-row={row}
          style={customStyle}
          onPointerDown={handlePointerDown}
          onClick={handleClick}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          aria-label={validElement.label}
          class={`aac-cell ${roleClass} ${isFolder ? 'aac-cell-folder' : ''} ${
            isScanned ? 'aac-cell-scanned' : ''
          } ${isGuided ? 'aac-cell-guided' : ''} ${
            isHiddenByPlacement || !allowedByVocab ? 'opacity-45' : ''
          } ${isPreviewed ? 'ring-3 ring-amber-500' : ''}`}
        >
          {isDwellTarget && dwellState.progress > 0 && (
            <span
              class="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-teal-600"
              style={{ width: `${Math.round(dwellState.progress * 100)}%` }}
            />
          )}
          {validElement.symbol && (
            <SymbolView
              symbol={validElement.symbol}
              className="h-[clamp(1.6rem,6vmin,3.5rem)] w-[clamp(1.6rem,6vmin,3.5rem)] shrink-0"
            />
          )}
          <span class="aac-cell-label">{validElement.label}</span>
          {isEditing && (
            <span class="absolute top-1 left-1 rounded bg-slate-900/80 px-1 text-[10px] font-bold text-white">
              ✎
            </span>
          )}
        </button>,
      );
    }
  }

  return (
    <section class="aac-board-stage flex min-h-0 min-w-0 flex-1 flex-col p-1.5 sm:p-2.5">
      {/* Contextual status strip (Visit Mode / Edit Mode / Guided Search) */}
      {(nav.visit.active || isEditing || guided) && (
        <div class="no-print mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold">
          <div class="flex items-center gap-2">
            {nav.visit.active && (
              <span class="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                <span>{t('communicator.visitModeActive')}: {page.title}</span>
                <button
                  type="button"
                  onClick={() => {
                    navSignal.value = {
                      ...nav,
                      visit: { ...nav.visit, extended: true },
                    };
                  }}
                  class="underline"
                >
                  {t('communicator.extendVisit')}
                </button>
              </span>
            )}
            {guided && (
              <span class="inline-flex items-center gap-2 rounded-full bg-teal-100 px-2.5 py-0.5 text-teal-900">
                <span>{t('search.nextStepHint', { word: guided.label })}</span>
                <button
                  type="button"
                  onClick={() => {
                    guidedSearchSignal.value = null;
                  }}
                  class="underline"
                >
                  {t('search.stopGuide')}
                </button>
              </span>
            )}
            {isEditing && (
              <span class="text-teal-700">
                {swapSourceSignal.value ? t('editor.swapCellActive') : t('editor.selectCellHint')}
              </span>
            )}
          </div>
          {isEditing && (
            <button
              type="button"
              onClick={() => {
                editModeSignal.value = false;
                swapSourceSignal.value = null;
              }}
              class="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white"
            >
              {t('editor.exitEdit')}
            </button>
          )}
        </div>
      )}

      <div
        role="grid"
        aria-label={`${t('communicator.gridLabel')}: ${page.title}`}
        class="grid min-h-0 flex-1 gap-1.5 sm:gap-2"
        style={{
          gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
        }}
      >
        {cells}
      </div>
    </section>
  );
}
