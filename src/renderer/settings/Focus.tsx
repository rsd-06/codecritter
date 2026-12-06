import { memo, useCallback, useEffect, useState } from 'react';
import {
  EMPTY_FOCUS_TODAY,
  FOCUS_BUDGET_RANGE,
  FOCUS_CATEGORIES,
  FOCUS_DAILY_RANGE,
  FOCUS_LABEL,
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
import { ConfirmDialog, NumberField, Section, Toggle, useCtx, useVisible } from './ui';

/*
 * ---- Focus Guard tab strings (one block, so they can be moved into the i18n catalog as t() keys) ----
 * Keep the privacy text accurate: this is the one feature that reads window titles.
 */
const TEXT = {
  title: 'Focus Guard',
  intro: 'Your critter notices when you have been scrolling, watching or playing for too long, and gently steps in.',
  privacyTitle: 'What Focus Guard reads, and what it keeps',
  privacy:
    'This is the only CodeCritter feature that looks at window titles, and it is off until you switch it on. While it is on, every 2 seconds CodeCritter reads the app name and the window title of the window in front, only in memory and only to match the rules below. Titles and app names are never saved, logged, synced or sent anywhere, and no screenshots or page contents are ever read. The only thing kept, on this computer, is how many minutes you spent in each category today.',
  macosNote:
    'macOS: window titles are only readable if you have already allowed CodeCritter under Privacy & Security > Accessibility (it never asks for Screen Recording).',
  macosOn: 'Accessibility is allowed, so tab titles and the close-tab shortcut work.',
  macosOff: 'Right now it is not allowed, so only app-level rules (desktop apps) can match and tabs cannot be closed.',
  linuxNote: 'Linux: works for X11 windows (and XWayland apps). Native Wayland windows are invisible to it, like peek mode.',
  enable: 'Turn on Focus Guard',
  enableHint: 'Off by default. Nothing is read until you switch this on.',
  budgetsTitle: 'How long is fine',
  budgetsHint:
    'Continuous minutes before the critter says something. Switching to other work for 2 minutes starts the count over. Time is not counted during Do not disturb hours or Pomodoro breaks.',
  dailyLabel: 'Daily total (optional)',
  dailyHint: 'Also speak up when all of these add up to this many minutes today. 0 turns it off.',
  escalation:
    'What happens: first a friendly nudge. If you are still there 2 minutes later the critter shrinks, walks to the top edge of that window and tries to get your attention (click or pet it for the buttons: Back to work, or 5 more minutes). It never acts while you are typing, and during a fullscreen app it only nudges.',
  closeLabel: 'Let the critter close the tab for me',
  closeHint:
    'Off by default. After the visit, a 10 second countdown (click the critter to cancel), then Ctrl+W (Cmd+W on a Mac) is sent to that same browser window. Never for games or other programs.',
  closeUnavailable: 'Not available here: sending a shortcut needs Accessibility permission on macOS.',
  closeDialogTitle: 'Close tabs for me?',
  closeDialogBody:
    'The critter will press the close-tab shortcut in your browser after a visible 10 second countdown, only while that same window still shows a distracting site. A tab you have not saved (a half-written post, say) would be lost. You can cancel the countdown by clicking the critter, and this can be switched off at any time.',
  closeDialogConfirm: 'Turn it on',
  todayHint: 'Kept on this computer only. Counted while Focus Guard is on, not while paused.',
  pause: 'Pause Focus Guard for 1 hour',
  resume: 'Resume Focus Guard',
  rulesTitle: 'What counts as distracting',
  rulesHint:
    'Rules are checked top to bottom and the first match wins. Patterns are case-insensitive pieces of text; use a|b for either, ^ at the start or $ at the end to anchor. A rule with only a window title applies to web browsers (tab titles carry the site name); add an app name to match other programs.',
  addRule: 'Add rule',
  resetRules: 'Reset to defaults',
  scope: {
    browser: 'Browser tab titles (site names)',
    app: 'The program itself',
    both: 'The program and its window title',
    none: 'Needs an app name or a title to match anything',
  },
} as const;
const SCOPE_TEXT = TEXT.scope;
/* ---- end of Focus Guard tab strings ---- */

/** Local, in-memory facts only: what is read, what is kept. Shown above everything else. */
const PrivacyNote = memo(function PrivacyNote(props: { caps: FocusCaps | null }) {
  const { caps } = props;
  return (
    <div className="focus-privacy" role="note" data-testid="focus-privacy">
      <strong>{TEXT.privacyTitle}</strong>
      <p>{TEXT.privacy}</p>
      {caps?.platform === 'macos' && (
        <p>
          {TEXT.macosNote} {caps.titles ? TEXT.macosOn : TEXT.macosOff}
        </p>
      )}
      {caps?.platform === 'linux' && <p>{TEXT.linuxNote}</p>}
    </div>
  );
});

function minutesText(n: number): string {
  if (n >= 60) return `${Math.floor(n / 60)} h ${Math.round(n % 60)} min`;
  return `${n % 1 === 0 ? n : n.toFixed(1)} min`;
}

const TodayPanel = memo(function TodayPanel() {
  const { bridge, toast, settings } = useCtx();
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
      () => toast('Could not change the pause', false),
    );
  };
  const total = FOCUS_CATEGORIES.reduce((n, c) => n + today.minutes[c], 0);

  return (
    <div className="group" data-testid="focus-today">
      <h3 className="focus-h">Today{today.day ? ` (${today.day})` : ''}</h3>
      <p className="hint">{TEXT.todayHint}</p>
      <table className="focus-table">
        <tbody>
          {FOCUS_CATEGORIES.map((c) => (
            <tr key={c} className={today.active === c ? 'now' : undefined}>
              <th scope="row">{FOCUS_LABEL[c].label}</th>
              <td data-testid={`today-${c}`}>{minutesText(today.minutes[c])}</td>
              <td className="hint">{today.active === c ? 'in front now' : ''}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">Total</th>
            <td data-testid="today-total">{minutesText(total)}</td>
            <td />
          </tr>
          <tr>
            <th scope="row">Nudges</th>
            <td data-testid="today-nudges">{today.nudges}</td>
            <td className="hint">{today.visits} visit(s), {today.closes} tab(s) closed</td>
          </tr>
        </tbody>
      </table>
      <div className="actions">
        <button type="button" className="btn" disabled={!settings.focus.enabled} onClick={togglePause}>
          {paused ? TEXT.resume : TEXT.pause}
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
  const [app, setApp] = useState(rule.app);
  const [title, setTitle] = useState(rule.title);
  useEffect(() => setApp(rule.app), [rule.app]);
  useEffect(() => setTitle(rule.title), [rule.title]);
  const base = `rule-${rule.id}`;
  return (
    <div className="focus-rule" data-testid="focus-rule">
      <input
        type="checkbox"
        aria-label="Rule enabled"
        checked={rule.enabled}
        onChange={(e) => onChange(rule.id, { enabled: e.target.checked })}
      />
      <select
        className="input"
        aria-label="Category"
        value={rule.category}
        onChange={(e) => onChange(rule.id, { category: e.target.value as FocusCategory })}
      >
        {FOCUS_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {FOCUS_LABEL[c].label}
          </option>
        ))}
      </select>
      <input
        id={`${base}-app`}
        className="input"
        aria-label="App name contains"
        placeholder="app name"
        maxLength={RULE_PATTERN_MAX}
        value={app}
        onChange={(e) => setApp(e.target.value)}
        onBlur={() => app !== rule.app && onChange(rule.id, { app: app.trim() })}
      />
      <input
        id={`${base}-title`}
        className="input"
        aria-label="Window title contains"
        placeholder="window title"
        maxLength={RULE_PATTERN_MAX}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => title !== rule.title && onChange(rule.id, { title: title.trim() })}
      />
      <button type="button" className="btn" aria-label="Delete rule" onClick={() => onRemove(rule.id)}>
        Delete
      </button>
      <span className="hint focus-scope">{SCOPE_TEXT[ruleScope(rule)]}</span>
    </div>
  );
});

const RulesGroup = memo(function RulesGroup() {
  const { settings, save } = useCtx();
  const rules = settings.focus.rules;
  const setRules = (next: FocusRule[]): void => save((s) => ({ focus: { ...s.focus, rules: next } }));
  const change = (id: string, c: Partial<FocusRule>): void => setRules(updateRule(settings.focus.rules, id, c));
  const remove = (id: string): void => setRules(removeRule(settings.focus.rules, id));
  return (
    <div className="group" data-testid="focus-rules">
      <h3 className="focus-h">{TEXT.rulesTitle}</h3>
      <p className="hint">{TEXT.rulesHint}</p>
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
          {TEXT.addRule}
        </button>
        <button type="button" className="btn" onClick={() => setRules(structuredClone(DEFAULT_FOCUS_RULES))}>
          {TEXT.resetRules}
        </button>
      </div>
    </div>
  );
});

export const FocusTab = memo(function FocusTab() {
  const { settings, save, bridge } = useCtx();
  const f = settings.focus;
  const [caps, setCaps] = useState<FocusCaps | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  useEffect(() => {
    bridge.focusCaps?.().then(setCaps, () => undefined);
  }, [bridge]);
  const patch = (change: Partial<typeof f>): void => save((s) => ({ focus: { ...s.focus, ...change } }));

  return (
    <Section title={TEXT.title} intro={TEXT.intro}>
      <PrivacyNote caps={caps} />

      <Toggle
        label={TEXT.enable}
        hint={TEXT.enableHint}
        checked={f.enabled}
        onChange={(on) => patch({ enabled: on })}
      />

      <div className="group">
        <h3 className="focus-h">{TEXT.budgetsTitle}</h3>
        <p className="hint">{TEXT.budgetsHint}</p>
        {FOCUS_CATEGORIES.map((c) => (
          <NumberField
            key={c}
            label={FOCUS_LABEL[c].label}
            hint={FOCUS_LABEL[c].hint}
            value={f.budgets[c]}
            min={FOCUS_BUDGET_RANGE.min}
            max={FOCUS_BUDGET_RANGE.max}
            unit="min"
            onCommit={(n) => save((s) => ({ focus: { ...s.focus, budgets: { ...s.focus.budgets, [c]: n } } }))}
          />
        ))}
        <NumberField
          label={TEXT.dailyLabel}
          hint={TEXT.dailyHint}
          value={f.dailyTotalMin}
          min={FOCUS_DAILY_RANGE.min}
          max={FOCUS_DAILY_RANGE.max}
          unit="min"
          onCommit={(n) => patch({ dailyTotalMin: n })}
        />
        <p className="hint">{TEXT.escalation}</p>
      </div>

      <div className="group">
        <Toggle
          label={TEXT.closeLabel}
          hint={TEXT.closeHint}
          checked={f.closeTab}
          disabled={caps !== null && !caps.canClose}
          onChange={(on) => (on ? setConfirmClose(true) : patch({ closeTab: false }))}
        />
        {caps !== null && !caps.canClose && (
          <p className="hint">{TEXT.closeUnavailable}</p>
        )}
      </div>

      <TodayPanel />
      <RulesGroup />

      <ConfirmDialog
        open={confirmClose}
        title={TEXT.closeDialogTitle}
        body={<p>{TEXT.closeDialogBody}</p>}
        confirmLabel={TEXT.closeDialogConfirm}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          patch({ closeTab: true });
        }}
      />
    </Section>
  );
});
