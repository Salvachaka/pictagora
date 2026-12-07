import { useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import { findWordPaths } from '../../core/model/commandEngine';
import {
  activePageSet,
  guidedSearchSignal,
  navigateToPage,
  navSignal,
} from '../../state/appStore';

export default function WordFinderModal({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [includeHidden, setIncludeHidden] = useState(true);

  const ps = activePageSet.value;
  const results = findWordPaths(ps, navSignal.value.currentPageId, query, {
    includeHidden,
    maxResults: 20,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('search.title')}
      class="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl"
    >
      <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 class="text-base font-bold">{t('search.title')}</h2>
        <button
          type="button"
          onClick={onClose}
          class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
        >
          {t('app.close')}
        </button>
      </div>

      <div class="space-y-2 border-b border-[var(--border-subtle)] p-4">
        <input
          type="text"
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          placeholder={t('search.placeholder')}
          aria-label={t('search.placeholder')}
          class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
          autoFocus
        />
        <label class="inline-flex items-center gap-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={includeHidden}
            onChange={(e) => setIncludeHidden((e.target as HTMLInputElement).checked)}
          />
          <span>{t('search.showHidden')}</span>
        </label>
      </div>

      <div class="flex-1 overflow-y-auto p-4">
        {query.trim() && results.length === 0 ? (
          <p class="text-sm text-[var(--ink-muted)]">{t('search.noResults')}</p>
        ) : (
          <ul class="space-y-2">
            {results.map((res) => (
              <li
                key={`${res.pageId}-${res.targetElementId}`}
                class="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold">{res.label}</p>
                  <p class="truncate text-xs text-[var(--ink-muted)]">
                    {res.steps.length <= 1
                      ? t('search.directHere')
                      : t('search.pathSteps', {
                          steps: res.steps.map((s) => s.label).join(' → '),
                        })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    guidedSearchSignal.value = res;
                    const firstStep = res.steps[0];
                    if (firstStep && firstStep.pageId !== navSignal.value.currentPageId) {
                      navigateToPage(firstStep.pageId, false);
                    }
                    onClose();
                  }}
                  class="shrink-0 rounded-xl bg-[var(--accent-speak)] px-3 py-1.5 text-xs font-bold text-slate-950"
                >
                  {t('search.guideButton')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
