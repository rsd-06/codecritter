import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { CATALOGS, type LocaleCode } from './catalog';
import { makeT, resolveLocale, systemLanguages, type TFunction } from './translate';

export interface I18n {
  locale: LocaleCode;
  t: TFunction;
}

/** Build the translator for a `language` setting value ("system" or a locale code). */
export function createI18n(language: string, system: readonly string[] = systemLanguages()): I18n {
  const locale = resolveLocale(language, system);
  return { locale, t: makeT(locale) };
}

const I18nCtx = createContext<I18n | null>(null);

export function I18nProvider(props: { value: I18n; children: ReactNode }) {
  return <I18nCtx.Provider value={props.value}>{props.children}</I18nCtx.Provider>;
}

export function useI18n(): I18n {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('I18nProvider missing');
  return c;
}
export const useT = (): TFunction => useI18n().t;

/** Memoised translator for the `language` setting; also keeps <html lang> and the document title in sync. */
export function useLanguage(language: string): I18n {
  const i18n = useMemo(() => createI18n(language), [language]);
  useEffect(() => {
    document.documentElement.lang = i18n.locale;
    document.title = i18n.t('app.title');
  }, [i18n]);
  return i18n;
}

/** Language picker entries: every shipped locale under its own name, so it is findable in any UI language. */
export function languageOptions(): { code: LocaleCode; name: string }[] {
  return (Object.keys(CATALOGS) as LocaleCode[]).map((code) => ({
    code,
    name: CATALOGS[code]._name,
  }));
}
