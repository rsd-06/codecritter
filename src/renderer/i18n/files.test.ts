// Filesystem checks (typechecked by tsconfig.node.json, which has Node types).
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGS, LOCALE_CODES } from './catalog';

const EN_KEYS = Object.keys(CATALOGS.en).filter((k) => !k.startsWith('_'));

describe('locale files', () => {
  it('ships exactly the locale files that are registered', () => {
    const files = readdirSync(resolve(__dirname, 'locales'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -'.json'.length))
      .sort();
    expect(files).toEqual([...LOCALE_CODES].sort());
  });

  it('every tray label the Rust shell looks up exists in en, and none is orphaned', () => {
    const rs = readFileSync(resolve(__dirname, '../../../src-tauri/src/tray.rs'), 'utf8');
    const used = [...rs.matchAll(/"(tray\.\w+)"/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(0);
    for (const k of used) expect(EN_KEYS, k).toContain(k);
    for (const k of EN_KEYS.filter((k) => k.startsWith('tray.'))) expect(used, k).toContain(k);
  });
});
