import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTES, DEFAULT_SETTINGS, normalizeSettings } from './defaults';

describe('DEFAULT_SETTINGS', () => {
  it('has the expected shape', () => {
    expect(DEFAULT_SETTINGS.version).toBe(2);
    expect(DEFAULT_SETTINGS.character).toBe('cat');
    expect([1, 2, 3, 4]).toContain(DEFAULT_SETTINGS.scale);
    expect(DEFAULT_SETTINGS.agents.port).toBe(47626);
    expect(DEFAULT_SETTINGS.agents.token).toBe('');
    expect(DEFAULT_SETTINGS.reminders.stretch.everyMin).toBe(50);
    expect(DEFAULT_SETTINGS.pomodoro.cyclesBeforeLong).toBe(4);
    expect(Object.values(DEFAULT_SETTINGS.reactions).every(Boolean)).toBe(true);
  });

  it('has complete hex palettes for each character', () => {
    for (const id of ['stitch', 'yoda', 'cat', 'dog', 'owl', 'frog', 'count'] as const) {
      const p = DEFAULT_PALETTES[id];
      expect(Object.keys(p)).toHaveLength(8);
      for (const c of Object.values(p)) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('normalizeSettings', () => {
  it('leaves valid settings untouched', () => {
    expect(normalizeSettings(DEFAULT_SETTINGS)).toBe(DEFAULT_SETTINGS);
  });

  it('falls back to the cat for a removed id (old settings with "mavis")', () => {
    const old = { ...DEFAULT_SETTINGS, character: 'mavis', palettes: { ...DEFAULT_PALETTES, mavis: DEFAULT_PALETTES.stitch } };
    const s = normalizeSettings(old as unknown as typeof DEFAULT_SETTINGS);
    expect(s.character).toBe('cat');
    expect(Object.keys(s.palettes).sort()).toEqual(Object.keys(DEFAULT_PALETTES).sort());
  });
});
