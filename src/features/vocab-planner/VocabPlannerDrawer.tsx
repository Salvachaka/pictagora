import { useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import { activePageSet, updateActivePageSet } from '../../state/appStore';

export default function VocabPlannerDrawer({ onClose }: { onClose: () => void }) {
  const ps = activePageSet.value;
  const activeList = ps.vocabLists.find((l) => l.id === ps.activeVocabListId) ?? ps.vocabLists[0] ?? null;

  const [newName, setNewName] = useState('');
  const [wordsText, setWordsText] = useState(activeList ? activeList.words.join(', ') : '');

  const handleSelectList = async (listId: string) => {
    const found = ps.vocabLists.find((l) => l.id === listId);
    setWordsText(found ? found.words.join(', ') : '');
    await updateActivePageSet((cur) => ({
      ...cur,
      activeVocabListId: listId || null,
      vocabPlannerEnabled: Boolean(listId),
    }));
  };

  const handleCreateList = async () => {
    if (!newName.trim()) return;
    const id = `vl-${Date.now()}`;
    const words = wordsText
      .split(/[,\n]/)
      .map((w) => w.trim())
      .filter(Boolean);
    await updateActivePageSet((cur) => ({
      ...cur,
      vocabLists: [...cur.vocabLists, { id, name: newName.trim(), words, updatedAt: Date.now() }],
      activeVocabListId: id,
      vocabPlannerEnabled: true,
    }));
    setNewName('');
  };

  const handleSaveWords = async () => {
    if (!activeList) return;
    const words = wordsText
      .split(/[,\n]/)
      .map((w) => w.trim())
      .filter(Boolean);
    await updateActivePageSet((cur) => ({
      ...cur,
      vocabLists: cur.vocabLists.map((l) =>
        l.id === activeList.id ? { ...l, words, updatedAt: Date.now() } : l,
      ),
    }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('vocabPlanner.title')}
      class="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-[var(--ink-primary)] shadow-2xl"
    >
      <div class="flex items-start justify-between gap-2">
        <div>
          <h2 class="text-base font-bold">{t('vocabPlanner.title')}</h2>
          <p class="mt-1 text-xs text-[var(--ink-muted)]">{t('vocabPlanner.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
        >
          {t('app.close')}
        </button>
      </div>

      <div class="mt-4 space-y-3 text-sm">
        <label class="inline-flex items-center gap-2 font-bold">
          <input
            type="checkbox"
            checked={ps.vocabPlannerEnabled}
            onChange={(e) =>
              void updateActivePageSet((cur) => ({
                ...cur,
                vocabPlannerEnabled: (e.target as HTMLInputElement).checked,
                activeVocabListId: cur.activeVocabListId ?? cur.vocabLists[0]?.id ?? null,
              }))
            }
          />
          <span>{t('vocabPlanner.enabledLabel')}</span>
        </label>

        <label class="block">
          <span class="mb-1 block text-xs font-bold">{t('vocabPlanner.activeList')}</span>
          <select
            value={ps.activeVocabListId ?? ''}
            onChange={(e) => void handleSelectList((e.target as HTMLSelectElement).value)}
            class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
          >
            <option value="">{t('vocabPlanner.noList')}</option>
            {ps.vocabLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.words.length})
              </option>
            ))}
          </select>
        </label>

        <label class="block">
          <span class="mb-1 block text-xs font-bold">{t('vocabPlanner.wordsLabel')}</span>
          <textarea
            rows={4}
            value={wordsText}
            onInput={(e) => setWordsText((e.target as HTMLTextAreaElement).value)}
            class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs"
          />
        </label>

        {activeList && (
          <button
            type="button"
            onClick={() => void handleSaveWords()}
            class="rounded-xl bg-[var(--accent-speak)] px-4 py-2 text-xs font-bold text-slate-950"
          >
            {t('vocabPlanner.saveList')}
          </button>
        )}

        <div class="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
          <input
            type="text"
            value={newName}
            onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
            placeholder={t('vocabPlanner.listNamePlaceholder')}
            class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => void handleCreateList()}
            class="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
          >
            {t('vocabPlanner.createList')}
          </button>
        </div>
      </div>
    </div>
  );
}
