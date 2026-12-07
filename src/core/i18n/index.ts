import { signal } from '@preact/signals';
import { es, type TranslationDict } from '../../locales/es';

type DeepKeyOf<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends readonly string[]
    ? `${Prefix}${K}`
    : T[K] extends Record<string, unknown>
      ? DeepKeyOf<T[K], `${Prefix}${K}.`>
      : `${Prefix}${K}`;
}[keyof T & string];

export type TranslationKey = DeepKeyOf<TranslationDict>;

type DeepStringify<T> = {
  readonly [K in keyof T]: T[K] extends readonly string[]
    ? readonly string[]
    : T[K] extends Record<string, unknown>
      ? DeepStringify<T[K]>
      : string;
};

export type LocaleDictionary = DeepStringify<TranslationDict>;

export type LocaleCode = string;
type LocaleLoader = () => Promise<LocaleDictionary>;

const loadedLocales = new Map<LocaleCode, LocaleDictionary>([['es', es]]);
const localeLoaders = new Map<LocaleCode, LocaleLoader>();

export const currentLocale = signal<LocaleCode>('es');
export const availableLocales = signal<{ code: LocaleCode; name: string }[]>([
  { code: 'es', name: 'Español' },
]);

export function registerLocale(code: LocaleCode, name: string, loader: LocaleLoader): void {
  localeLoaders.set(code, loader);
  if (!availableLocales.value.some((l) => l.code === code)) {
    availableLocales.value = [...availableLocales.value, { code, name }];
  }
}

export async function setLocale(code: LocaleCode): Promise<void> {
  if (!loadedLocales.has(code)) {
    const loader = localeLoaders.get(code);
    if (loader) {
      const dict = await loader();
      loadedLocales.set(code, dict);
    } else {
      currentLocale.value = 'es';
      return;
    }
  }
  currentLocale.value = code;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
  }
}

function resolvePath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in acc) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const activeDict = loadedLocales.get(currentLocale.value) ?? es;
  const raw = resolvePath(activeDict, key) ?? resolvePath(es, key);
  if (typeof raw !== 'string') {
    return key;
  }
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, token: string) =>
    token in params ? String(params[token]) : `{${token}}`,
  );
}

export function tList(key: 'editor.licensesList'): readonly string[] {
  const activeDict = loadedLocales.get(currentLocale.value) ?? es;
  const raw = resolvePath(activeDict, key) ?? resolvePath(es, key);
  return Array.isArray(raw) ? (raw as readonly string[]) : [];
}

export function getAllTranslationKeys(obj: Record<string, unknown> = es as unknown as Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...getAllTranslationKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}
