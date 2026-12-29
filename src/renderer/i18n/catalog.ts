// Message catalogs. `locales/en.json` is the source of truth; every other locale is a partial copy that
// falls back to English per key. The same JSON files are embedded by the Rust shell (src-tauri/src/i18n.rs)
// for the tray / context menu, so keep them plain JSON (flat "dotted.key": "text").
import en from './locales/en.json';
import de from './locales/de.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import hi from './locales/hi.json';
import ja from './locales/ja.json';
import ptBR from './locales/pt-BR.json';
import ta from './locales/ta.json';
import zhCN from './locales/zh-CN.json';
import zhTW from './locales/zh-TW.json';

/** Every translatable key (keys starting with "_" are catalog metadata, not messages). */
export type MessageKey = Exclude<keyof typeof en, `_${string}`>;

export interface CatalogMeta {
  /** The language's own name, shown in the language picker. */
  _name: string;
  /** false = machine-generated, waiting for a native speaker to review (see CONTRIBUTING.md). */
  _reviewed: boolean;
}
export type Catalog = CatalogMeta & Partial<Record<MessageKey, string>>;

/** Compile-time guard: a locale JSON with an unknown key (or a non-string value) fails typecheck. */
function defineLocale<T extends Catalog>(
  c: T & Record<Exclude<keyof T, keyof Catalog>, never>,
): Catalog {
  return c;
}

export const LOCALE_CODES = ['en', 'hi', 'ta', 'es', 'de', 'fr', 'ja', 'pt-BR', 'zh-CN', 'zh-TW'] as const;
export type LocaleCode = (typeof LOCALE_CODES)[number];

export const CATALOGS: Record<LocaleCode, Catalog> = {
  en: defineLocale(en),
  hi: defineLocale(hi),
  ta: defineLocale(ta),
  es: defineLocale(es),
  de: defineLocale(de),
  fr: defineLocale(fr),
  ja: defineLocale(ja),
  'pt-BR': defineLocale(ptBR),
  'zh-CN': defineLocale(zhCN),
  'zh-TW': defineLocale(zhTW),
};

export const isLocaleCode = (s: string): s is LocaleCode =>
  (LOCALE_CODES as readonly string[]).includes(s);
