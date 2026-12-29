import { describe, expect, it } from 'vitest';
import { CATALOGS, LOCALE_CODES, isLocaleCode, type LocaleCode, type MessageKey } from './catalog';
import { format, makeT, matchLocale, resolveLocale, templateParams, translate } from './translate';

const messageKeys = (c: object): string[] => Object.keys(c).filter((k) => !k.startsWith('_'));
const EN_KEYS = messageKeys(CATALOGS.en);
/** New locales may ship partial (missing keys fall back to English); list them here until complete. */
const PARTIAL_OK: readonly LocaleCode[] = [];

describe('catalogs', () => {
  it('lists the nine launch languages', () => {
    expect([...LOCALE_CODES].sort()).toEqual([
      'de',
      'en',
      'es',
      'fr',
      'hi',
      'ja',
      'pt-BR',
      'ta',
      'zh-CN',
      'zh-TW',
    ]);
  });

  it('English is the reviewed source of truth', () => {
    expect(CATALOGS.en._reviewed).toBe(true);
    expect(CATALOGS.en._name).toBe('English');
  });

  for (const code of LOCALE_CODES) {
    describe(code, () => {
      const cat = CATALOGS[code] as unknown as Record<string, unknown>;
      const keys = messageKeys(cat);

      it('has a native name and a review flag', () => {
        expect(typeof cat._name).toBe('string');
        expect((cat._name as string).length).toBeGreaterThan(0);
        expect(typeof cat._reviewed).toBe('boolean');
      });

      it('only uses keys that exist in en (keys are a subset of en)', () => {
        expect(keys.filter((k) => !EN_KEYS.includes(k))).toEqual([]);
      });

      it('translates every key unless explicitly allowed to be partial', () => {
        if (PARTIAL_OK.includes(code)) return;
        expect(EN_KEYS.filter((k) => !keys.includes(k))).toEqual([]);
      });

      it('has non-empty string values with the same {params} as en', () => {
        for (const k of keys) {
          const v = cat[k];
          expect(typeof v, k).toBe('string');
          expect((v as string).trim().length, k).toBeGreaterThan(0);
          const en = CATALOGS.en[k as MessageKey]!;
          expect(templateParams(v as string), k).toEqual(templateParams(en));
        }
      });
    });
  }
});

describe('format / t()', () => {
  it('interpolates {name} parameters (strings and numbers)', () => {
    expect(format('Hi {name}, {n} left', { name: 'Ada', n: 3 }, 'en')).toBe('Hi Ada, 3 left');
    expect(format('{a}{a}', { a: 'x' }, 'en')).toBe('xx');
  });

  it('leaves unknown parameters visible instead of crashing', () => {
    expect(format('Hi {name}', {}, 'en')).toBe('Hi {name}');
    expect(format('Hi {name}', undefined, 'en')).toBe('Hi {name}');
  });

  it('returns plain strings untouched', () => {
    expect(format('No params here.', { x: 1 }, 'en')).toBe('No params here.');
  });

  it('supports plurals with # and per-locale categories', () => {
    const tpl = '{n, plural, one {# file} other {# files}}';
    expect(format(tpl, { n: 1 }, 'en')).toBe('1 file');
    expect(format(tpl, { n: 2 }, 'en')).toBe('2 files');
    expect(format(tpl, { n: 0 }, 'en')).toBe('0 files');
    // French treats 0 and 1 as "one"; Japanese has only "other".
    expect(format(tpl, { n: 0 }, 'fr')).toBe('0 file');
    expect(format(tpl, { n: 1 }, 'ja')).toBe('1 files');
    expect(format('{n, plural, =0 {none} one {one} other {many}}', { n: 0 }, 'en')).toBe('none');
  });

  it('falls back to "other" when the locale needs a category the message lacks', () => {
    // Polish "few" is not provided: must use other, not blow up.
    expect(format('{n, plural, one {# plik} other {# plików}}', { n: 3 }, 'pl')).toBe('3 plików');
  });

  it('nests parameters inside plural forms', () => {
    expect(
      format(
        '{n, plural, one {# item of {what}} other {# items of {what}}}',
        { n: 2, what: 'x' },
        'en',
      ),
    ).toBe('2 items of x');
  });

  it('templateParams lists every variable, plural ones included', () => {
    expect(templateParams('{name}: {n, plural, one {# a} other {# b {x}}}')).toEqual([
      'n',
      'name',
      'x',
    ]);
    expect(templateParams('plain')).toEqual([]);
  });

  it('translate uses the locale catalog and interpolates', () => {
    expect(translate('en', 'pomodoro.cycle', { n: 3 })).toBe('Cycle 3');
    expect(translate('de', 'pomodoro.cycle', { n: 3 })).toBe('Zyklus 3');
    expect(translate('en', 'unit.minutes', { n: 1 })).toBe('minute');
    expect(translate('en', 'unit.minutes', { n: 5 })).toBe('minutes');
    expect(translate('ja', 'unit.minutes', { n: 5 })).toBe('分');
    expect(makeT('fr')('tray.quit')).toBe('Quitter CodeCritter');
  });

  it('falls back to English for a key a locale does not have', () => {
    const de = CATALOGS.de as unknown as Record<string, string | boolean | undefined>;
    const saved = de['nav.saved'];
    delete de['nav.saved'];
    try {
      expect(translate('de', 'nav.saved')).toBe('Saved');
    } finally {
      de['nav.saved'] = saved;
    }
    expect(translate('de', 'nav.saved')).toBe('Gespeichert');
  });

  it('falls back to the key itself if even English lacks it', () => {
    expect(translate('en', 'no.such.key' as MessageKey)).toBe('no.such.key');
  });
});

describe('language resolution', () => {
  it('an explicit shipped code wins over the system language', () => {
    expect(resolveLocale('de', ['fr-FR'])).toBe('de');
    expect(resolveLocale('pt-BR', [])).toBe('pt-BR');
    expect(resolveLocale('zh-CN', ['en-US'])).toBe('zh-CN');
  });

  it('"system" follows the OS language list in order', () => {
    expect(resolveLocale('system', ['es-MX', 'en'])).toBe('es');
    expect(resolveLocale('system', ['xx-YY', 'ja-JP'])).toBe('ja');
    expect(resolveLocale('system', ['en-GB'])).toBe('en');
    expect(resolveLocale('system', ['hi-IN'])).toBe('hi');
    expect(resolveLocale('system', ['ta-LK'])).toBe('ta');
  });

  it('falls back to English when nothing matches', () => {
    expect(resolveLocale('system', [])).toBe('en');
    expect(resolveLocale('system', ['xx', 'yy-ZZ'])).toBe('en');
  });

  it('treats an unknown explicit code like "system"', () => {
    expect(resolveLocale('klingon', ['fr'])).toBe('fr');
    expect(resolveLocale('', [])).toBe('en');
  });

  it('maps Portuguese variants to pt-BR', () => {
    for (const tag of ['pt', 'pt-PT', 'pt-BR', 'pt_BR', 'PT-br', 'pt-AO'])
      expect(matchLocale(tag), tag).toBe('pt-BR');
  });

  it('maps Simplified Chinese variants to zh-CN and Traditional ones to zh-TW', () => {
    for (const tag of ['zh', 'zh-CN', 'zh-Hans', 'zh-Hans-CN', 'zh-SG'])
      expect(matchLocale(tag), tag).toBe('zh-CN');
    for (const tag of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-TW'])
      expect(matchLocale(tag), tag).toBe('zh-TW');
    expect(resolveLocale('system', ['zh-HK'])).toBe('zh-TW');
    // A language without a catalog gives way to the next preferred one.
    expect(resolveLocale('system', ['ko', 'ja'])).toBe('ja');
  });

  it('accepts POSIX-style locale strings from the OS', () => {
    expect(matchLocale('de_DE.UTF-8')).toBe('de');
    expect(matchLocale('fr_CA')).toBe('fr');
    expect(matchLocale('')).toBeNull();
  });

  it('isLocaleCode only accepts shipped codes', () => {
    expect(isLocaleCode('hi')).toBe(true);
    expect(isLocaleCode('pt')).toBe(false);
    expect(isLocaleCode('system')).toBe(false);
  });
});
