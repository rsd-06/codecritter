import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { Settings, SoundCategory, UpdateStatus } from '@shared/types';
import {
  SYSTEM_LANGUAGE,
  isLocaleCode,
  languageOptions,
  useI18n,
  useT,
  type MessageKey,
  type TFunction,
} from '../i18n';
import { SoundEngine } from '../overlay/engine/sound';
import { SOUND_CATEGORIES, auditionPlan } from '../overlay/engine/soundPlan';
import { VERSION } from './About';
import { clamp } from './helpers';
import { Section, Slider, TextField, TimeField, Toggle, useCtx } from './ui';

/** Platform-neutral: the same toggle drives the Windows registry Run key, the macOS LaunchAgent and
 *  `~/.config/autostart/codecritter.desktop` on Linux, so naming one OS here would be wrong on the others. */
export const AUTOSTART_LABEL = 'Start at login';

/** One line describing the last update check. */
export function updateStatusLine(s: UpdateStatus | null, t: TFunction, locale: string): string {
  if (!s) return t('updates.status.never');
  if (s.downloaded && s.version) {
    return t(s.needsPermission ? 'updates.status.downloadedAsk' : 'updates.status.downloaded', { version: s.version });
  }
  if (s.available && s.version) {
    return t(s.manualInstall ? 'updates.status.availableManual' : 'updates.status.available', {
      version: s.version,
    });
  }
  if (s.error) return t('updates.status.error');
  if (s.lastCheckedAt) {
    return t('updates.status.upToDate', {
      time: new Date(s.lastCheckedAt).toLocaleTimeString(locale),
    });
  }
  return t('updates.status.never');
}

/**
 * Where updates come from, and the one thing that is easy to get wrong: a build made from a fork
 * consumes the *upstream* project's releases, so a self-install replaces the running binary with that
 * project's build rather than with a rebuild of this copy. Say so instead of implying otherwise.
 */
export function updateSourceLine(s: UpdateStatus | null, t: TFunction): string {
  if (!s?.source) return '';
  return t(s.manualInstall ? 'updates.source.manual' : 'updates.source.self', { source: s.source });
}

/** Label of the install button: a package-managed install can only open the download page. */
export function installButtonLabel(s: UpdateStatus | null, t: TFunction): string {
  if (!s?.version) return t('updates.installDefault');
  return t(s.manualInstall ? 'updates.download' : 'updates.install', { version: s.version });
}

const SOUND_KEYS = {
  typing: ['sound.typing', 'sound.typing.hint'],
  agents: ['sound.agents', 'sound.agents.hint'],
  reminders: ['sound.reminders', 'sound.reminders.hint'],
  pomodoro: ['sound.pomodoro', 'sound.pomodoro.hint'],
  other: ['sound.other', 'sound.other.hint'],
} as const satisfies Record<SoundCategory, readonly [MessageKey, MessageKey]>;

const UpdatesGroup = memo(function UpdatesGroup() {
  const { settings, save, bridge, toast } = useCtx();
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => {
    bridge.updateStatus().then(setStatus, () => undefined);
  }, [bridge]);
  useEffect(refresh, [refresh]);

  const check = (): void => {
    setBusy(true);
    bridge.checkUpdate().then(
      () => {
        setBusy(false);
        refresh();
      },
      () => {
        setBusy(false);
        toast(t('updates.checkFailed'), false);
        refresh();
      },
    );
  };
  const install = (): void => {
    setBusy(true);
    bridge.installUpdate().then(
      () => {
        setBusy(false);
        // A package-managed install only opens the releases page; say so instead of looking like a no-op.
        if (status?.manualInstall) toast(t('updates.openingReleases'), true);
      },
      () => {
        setBusy(false);
        toast(t('updates.installFailed'), false);
      },
    );
  };

  return (
    <div className="group">
      <Toggle
        label={t('updates.auto')}
        hint={t('updates.auto.hint')}
        checked={settings.updates.auto}
        onChange={(on) => save({ updates: { auto: on } })}
      />
      <p className="hint" data-testid="update-status">
        {t('updates.version', {
          version: status?.currentVersion ?? VERSION,
          status: updateStatusLine(status, t, locale),
        })}
      </p>
      {updateSourceLine(status, t) && (
        <p className="hint" data-testid="update-source">
          {updateSourceLine(status, t)}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn" disabled={busy} onClick={check}>
          {t(busy ? 'updates.checking' : 'updates.check')}
        </button>
        {status?.available && status.version && (
          <button type="button" className="btn" disabled={busy} onClick={install}>
            {installButtonLabel(status, t)}
          </button>
        )}
      </div>
    </div>
  );
});

/** Per-category sound toggles with an audition button each (plays through this window's own engine). */
const SoundGroup = memo(function SoundGroup() {
  const { settings, save } = useCtx();
  const t = useT();
  const engine = useRef<SoundEngine | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      engine.current?.dispose();
    },
    [],
  );
  const audition = (cat: SoundCategory): void => {
    const e = (engine.current ??= new SoundEngine());
    e.configure({ enabled: true, volume: settings.sound.volume, character: settings.character });
    timers.current.forEach(clearTimeout);
    timers.current = auditionPlan(cat).map((st) =>
      setTimeout(() => e.play(st.name, { ...st.opts, force: true }), st.at * 1000),
    );
  };
  return (
    <div className="group" data-testid="sound-categories">
      {SOUND_CATEGORIES.map((cat) => (
        <div key={cat}>
          <Toggle
            label={t(SOUND_KEYS[cat][0])}
            hint={t(SOUND_KEYS[cat][1])}
            checked={settings.sound.categories[cat]}
            onChange={(on) =>
              save((s) => ({
                sound: { ...s.sound, categories: { ...s.sound.categories, [cat]: on } },
              }))
            }
          />
          <div className="actions">
            <button
              type="button"
              className="btn"
              disabled={settings.sound.volume <= 0}
              onClick={() => audition(cat)}
              aria-label={t('sound.playLabel', { name: t(SOUND_KEYS[cat][0]) })}
            >
              {t('sound.play')}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
});

export const GeneralTab = memo(function GeneralTab() {
  const { settings, save, bridge, toast } = useCtx();
  const t = useT();
  const pct = (n: number): string => `${Math.round(n * 100)}%`;

  const doExport = (): void => {
    bridge.exportSettings().then(
      (p) => p && toast(t('sync.exported', { path: p })),
      () => toast(t('sync.exportFailed'), false),
    );
  };
  const doImport = (): void => {
    bridge.importSettings().then(
      (ok) => ok && toast(t('sync.imported')),
      () => toast(t('sync.importFailed'), false),
    );
  };

  return (
    <Section title={t('general.title')}>
      <div className="row">
        <div className="row-text">
          <label htmlFor="language">{t('general.language')}</label>
          <p className="hint">{t('general.language.hint')}</p>
        </div>
        <select
          id="language"
          className="input"
          value={isLocaleCode(settings.language) ? settings.language : SYSTEM_LANGUAGE}
          onChange={(e) => save({ language: e.target.value })}
        >
          <option value={SYSTEM_LANGUAGE}>{t('general.language.system')}</option>
          {languageOptions().map((l) => (
            <option key={l.code} value={l.code} lang={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </div>
      <TextField
        label={t('general.name')}
        hint={t('general.name.hint')}
        value={settings.userName}
        maxLength={32}
        onCommit={(s) => save({ userName: s.trim() })}
      />
      <div className="row">
        <div className="row-text">
          <label htmlFor="scale">{t('general.size')}</label>
          <p className="hint">{t('general.size.hint')}</p>
        </div>
        <select
          id="scale"
          className="input"
          value={settings.scale}
          onChange={(e) =>
            save({ scale: clamp(Number(e.target.value), 1, 4) as Settings['scale'] })
          }
        >
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}x
            </option>
          ))}
        </select>
      </div>
      <Slider
        label={t('general.opacity')}
        value={settings.opacity}
        min={0.2}
        max={1}
        step={0.05}
        format={pct}
        onCommit={(n) => save({ opacity: n })}
      />

      <Toggle
        label={t('general.sound')}
        hint={t('general.sound.hint')}
        checked={settings.sound.enabled}
        onChange={(on) => save((s) => ({ sound: { ...s.sound, enabled: on } }))}
      />
      <Slider
        label={t('general.volume')}
        value={settings.sound.volume}
        min={0}
        max={1}
        step={0.05}
        format={pct}
        onCommit={(n) => save((s) => ({ sound: { ...s.sound, volume: n } }))}
      />

      <SoundGroup />

      <Toggle
        label={t('general.autostart')}
        hint={t('general.autostart.hint')}
        checked={settings.autostart}
        onChange={(on) => save({ autostart: on })}
      />

      <div className="group">
        <Toggle
          label={t('general.dnd')}
          hint={t('general.dnd.hint')}
          checked={settings.dnd.enabled}
          onChange={(on) => save((s) => ({ dnd: { ...s.dnd, enabled: on } }))}
        />
        <div className="row inline">
          <TimeField
            label={t('general.dnd.from')}
            value={settings.dnd.from}
            onCommit={(v) => save((s) => ({ dnd: { ...s.dnd, from: v } }))}
          />
          <TimeField
            label={t('general.dnd.to')}
            value={settings.dnd.to}
            onCommit={(v) => save((s) => ({ dnd: { ...s.dnd, to: v } }))}
          />
        </div>
      </div>

      <Toggle
        label={t('general.reduceMotion')}
        hint={t('general.reduceMotion.hint')}
        checked={settings.reducedMotion}
        onChange={(on) => save({ reducedMotion: on })}
      />

      <div className="group">
        <Toggle
          label={t('general.peek')}
          hint={t('general.peek.hint')}
          checked={settings.peek.auto}
          onChange={(on) => save((s) => ({ peek: { ...s.peek, auto: on } }))}
        />
        <div className="row">
          <div className="row-text">
            <label htmlFor="edge">{t('general.peekEdge')}</label>
          </div>
          <select
            id="edge"
            className="input"
            value={settings.peek.edge}
            onChange={(e) =>
              save((s) => ({
                peek: { ...s.peek, edge: e.target.value as Settings['peek']['edge'] },
              }))
            }
          >
            <option value="left">{t('edge.left')}</option>
            <option value="right">{t('edge.right')}</option>
            <option value="bottom">{t('edge.bottom')}</option>
          </select>
        </div>
      </div>

      <UpdatesGroup />

      <div className="group">
        <TextField
          label={t('sync.folder')}
          hint={t('sync.folder.hint')}
          value={settings.syncFolder ?? ''}
          placeholder={t('sync.folder.placeholder')}
          wide
          onCommit={(s) => save({ syncFolder: s.trim() === '' ? null : s.trim() })}
        />
        <div className="actions">
          <button
            type="button"
            className="btn"
            disabled={!settings.syncFolder}
            onClick={() => save({ syncFolder: null })}
          >
            {t('sync.clear')}
          </button>
          <button type="button" className="btn" onClick={doExport}>
            {t('sync.export')}
          </button>
          <button type="button" className="btn" onClick={doImport}>
            {t('sync.import')}
          </button>
        </div>
      </div>
    </Section>
  );
});
