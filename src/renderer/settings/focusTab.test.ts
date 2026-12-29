import { DEFAULT_SETTINGS } from '@shared/defaults';
import type { Settings } from '@shared/types';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider, createI18n } from '../i18n';
import { FocusTab } from './Focus';
import { createMockBridge } from './mock';
import { SettingsCtx, type Ctx } from './ui';

// the settings hooks read document.visibilityState; the node test environment has no DOM
(globalThis as { document?: unknown }).document = {
  visibilityState: 'visible',
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
};

function render(settings: Settings, language = 'en'): string {
  const ctx: Ctx = { settings, bridge: createMockBridge(), save: () => undefined, toast: () => undefined };
  const tab = createElement(SettingsCtx.Provider, { value: ctx }, createElement(FocusTab));
  return renderToString(createElement(I18nProvider, { value: createI18n(language, [language]), children: tab }));
}

describe('Settings > Focus Guard tab', () => {
  const html = render(structuredClone(DEFAULT_SETTINGS));

  it('opens with the privacy explanation and says it is off by default', () => {
    expect(html).toContain('Focus Guard');
    expect(html).toContain('only CodeCritter feature that looks at window titles');
    expect(html).toContain('never saved, logged, synced or sent');
    expect(html).toContain('Off by default');
  });

  it('shows budgets, the close-tab toggle (off) and the rule editor with the default rules', () => {
    expect(html).toContain('Short video &amp; social');
    expect(html).toContain('Daily total (optional)');
    expect(html).toContain('Let the critter close the tab for me');
    expect(html.match(/data-testid="focus-rule"/g)?.length).toBe(DEFAULT_SETTINGS.focus.rules.length);
    // both switches (enable, close tab) start unchecked; only the rule checkboxes are on
    expect(html.match(/role="switch" class="switch"\/>/g)?.length).toBe(2);
  });

  it('is translated: German shows German copy and no raw keys leak in any language', () => {
    expect(render(structuredClone(DEFAULT_SETTINGS), 'de')).toContain('Fokus-Wächter');
    for (const lang of ['en', 'hi', 'ta', 'es', 'de', 'fr', 'ja', 'pt-BR', 'zh-CN', 'zh-TW']) {
      expect(render(structuredClone(DEFAULT_SETTINGS), lang), lang).not.toMatch(/focus\.[a-zA-Z.]+/);
    }
  });

  it('reflects enabled settings', () => {
    const on = structuredClone(DEFAULT_SETTINGS);
    on.focus.enabled = true;
    on.focus.closeTab = true;
    on.focus.budgets.video = 7;
    const out = render(on);
    expect(out.match(/role="switch" class="switch" checked=""\/>/g)?.length).toBe(2);
    expect(out).toContain('value="7"');
  });
});
