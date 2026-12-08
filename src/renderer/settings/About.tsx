import { memo } from 'react';
import { useT } from '../i18n';
import { Section } from './ui';

// Injected from package.json by vite.tauri.config.ts (`define`); the fallback is for the playground/tests.
declare const __APP_VERSION__: string | undefined;
export const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.2.1';
export const REPO_URL = 'https://github.com/rsd-06/codecritter';

export const AboutTab = memo(function AboutTab() {
  const t = useT();
  return (
    <Section title={t('about.title')}>
      <p className="about-line">
        <strong>CodeCritter</strong> {t('about.license', { version: VERSION })}
      </p>
      <p>
        {t('about.upstream')}{' '}
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer noopener"
          onClick={(e) => {
            e.preventDefault();
            window.open(REPO_URL, '_blank', 'noopener,noreferrer');
          }}
        >
          {REPO_URL}
        </a>
      </p>
      <p className="hint">{t('about.upstream.hint')}</p>

      <h3>{t('about.privacy')}</h3>
      <ul className="plain">
        <li>{t('about.privacy.network')}</li>
        <li>{t('about.privacy.keys')}</li>
        <li>{t('about.privacy.server')}</li>
        <li>{t('about.privacy.local')}</li>
      </ul>

      <h3>{t('about.disclaimer')}</h3>
      <p className="hint">{t('about.disclaimer.body')}</p>
    </Section>
  );
});
