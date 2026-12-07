import type { PronunciationException } from '../model/types';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function applyPronunciationExceptions(
  text: string,
  exceptions: PronunciationException[],
  locale = 'es',
): string {
  let result = text;
  const langPrefix = locale.toLowerCase().split(/[-_]/)[0];

  for (const rule of exceptions) {
    if (!rule.from.trim()) continue;
    const ruleLang = (rule.locale || 'es').toLowerCase().split(/[-_]/)[0];
    if (ruleLang !== '*' && ruleLang !== langPrefix) continue;

    if (rule.isRegex) {
      try {
        const rx = new RegExp(rule.from, 'giu');
        result = result.replace(rx, rule.to);
      } catch {
        // Ignore invalid user regex without breaking speech
      }
    } else {
      const rx = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(rule.from)}(?![\\p{L}\\p{N}])`, 'giu');
      result = result.replace(rx, rule.to);
    }
  }
  return result;
}
