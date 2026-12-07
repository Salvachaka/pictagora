import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { t } from '../../core/i18n';
import { playAudioCue, unlockAudioOnFirstGesture } from '../../core/speech/audioCues';
import {
  activateElement,
  activeModalSignal,
  activePageSet,
  activeProfile,
  dwellStateSignal,
  dwellTracker,
  editModeSignal,
  initializeStore,
  pwaPromptSignal,
  scanController,
  scanStateSignal,
  speakText,
  startScanningNow,
  stopAllAudioAndScan,
  syncScannerWithCurrentPage,
  toastSignal,
} from '../../state/appStore';
import { BoardGrid } from './BoardGrid';
import { MessageBar } from './MessageBar';
import { ToolBar } from './ToolBar';

interface LazyModalProps {
  onClose: () => void;
}

export function Shell() {
  const [LazyComponent, setLazyComponent] = useState<ComponentType<LazyModalProps> | null>(null);
  const [pinTarget, setPinTarget] = useState<'editor' | 'account' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  const activeModal = activeModalSignal.value;
  const settings = activeProfile.value.settings;
  const toast = toastSignal.value;
  const pwa = pwaPromptSignal.value;
  const scanState = scanStateSignal.value;

  useEffect(() => {
    void initializeStore();
    const unlock = () => unlockAudioOnFirstGesture();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  // Dynamically load secondary feature chunks on demand (protects initial entry budget)
  useEffect(() => {
    let cancelled = false;
    setLazyComponent(null);
    if (!activeModal) {
      syncScannerWithCurrentPage();
      return;
    }

    const load = async () => {
      let mod: { default: ComponentType<LazyModalProps> };
      switch (activeModal) {
        case 'editor':
          mod = await import('../editor/EditorPanel');
          break;
        case 'account':
          mod = await import('../account/AccountModal');
          break;
        case 'supports':
          mod = await import('../supports/VisualSupportsModal');
          break;
        case 'search':
          mod = await import('../search/WordFinderModal');
          break;
        case 'vocab':
          mod = await import('../vocab-planner/VocabPlannerDrawer');
          break;
        case 'analytics':
          mod = await import('../analytics/UsageTrackerModal');
          break;
      }
      if (!cancelled) {
        setLazyComponent(() => mod.default);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeModal]);

  // Scanning timer loop & keyboard switches (Space / Enter / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopAllAudioAndScan();
        if (activeModalSignal.value) {
          activeModalSignal.value = null;
        }
        return;
      }

      if (activeModalSignal.value || editModeSignal.value) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!scanStateSignal.value.active) {
          startScanningNow();
          return;
        }
        if (scanStateSignal.value.paused) {
          scanStateSignal.value = scanController.resume();
          return;
        }
        const { activatedElementId, state } = scanController.select();
        scanStateSignal.value = state;
        if (activatedElementId) {
          const el = activePageSet.value.elements[activatedElementId];
          if (el) activateElement(el, true);
        } else if (activeProfile.value.settings.scanAuditoryCue) {
          playAudioCue('cue');
        }
      } else if (e.key === 'Enter' && scanStateSignal.value.active) {
        e.preventDefault();
        const next = scanController.step();
        scanStateSignal.value = next;
        if (activeProfile.value.settings.scanAuditoryCue) {
          playAudioCue('cue');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-scan interval when scanning access method is active
  useEffect(() => {
    if (settings.accessMethod !== 'scanning' || activeModal || editModeSignal.value) return;
    const timer = setInterval(() => {
      if (scanStateSignal.value.active && !scanStateSignal.value.paused) {
        const next = scanController.step();
        scanStateSignal.value = next;
        if (settings.scanAuditoryCue) {
          playAudioCue('cue');
          if (next.phase === 'group' && next.activeGroupLabel) {
            speakText(next.activeGroupLabel, true);
          }
        }
      }
    }, Math.max(400, settings.scanIntervalMs));
    return () => clearInterval(timer);
  }, [settings.accessMethod, settings.scanIntervalMs, settings.scanAuditoryCue, activeModal]);

  // Dwell polling when mouse_dwell is active
  useEffect(() => {
    if (settings.accessMethod !== 'mouse_dwell' || activeModal || editModeSignal.value) return;
    const timer = setInterval(() => {
      const result = dwellTracker.tick();
      dwellStateSignal.value = { targetId: result.targetId, progress: result.progress };
      if (result.triggered && result.targetId) {
        const el = activePageSet.value.elements[result.targetId];
        if (el) activateElement(el, true);
        dwellStateSignal.value = { targetId: null, progress: 0 };
      }
    }, 50);
    return () => clearInterval(timer);
  }, [settings.accessMethod, activeModal]);

  const requestProtectedAction = (target: 'editor' | 'account') => {
    if (settings.editorPin && !editModeSignal.value) {
      setPinTarget(target);
      setPinInput('');
      setPinError(false);
      return;
    }
    if (target === 'editor') {
      editModeSignal.value = true;
      activeModalSignal.value = 'editor';
    } else {
      activeModalSignal.value = 'account';
    }
  };

  const handlePinSubmit = (e: Event) => {
    e.preventDefault();
    if (pinInput === settings.editorPin) {
      const target = pinTarget;
      setPinTarget(null);
      setPinInput('');
      setPinError(false);
      if (target === 'editor') {
        editModeSignal.value = true;
        activeModalSignal.value = 'editor';
      } else if (target === 'account') {
        activeModalSignal.value = 'account';
      }
    } else {
      setPinError(true);
    }
  };

  const toolbarLocation = settings.toolbarLocation;
  const mainLayoutClass =
    toolbarLocation === 'bottom'
      ? 'flex-col'
      : toolbarLocation === 'right'
        ? 'flex-col-reverse sm:flex-row-reverse'
        : 'flex-col-reverse sm:flex-row';

  return (
    <div class="pictagora-shell flex flex-col">
      <MessageBar />

      <div class={`flex min-h-0 flex-1 ${mainLayoutClass}`}>
        <ToolBar
          onRequestEdit={() => requestProtectedAction('editor')}
          onRequestAccount={() => requestProtectedAction('account')}
        />
        <main class="flex min-h-0 min-w-0 flex-1 flex-col">
          <BoardGrid />
        </main>
      </div>

      {/* Scanning controls floating pill when active */}
      {scanState.active && (
        <div class="no-print fixed right-3 bottom-16 z-30 flex items-center gap-1.5 rounded-full border border-blue-500 bg-slate-900/95 px-3 py-1.5 text-xs font-bold text-white shadow-lg sm:bottom-3">
          <button
            type="button"
            onClick={() => {
              scanStateSignal.value = scanState.paused
                ? scanController.resume()
                : scanController.pause();
            }}
            class="rounded-full bg-blue-600 px-2.5 py-1"
          >
            {scanState.paused ? t('communicator.scanResume') : t('communicator.scanPause')}
          </button>
          <button
            type="button"
            onClick={() => {
              const { activatedElementId, state } = scanController.select();
              scanStateSignal.value = state;
              if (activatedElementId) {
                const el = activePageSet.value.elements[activatedElementId];
                if (el) activateElement(el, true);
              }
            }}
            class="rounded-full bg-teal-500 px-2.5 py-1 text-slate-950"
          >
            {t('communicator.scanSelect')}
          </button>
        </div>
      )}

      {/* PIN lock dialog */}
      {pinTarget && (
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handlePinSubmit}
            class="w-full max-w-xs rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
          >
            <h2 class="text-lg font-bold">{t('editor.pinTitle')}</h2>
            <p class="mt-1 text-sm text-[var(--ink-muted)]">{t('editor.pinPrompt')}</p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onInput={(e) => {
                setPinInput((e.target as HTMLInputElement).value);
                setPinError(false);
              }}
              placeholder={t('editor.pinPlaceholder')}
              aria-label={t('editor.pinPlaceholder')}
              class="mt-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-center text-lg tracking-widest"
              autoFocus
            />
            {pinError && <p class="mt-2 text-xs font-semibold text-red-600">{t('editor.pinWrong')}</p>}
            <div class="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinTarget(null)}
                class="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-sm font-semibold"
              >
                {t('app.cancel')}
              </button>
              <button
                type="submit"
                class="rounded-xl bg-[var(--accent-speak)] px-4 py-1.5 text-sm font-bold text-slate-950"
              >
                {t('editor.pinUnlock')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lazy-loaded feature modal */}
      {activeModal && (
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-2 sm:p-4">
          {LazyComponent ? (
            <LazyComponent
              onClose={() => {
                activeModalSignal.value = null;
              }}
            />
          ) : (
            <div class="rounded-2xl bg-[var(--bg-surface)] px-5 py-4 text-sm font-semibold shadow-xl">
              {t('app.loadingModule')}
            </div>
          )}
        </div>
      )}

      {/* Non-disruptive PWA prompt */}
      {(pwa.offlineReady || pwa.needRefresh) && (
        <div class="no-print fixed top-3 right-3 z-50 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xl">
          <span>{pwa.needRefresh ? t('app.updateAvailable') : t('app.offlineReady')}</span>
          {pwa.needRefresh && pwa.applyUpdate && (
            <button
              type="button"
              onClick={() => pwa.applyUpdate?.()}
              class="rounded-lg bg-teal-400 px-2.5 py-1 font-bold text-slate-950"
            >
              {t('app.reloadNow')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              pwaPromptSignal.value = { offlineReady: false, needRefresh: false };
            }}
            class="rounded-lg bg-slate-700 px-2 py-1"
          >
            {t('app.dismiss')}
          </button>
        </div>
      )}

      {/* Subtle feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          class="no-print fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xl sm:bottom-4"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
