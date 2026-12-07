import { useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import {
  activeModalSignal,
  activePageSet,
  activeProfile,
  authSessionSignal,
  editModeSignal,
  keyboardOpenSignal,
  navigateToPage,
  navSignal,
  supportTabSignal,
  updateSettings,
} from '../../state/appStore';

interface ToolBarProps {
  onRequestEdit: () => void;
  onRequestAccount: () => void;
}

export function ToolBar({ onRequestEdit, onRequestAccount }: ToolBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const ps = activePageSet.value;
  const settings = activeProfile.value.settings;
  const currentPageId = navSignal.value.currentPageId;
  const isEditing = editModeSignal.value;
  const isSignedIn = Boolean(authSessionSignal.value);

  const isBottom = settings.toolbarLocation === 'bottom';

  const navButtons = [
    {
      id: 'home',
      label: t('communicator.toolbarHome'),
      active: currentPageId === ps.homePageId,
      onClick: () => navigateToPage(ps.homePageId, false),
      icon: (
        <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z" />
      ),
    },
    ...(ps.topicsPageId
      ? [
          {
            id: 'topics',
            label: t('communicator.toolbarTopics'),
            active: currentPageId === ps.topicsPageId,
            onClick: () => navigateToPage(ps.topicsPageId!, false),
            icon: <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />,
          },
        ]
      : []),
    ...(ps.quickFiresPageId
      ? [
          {
            id: 'quick',
            label: t('communicator.toolbarQuick'),
            active: currentPageId === ps.quickFiresPageId,
            onClick: () => navigateToPage(ps.quickFiresPageId!, false),
            icon: <path d="M21 12a8 8 0 0 1-8 8H6l-3 2 1-4a8 8 0 1 1 17-6Z" />,
          },
        ]
      : []),
    {
      id: 'keyboard',
      label: t('communicator.toolbarKeyboard'),
      active: keyboardOpenSignal.value,
      onClick: () => {
        keyboardOpenSignal.value = !keyboardOpenSignal.value;
      },
      icon: (
        <path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm4 3h.01M10 10h.01M13 10h.01M16 10h.01M7 14h10" />
      ),
    },
    {
      id: 'supports',
      label: t('communicator.toolbarSupports'),
      active: activeModalSignal.value === 'supports',
      onClick: () => {
        supportTabSignal.value = 'first_then';
        activeModalSignal.value = 'supports';
      },
      icon: <path d="M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" />,
    },
  ];

  const railDirection = isBottom
    ? 'flex-row justify-around border-t border-slate-700 px-1 py-1'
    : 'flex-row justify-around border-t border-slate-700 px-1 py-1 sm:w-[5.25rem] sm:flex-col sm:justify-between sm:border-t-0 sm:border-r sm:px-1.5 sm:py-2';

  return (
    <nav
      aria-label={t('app.name')}
      class={`no-print relative flex shrink-0 bg-[var(--bg-rail)] text-[var(--ink-on-rail)] ${railDirection}`}
    >
      <div class={`flex min-w-0 gap-1 ${isBottom ? 'flex-row' : 'flex-row sm:flex-col'}`}>
        {navButtons.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={btn.onClick}
            aria-label={btn.label}
            aria-pressed={btn.active}
            class={`flex flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight transition-colors ${
              btn.active
                ? 'bg-[var(--accent-speak)] text-slate-950'
                : 'hover:bg-[var(--bg-rail-hover)]'
            }`}
          >
            <svg viewBox="0 0 24 24" class="mb-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              {btn.icon}
            </svg>
            <span class="max-w-[4.5rem] truncate">{btn.label}</span>
          </button>
        ))}
      </div>

      {/* Utility actions: Edit, Account, More (Search/Vocab/Whiteboard/Contrast/Analytics/Print) */}
      <div class={`flex shrink-0 gap-1 ${isBottom ? 'flex-row' : 'flex-row sm:flex-col'}`}>
        <button
          type="button"
          onClick={onRequestEdit}
          aria-label={t('communicator.toolbarEdit')}
          aria-pressed={isEditing}
          class={`flex flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight ${
            isEditing ? 'bg-amber-400 text-slate-950' : 'hover:bg-[var(--bg-rail-hover)]'
          }`}
        >
          <svg viewBox="0 0 24 24" class="mb-0.5 h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
          </svg>
          <span class="max-w-[4.5rem] truncate">{t('communicator.toolbarEdit')}</span>
        </button>

        <button
          type="button"
          onClick={onRequestAccount}
          aria-label={t('communicator.toolbarAccount')}
          class="relative flex flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight hover:bg-[var(--bg-rail-hover)]"
        >
          {isSignedIn && (
            <span class="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          )}
          <svg viewBox="0 0 24 24" class="mb-0.5 h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
          </svg>
          <span class="max-w-[4.5rem] truncate">{t('communicator.toolbarAccount')}</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-label={t('communicator.toolbarMore')}
          aria-expanded={moreOpen}
          class="flex flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight hover:bg-[var(--bg-rail-hover)]"
        >
          <svg viewBox="0 0 24 24" class="mb-0.5 h-5 w-5" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="19" cy="12" r="2" />
          </svg>
          <span class="max-w-[4.5rem] truncate">{t('communicator.toolbarMore')}</span>
        </button>
      </div>

      {moreOpen && (
        <div
          class="fixed right-2 bottom-16 z-40 w-56 rounded-2xl border border-slate-600 bg-slate-900 p-2 text-slate-100 shadow-2xl sm:bottom-3 sm:left-[5.6rem] sm:right-auto"
          role="menu"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              activeModalSignal.value = 'search';
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{t('communicator.toolbarSearch')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              activeModalSignal.value = 'vocab';
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{t('communicator.toolbarVocab')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              supportTabSignal.value = 'whiteboard';
              activeModalSignal.value = 'supports';
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{t('communicator.toolbarWhiteboard')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              activeModalSignal.value = 'analytics';
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{t('communicator.toolbarAnalytics')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              void updateSettings({ highContrast: !settings.highContrast });
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{t('communicator.highContrastToggle')}</span>
            <span class="text-xs text-teal-400">{settings.highContrast ? t('app.yes') : t('app.no')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              void updateSettings({ modelingMode: !settings.modelingMode });
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{settings.modelingMode ? t('communicator.modelingModeOn') : t('communicator.modelingModeOff')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoreOpen(false);
              window.print();
            }}
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-slate-800"
          >
            <span>{t('communicator.toolbarPrint')}</span>
          </button>
        </div>
      )}
    </nav>
  );
}
