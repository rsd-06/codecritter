import { memo, useCallback, useEffect, useState } from 'react';
import {
  EMPTY_FOCUS_TODAY,
  FOCUS_BUDGET_RANGE,
  FOCUS_CATEGORIES,
  FOCUS_DAILY_RANGE,
  DEFAULT_FOCUS_RULES,
  RULES_MAX,
  RULE_PATTERN_MAX,
  newRule,
  removeRule,
  ruleScope,
  updateRule,
  type FocusCategory,
  type FocusRule,
  type FocusToday,
} from '@shared/focus';
import type { FocusCaps } from '@shared/types';
import { makeId } from './helpers';
import { useI18n, type MessageKey } from '../i18n';
import { ConfirmDialog, NumberField, Section, Toggle, useCtx, useVisible } from './ui';

const SCOPE_KEY = {
  browser: 'focus.scope.browser',
  app: 'focus.scope.app',
  both: 'focus.scope.both',
  none: 'focus.scope.none',
} as const satisfies Record<ReturnType<typeof ruleScope>, MessageKey>;

const CAT_KEY = {
  shortVideo: ['focus.cat.shortVideo', 'focus.cat.shortVideo.hint'],
  video: ['focus.cat.video', 'focus.cat.video.hint'],
  games: ['focus.cat.games', 'focus.cat.games.hint'],
} as const satisfies Record<FocusCategory, readonly [MessageKey, MessageKey]>;


/** Local, in-memory facts only: what is read, what is kept. Shown above everything else. */
const PrivacyNote = memo(function PrivacyNote(props: { caps: FocusCaps | null }) {
  const { caps } = props;
  const { t } = useI18n();
  return (
    <div className="focus-privacy" role="note" data-testid="focus-privacy">
      <strong>{t('focus.privacyTitle')}</strong>
      <p>{t('focus.privacy')}</p>
      {caps?.platform === 'macos' && (
        <p>
          {t('focus.macosNote')} {caps.titles ? t('focus.macosOn') : t('focus.macosOff')}
        </p>
      )}
      {caps?.platform === 'linux' && <p>{t('focus.linuxNote')}</p>}
    </div>
  );
});

/** Compact number + short unit; the unit letters are the same in every shipped language. */
function minutesText(n: number): string {
  if (n >= 60) return `${Math.floor(n / 60)} h ${Math.round(n % 60)} min`;
  return `${n % 1 === 0 ? n : n.toFixed(1)} min`;
}

const TodayPanel = memo(function TodayPanel() {
  const { bridge, toast, settings } = useCtx();
  const { t } = useI18n();
  const [today, setToday] = useState<FocusToday>(EMPTY_FOCUS_TODAY);
  const visible = useVisible();
  const refresh = useCallback(() => {
    bridge.focusToday?.().then(setToday, () => undefined);
  }, [bridge]);
  useEffect(() => {
    if (!visible) return;
    refresh();
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [refresh, visible]);

  const paused = today.pausedUntil !== null && today.pausedUntil > Date.now();
  const togglePause = (): void => {
    bridge.focusPause?.(!paused).then(
      () => refresh(),
      () => toast(t('focus.pauseFailed'), false),
    );
  };
  const total = FOCUS_CATEGORIES.reduce((n, c) => n + today.minutes[c], 0);

  return (
    <div className="group" data-testid="focus-today">
      <h3 className="focus-h">{today.day ? t('focus.todayDay', { day: today.day }) : t('focus.today')}</h3>
      <p className="hint">{t('focus.todayHint')}</p>
      <table className="focus-table">
        <tbody>
          {FOCUS_CATEGORIES.map((c) => (
            <tr key={c} className={today.active === c ? 'now' : undefined}>
              <th scope="row">{t(CAT_KEY[c][0])}</th>
              <td data-testid={`today-${c}`}>{minutesText(today.minutes[c])}</td>
              <td className="hint">{today.active === c ? t('focus.inFront') : ''}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">{t('focus.total')}</th>
            <td data-testid="today-total">{minutesText(total)}</td>
            <td />
          </tr>
          <tr>
            <th scope="row">{t('focus.nudges')}</th>
            <td data-testid="today-nudges">{today.nudges}</td>
            <td className="hint">{t('focus.counts', { visits: today.visits, closes: today.closes })}</td>
          </tr>
        </tbody>
      </table>
      <div className="actions">
        <button type="button" className="btn" disabled={!settings.focus.enabled} onClick={togglePause}>
          {paused ? t('focus.resume') : t('focus.pause')}
        </button>
      </div>
    </div>
  );
});

const RuleRow = memo(function RuleRow(props: {
  rule: FocusRule;
  onChange: (id: string, c: Partial<FocusRule>) => void;
  onRemove: (id: string) => void;
}) {
  const { rule, onChange, onRemove } = props;
  const { t } = useI18n();
  const [app, setApp] = useState(rule.app);
  const [title, setTitle] = useState(rule.title);
  const [url, setUrl] = useState(rule.url ?? '');
  useEffect(() => setApp(rule.app), [rule.app]);
  useEffect(() => setTitle(rule.title), [rule.title]);
  useEffect(() => setUrl(rule.url ?? ''), [rule.url]);
  const base = `rule-${rule.id}`;
  return (
    <div className="focus-rule" data-testid="focus-rule">
      <input
        type="checkbox"
        aria-label={t('focus.rule.enabled')}
        checked={rule.enabled}
        onChange={(e) => onChange(rule.id, { enabled: e.target.checked })}
      />
      <select
        className="input"
        aria-label={t('focus.rule.category')}
        value={rule.category}
        onChange={(e) => onChange(rule.id, { category: e.target.value as FocusCategory })}
      >
        {FOCUS_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {t(CAT_KEY[c][0])}
          </option>
        ))}
      </select>
      <input
        id={`${base}-app`}
        className="input"
        aria-label={t('focus.rule.app')}
        placeholder={t('focus.rule.appPlaceholder')}
        maxLength={RULE_PATTERN_MAX}
        value={app}
        onChange={(e) => setApp(e.target.value)}
        onBlur={() => app !== rule.app && onChange(rule.id, { app: app.trim() })}
      />
      <input
        id={`${base}-title`}
        className="input"
        aria-label={t('focus.rule.title')}
        placeholder={t('focus.rule.titlePlaceholder')}
        maxLength={RULE_PATTERN_MAX}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => title !== rule.title && onChange(rule.id, { title: title.trim() })}
      />
      <input
        id={`${base}-url`}
        className="input"
        aria-label={t('focus.rule.url')}
        placeholder={t('focus.rule.urlPlaceholder')}
        maxLength={RULE_PATTERN_MAX}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onBlur={() => url !== (rule.url ?? '') && onChange(rule.id, { url: url.trim() })}
      />
      <button type="button" className="btn" aria-label={t('focus.rule.delete')} onClick={() => onRemove(rule.id)}>
        {t('common.delete')}
      </button>
      <span className="hint focus-scope">{t(SCOPE_KEY[ruleScope(rule)])}</span>
    </div>
  );
});

const RulesGroup = memo(function RulesGroup() {
  const { settings, save } = useCtx();
  const { t } = useI18n();
  const rules = settings.focus.rules;
  const setRules = (next: FocusRule[]): void => save((s) => ({ focus: { ...s.focus, rules: next } }));
  const change = (id: string, c: Partial<FocusRule>): void => setRules(updateRule(settings.focus.rules, id, c));
  const remove = (id: string): void => setRules(removeRule(settings.focus.rules, id));
  return (
    <div className="group" data-testid="focus-rules">
      <h3 className="focus-h">{t('focus.rulesTitle')}</h3>
      <p className="hint">{t('focus.rulesHint')}</p>
      {rules.map((r) => (
        <RuleRow key={r.id} rule={r} onChange={change} onRemove={remove} />
      ))}
      <div className="actions">
        <button
          type="button"
          className="btn"
          disabled={rules.length >= RULES_MAX}
          onClick={() => setRules([...rules, newRule(makeId())])}
        >
          {t('focus.addRule')}
        </button>
        <button type="button" className="btn" onClick={() => setRules(structuredClone(DEFAULT_FOCUS_RULES))}>
          {t('focus.resetRules')}
        </button>
      </div>
    </div>
  );
});

export const FocusTab = memo(function FocusTab() {
  const { settings, save, bridge } = useCtx();
  const { t } = useI18n();
  const f = settings.focus;
  const [caps, setCaps] = useState<FocusCaps | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  useEffect(() => {
    bridge.focusCaps?.().then(setCaps, () => undefined);
  }, [bridge]);
  const patch = (change: Partial<typeof f>): void => save((s) => ({ focus: { ...s.focus, ...change } }));

  return (
    <Section title={t('focus.title')} intro={t('focus.intro')}>
      <PrivacyNote caps={caps} />

      <Toggle
        label={t('focus.enable')}
        hint={t('focus.enableHint')}
        checked={f.enabled}
        onChange={(on) => patch({ enabled: on })}
      />

      <div className="group">
        <h3 className="focus-h">{t('focus.budgetsTitle')}</h3>
        <p className="hint">{t('focus.budgetsHint')}</p>
        {FOCUS_CATEGORIES.map((c) => (
          <NumberField
            key={c}
            label={t(CAT_KEY[c][0])}
            hint={t(CAT_KEY[c][1])}
            value={f.budgets[c]}
            min={FOCUS_BUDGET_RANGE.min}
            max={FOCUS_BUDGET_RANGE.max}
            unit="min"
            onCommit={(n) => save((s) => ({ focus: { ...s.focus, budgets: { ...s.focus.budgets, [c]: n } } }))}
          />
        ))}
        <NumberField
          label={t('focus.dailyLabel')}
          hint={t('focus.dailyHint')}
          value={f.dailyTotalMin}
          min={FOCUS_DAILY_RANGE.min}
          max={FOCUS_DAILY_RANGE.max}
          unit="min"
          onCommit={(n) => patch({ dailyTotalMin: n })}
        />
        <p className="hint">{t('focus.escalation')}</p>
      </div>

      <div className="group">
        <Toggle
          label={t('focus.closeLabel')}
          hint={t('focus.closeHint')}
          checked={f.closeTab}
          disabled={caps !== null && !caps.canClose}
          onChange={(on) => (on ? setConfirmClose(true) : patch({ closeTab: false }))}
        />
        {caps !== null && !caps.canClose && (
          <p className="hint">{t('focus.closeUnavailable')}</p>
        )}
      </div>

      <TodayPanel />
      <RulesGroup />

      <ConfirmDialog
        open={confirmClose}
        title={t('focus.closeDialogTitle')}
        body={<p>{t('focus.closeDialogBody')}</p>}
        confirmLabel={t('focus.closeDialogConfirm')}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          patch({ closeTab: true });
        }}
      />
    </Section>
  );
});
