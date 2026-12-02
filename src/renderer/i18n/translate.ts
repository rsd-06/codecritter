// Pure translation core: {name} interpolation, tiny plural syntax, language resolution. No DOM, no React.
import { CATALOGS, LOCALE_CODES, isLocaleCode, type LocaleCode, type MessageKey } from './catalog';

export type Params = Readonly<Record<string, string | number>>;
export type TFunction = (key: MessageKey, params?: Params) => string;

/** The language setting value that follows the operating system. */
export const SYSTEM_LANGUAGE = 'system';

// ---- templates -------------------------------------------------------------------------------------------
// "Hello {name}"                                            plain parameter
// "{n, plural, one {# file} other {# files}}"               plural: # = the number; categories come from
//                                                           Intl.PluralRules(locale); "=0 {...}" matches exactly
// There is no escape syntax: UI copy has no literal braces.

type Token =
  | { kind: 'text'; text: string }
  | { kind: 'param'; name: string }
  | { kind: 'plural'; name: string; forms: Record<string, string> };

/** Index of the "}" matching the "{" at `open`, or -1. */
function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

function parsePluralForms(body: string): Record<string, string> {
  const forms: Record<string, string> = {};
  let i = 0;
  while (i < body.length) {
    const open = body.indexOf('{', i);
    if (open < 0) break;
    const end = closing(body, open);
    if (end < 0) break;
    forms[body.slice(i, open).trim()] = body.slice(open + 1, end);
    i = end + 1;
  }
  return forms;
}

const PLURAL_HEAD = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/;

export function parseTemplate(template: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  let text = '';
  while (i < template.length) {
    const ch = template[i]!;
    if (ch !== '{') {
      text += ch;
      i++;
      continue;
    }
    const end = closing(template, i);
    if (end < 0) {
      text += template.slice(i);
      break;
    }
    if (text) out.push({ kind: 'text', text });
    text = '';
    const inner = template.slice(i + 1, end);
    const plural = PLURAL_HEAD.exec(inner);
    if (plural) out.push({ kind: 'plural', name: plural[1]!, forms: parsePluralForms(plural[2]!) });
    else out.push({ kind: 'param', name: inner.trim() });
    i = end + 1;
  }
  if (text) out.push({ kind: 'text', text });
  return out;
}

/** Parameter names a template needs (plural variables included). Used by the catalog tests. */
export function templateParams(template: string): string[] {
  const names = new Set<string>();
  const walk = (tokens: Token[]): void => {
    for (const t of tokens) {
      if (t.kind === 'text') continue;
      names.add(t.name);
      if (t.kind === 'plural') for (const f of Object.values(t.forms)) walk(parseTemplate(f));
    }
  };
  walk(parseTemplate(template));
  return [...names].sort();
}

const pluralRules = new Map<string, Intl.PluralRules>();
function pluralCategory(locale: string, n: number): string {
  let r = pluralRules.get(locale);
  if (!r) {
    r = new Intl.PluralRules(locale);
    pluralRules.set(locale, r);
  }
  return r.select(n);
}

/** Fill a template. Unknown parameters are left visible as "{name}" so a mistake is easy to spot. */
export function format(template: string, params: Params | undefined, locale: string): string {
  if (!template.includes('{')) return template;
  return parseTemplate(template)
    .map((t): string => {
      if (t.kind === 'text') return t.text;
      const v = params?.[t.name];
      if (v === undefined) return `{${t.name}}`;
      if (t.kind === 'param') return String(v);
      const n = Number(v);
      const form = t.forms[`=${n}`] ?? t.forms[pluralCategory(locale, n)] ?? t.forms.other ?? '';
      return format(form.replace(/#/g, String(v)), params, locale);
    })
    .join('');
}

/** Translate `key` into `locale`; a missing key falls back to English, then to the key itself. */
export function translate(locale: LocaleCode, key: MessageKey, params?: Params): string {
  const own = CATALOGS[locale][key];
  if (own !== undefined) return format(own, params, locale);
  return format(CATALOGS.en[key] ?? key, params, 'en');
}

export function makeT(locale: LocaleCode): TFunction {
  return (key, params) => translate(locale, key, params);
}

// ---- language resolution ---------------------------------------------------------------------------------

/**
 * Map one BCP-47 tag to a shipped locale, or null. Chain: exact -> known regional alias -> same base language.
 * pt / pt-PT -> pt-BR; zh / zh-Hans / zh-SG -> zh-CN; zh-TW / zh-HK / zh-Hant have no catalog yet -> null (English)
 * until a Traditional Chinese catalog is added.
 */
export function matchLocale(tag: string): LocaleCode | null {
  const norm = tag
    .trim()
    .replace(/_/g, '-')
    .replace(/\.[^.@]*$/, '')
    .replace(/@.*$/, '');
  if (!norm) return null;
  const lower = norm.toLowerCase();
  const exact = LOCALE_CODES.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  const [base, ...rest] = lower.split('-');
  if (base === 'zh') {
    const traditional = rest.some((p) => p === 'tw' || p === 'hk' || p === 'mo' || p === 'hant');
    return traditional ? null : 'zh-CN';
  }
  if (base === 'pt') return 'pt-BR';
  return LOCALE_CODES.find((c) => c.toLowerCase() === base) ?? null;
}

/**
 * Resolve the `language` setting to a shipped locale. "system" (or anything unknown) walks the OS language
 * list in order and takes the first one that maps to a catalog; an explicit code wins when it is shipped.
 * Always returns a locale: English is the last resort.
 */
export function resolveLocale(pref: string, systemLanguages: readonly string[]): LocaleCode {
  if (pref !== SYSTEM_LANGUAGE && isLocaleCode(pref)) return pref;
  for (const tag of systemLanguages) {
    const hit = matchLocale(tag);
    if (hit) return hit;
  }
  return 'en';
}

/** OS / browser UI languages, most preferred first. */
export function systemLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  const list = navigator.languages?.length ? navigator.languages : [navigator.language];
  return list.filter((s): s is string => typeof s === 'string' && s !== '');
}
