import { useEffect, useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import type { UsageRecord } from '../../core/model/types';
import { listUsageRecords } from '../../core/storage/db';
import { activeProfile } from '../../state/appStore';

export default function UsageTrackerModal({ onClose }: { onClose: () => void }) {
  const [records, setRecords] = useState<UsageRecord[]>([]);
  const profile = activeProfile.value;

  useEffect(() => {
    void listUsageRecords(profile.id).then((rows) => setRecords(rows));
  }, [profile.id]);

  const modelingCount = records.filter((r) => r.modeling).length;
  const userCount = records.length - modelingCount;

  const counts = new Map<string, number>();
  for (const r of records) {
    counts.set(r.label, (counts.get(r.label) ?? 0) + 1);
  }
  const topWords = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const exportCsv = () => {
    const header = 'timestamp,label,modeling,access_method\n';
    const lines = records
      .map(
        (r) =>
          `${new Date(r.timestamp).toISOString()},"${r.label.replace(/"/g, '""')}",${r.modeling ? '1' : '0'},${r.accessMethod}`,
      )
      .join('\n');
    const blob = new Blob([header + lines], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pictagora-actividad-${profile.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('analytics.title')}
      class="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-[var(--ink-primary)] shadow-2xl"
    >
      <div class="flex items-start justify-between gap-2">
        <div>
          <h2 class="text-base font-bold">{t('analytics.title')}</h2>
          <p class="mt-1 text-xs text-[var(--ink-muted)]">{t('analytics.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
        >
          {t('app.close')}
        </button>
      </div>

      <div class="mt-4 grid grid-cols-3 gap-2 text-center">
        <div class="rounded-xl bg-[var(--bg-canvas)] p-3">
          <p class="text-xl font-extrabold">{records.length}</p>
          <p class="text-[11px] font-semibold text-[var(--ink-muted)]">{t('analytics.totalActivations')}</p>
        </div>
        <div class="rounded-xl bg-[var(--bg-canvas)] p-3">
          <p class="text-xl font-extrabold text-teal-600">{userCount}</p>
          <p class="text-[11px] font-semibold text-[var(--ink-muted)]">{t('analytics.userUses')}</p>
        </div>
        <div class="rounded-xl bg-[var(--bg-canvas)] p-3">
          <p class="text-xl font-extrabold text-amber-600">{modelingCount}</p>
          <p class="text-[11px] font-semibold text-[var(--ink-muted)]">{t('analytics.modelingUses')}</p>
        </div>
      </div>

      <div class="mt-4">
        <h3 class="mb-2 text-xs font-bold">{t('analytics.topWords')}</h3>
        {topWords.length === 0 ? (
          <p class="text-xs text-[var(--ink-muted)]">{t('analytics.noData')}</p>
        ) : (
          <ul class="space-y-1.5">
            {topWords.map(([word, count]) => (
              <li
                key={word}
                class="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold"
              >
                <span>{word}</span>
                <span class="rounded bg-slate-900 px-2 py-0.5 text-white">{count}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div class="mt-4 flex justify-end">
        <button
          type="button"
          disabled={records.length === 0}
          onClick={exportCsv}
          class="rounded-xl bg-[var(--accent-speak)] px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
        >
          {t('analytics.exportCsv')}
        </button>
      </div>
    </div>
  );
}
