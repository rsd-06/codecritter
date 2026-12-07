// Reactions, Reminders, Pomodoro, Messages tabs.
import { memo, useEffect, useRef, useState } from 'react';
import type { CustomMessage, PomodoroState, Settings } from '@shared/types';
import { useT, type MessageKey } from '../i18n';
import {
  MESSAGE_ERROR_KEYS,
  MESSAGE_MAX,
  NOTE_MAX,
  fmtClock,
  isHHMM,
  makeId,
  newMessage,
  pomodoroPatch,
  reactionPatch,
  reminderPatch,
  removeMessage,
  savableMessages,
  trimNote,
  upsertMessage,
  validateMessage,
} from './helpers';
import { NumberField, Section, Slider, Toggle, useCtx, useDraft, useVisible } from './ui';

const REACTIONS = [
  ['eyeFollow', 'reaction.eyeFollow', 'reaction.eyeFollow.hint'],
  ['hunt', 'reaction.hunt', 'reaction.hunt.hint'],
  ['purr', 'reaction.purr', 'reaction.purr.hint'],
  ['knead', 'reaction.knead', 'reaction.knead.hint'],
  ['overheat', 'reaction.overheat', 'reaction.overheat.hint'],
  ['paper', 'reaction.paper', 'reaction.paper.hint'],
  ['drag', 'reaction.drag', 'reaction.drag.hint'],
  ['sleep', 'reaction.sleep', 'reaction.sleep.hint'],
] as const satisfies readonly (readonly [keyof Settings['reactions'], MessageKey, MessageKey])[];

export const ReactionsTab = memo(function ReactionsTab() {
  const { settings, save } = useCtx();
  const t = useT();
  return (
    <Section title={t('reactions.title')} intro={t('reactions.intro')}>
      {REACTIONS.map(([key, label, hint]) => (
        <Toggle
          key={key}
          label={t(label)}
          hint={t(hint)}
          checked={settings.reactions[key]}
          onChange={(on) => save((s) => reactionPatch(s, key, on))}
        />
      ))}
      <Slider
        label={t('reactions.threshold')}
        hint={t('reactions.threshold.hint')}
        value={settings.overheatKps}
        min={3}
        max={20}
        step={1}
        format={(n) => t('reactions.keysPerSec', { n })}
        onCommit={(n) => save({ overheatKps: n })}
      />
    </Section>
  );
});

export const RemindersTab = memo(function RemindersTab() {
  const { settings, save, bridge, toast } = useCtx();
  const t = useT();
  const test = (kind: 'stretch' | 'water'): void => {
    bridge.testReminder(kind).then(
      () => toast(t(kind === 'stretch' ? 'reminders.sent.stretch' : 'reminders.sent.water')),
      () => toast(t('reminders.testFailed'), false),
    );
  };
  return (
    <Section title={t('reminders.title')} intro={t('reminders.intro')}>
      {(['stretch', 'water'] as const).map((k) => (
        <div key={k} className="group">
          <Toggle
            label={t(k === 'stretch' ? 'reminders.stretch' : 'reminders.water')}
            hint={t(k === 'stretch' ? 'reminders.stretch.hint' : 'reminders.water.hint')}
            checked={settings.reminders[k].enabled}
            onChange={(on) => save((s) => reminderPatch(s, k, { enabled: on }))}
          />
          <NumberField
            label={t('reminders.every')}
            unit={t('unit.minutes', { n: settings.reminders[k].everyMin })}
            value={settings.reminders[k].everyMin}
            min={1}
            max={480}
            onCommit={(n) => save((s) => reminderPatch(s, k, { everyMin: n }))}
          />
          <div className="actions">
            <button type="button" className="btn" onClick={() => test(k)}>
              {t(k === 'stretch' ? 'reminders.test.stretch' : 'reminders.test.water')}
            </button>
          </div>
        </div>
      ))}
    </Section>
  );
});

const IDLE: PomodoroState = {
  phase: 'idle',
  endsAt: null,
  cycle: 0,
  paused: false,
  remainingMs: 0,
};
const PHASE_LABEL = {
  idle: 'pomodoro.phase.idle',
  focus: 'pomodoro.phase.focus',
  break: 'pomodoro.phase.break',
  longBreak: 'pomodoro.phase.longBreak',
} as const satisfies Record<PomodoroState['phase'], MessageKey>;

export const PomodoroTab = memo(function PomodoroTab() {
  const { settings, save, bridge, toast } = useCtx();
  const t = useT();
  const [state, setState] = useState<PomodoroState>(IDLE);
  const [now, setNow] = useState(() => Date.now());
  const visible = useVisible();
  const p = settings.pomodoro;

  // Load the real state on mount (tray-started sessions) and follow main's pushes.
  useEffect(() => {
    let alive = true;
    bridge.pomodoroState().then(
      (s) => alive && setState(s),
      () => undefined,
    );
    const off = bridge.onPomodoro((s) => {
      setState(s);
      setNow(Date.now());
    });
    return () => {
      alive = false;
      off();
    };
  }, [bridge]);

  // Display-only countdown: re-render once a second from state.endsAt while visible.
  useEffect(() => {
    if (!visible || state.phase === 'idle' || state.paused) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [visible, state.phase, state.paused]);

  const cmd = (c: Parameters<typeof bridge.pomodoro>[0]): void => {
    bridge.pomodoro(c).then(
      (s) => {
        setState(s);
        setNow(Date.now());
      },
      () => toast(t('pomodoro.failed'), false),
    );
  };
  const remaining = state.paused || state.endsAt === null ? state.remainingMs : state.endsAt - now;
  const running = state.phase !== 'idle';
  return (
    <Section title={t('pomodoro.title')} intro={t('pomodoro.intro')}>
      <div className="pomo-card" aria-live="off">
        <span className="pomo-phase">{t(PHASE_LABEL[state.phase])}</span>
        <span className="pomo-clock" role="timer">
          {running ? fmtClock(remaining) : '--:--'}
        </span>
        <span className="pomo-sub">
          {running
            ? t(state.paused ? 'pomodoro.cyclePaused' : 'pomodoro.cycle', { n: state.cycle })
            : t('pomodoro.notRunning')}
        </span>
      </div>
      <div className="actions">
        {!running && (
          <button type="button" className="btn primary" onClick={() => cmd('start')}>
            {t('pomodoro.start')}
          </button>
        )}
        {running && !state.paused && (
          <button type="button" className="btn" onClick={() => cmd('pause')}>
            {t('pomodoro.pause')}
          </button>
        )}
        {running && state.paused && (
          <button type="button" className="btn primary" onClick={() => cmd('resume')}>
            {t('pomodoro.resume')}
          </button>
        )}
        <button type="button" className="btn" disabled={!running} onClick={() => cmd('skip')}>
          {t('pomodoro.skip')}
        </button>
        <button type="button" className="btn" disabled={!running} onClick={() => cmd('stop')}>
          {t('pomodoro.stop')}
        </button>
      </div>
      <NumberField
        label={t('pomodoro.phase.focus')}
        unit={t('unit.minutes', { n: p.focusMin })}
        value={p.focusMin}
        min={1}
        max={180}
        onCommit={(n) => save((s) => pomodoroPatch(s, { focusMin: n }))}
      />
      <NumberField
        label={t('pomodoro.phase.break')}
        unit={t('unit.minutes', { n: p.breakMin })}
        value={p.breakMin}
        min={1}
        max={60}
        onCommit={(n) => save((s) => pomodoroPatch(s, { breakMin: n }))}
      />
      <NumberField
        label={t('pomodoro.phase.longBreak')}
        unit={t('unit.minutes', { n: p.longBreakMin })}
        value={p.longBreakMin}
        min={1}
        max={120}
        onCommit={(n) => save((s) => pomodoroPatch(s, { longBreakMin: n }))}
      />
      <NumberField
        label={t('pomodoro.cyclesBeforeLong')}
        value={p.cyclesBeforeLong}
        min={1}
        max={12}
        onCommit={(n) => save((s) => pomodoroPatch(s, { cyclesBeforeLong: n }))}
      />
    </Section>
  );
});

const REPEAT_LABEL = {
  once: 'messages.repeat.once',
  daily: 'messages.repeat.daily',
  weekdays: 'messages.repeat.weekdays',
} as const satisfies Record<CustomMessage['repeat'], MessageKey>;

function MessageRow(props: {
  m: CustomMessage;
  onChange: (m: CustomMessage) => void;
  onDelete: (id: string) => void;
}) {
  const { m } = props;
  const t = useT();
  const err = validateMessage(m);
  const base = `msg-${m.id}`;
  return (
    <li className={err ? 'msg invalid' : 'msg'}>
      <div className="msg-main">
        <label htmlFor={`${base}-time`} className="sr">
          {t('messages.time')}
        </label>
        <input
          id={`${base}-time`}
          type="time"
          className="input time"
          value={isHHMM(m.time) ? m.time : ''}
          onChange={(e) => props.onChange({ ...m, time: e.target.value })}
        />
        <label htmlFor={`${base}-text`} className="sr">
          {t('messages.text')}
        </label>
        <input
          id={`${base}-text`}
          className="input grow"
          value={m.text}
          maxLength={MESSAGE_MAX}
          placeholder={t('messages.placeholder')}
          onChange={(e) => props.onChange({ ...m, text: e.target.value })}
        />
        <label htmlFor={`${base}-rep`} className="sr">
          {t('messages.repeat')}
        </label>
        <select
          id={`${base}-rep`}
          className="input"
          value={m.repeat}
          onChange={(e) =>
            props.onChange({ ...m, repeat: e.target.value as CustomMessage['repeat'] })
          }
        >
          {(Object.keys(REPEAT_LABEL) as CustomMessage['repeat'][]).map((r) => (
            <option key={r} value={r}>
              {t(REPEAT_LABEL[r])}
            </option>
          ))}
        </select>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          aria-label={t('messages.enabled')}
          checked={m.enabled}
          onChange={(e) => props.onChange({ ...m, enabled: e.target.checked })}
        />
        <button
          type="button"
          className="btn danger"
          aria-label={t('messages.deleteLabel', { label: m.text || m.time })}
          onClick={() => props.onDelete(m.id)}
        >
          {t('common.delete')}
        </button>
      </div>
      {err && (
        <p className="hint err">
          {t('messages.errorLine', { error: t(MESSAGE_ERROR_KEYS[err], { max: MESSAGE_MAX }) })}
        </p>
      )}
    </li>
  );
}

function PinnedNote() {
  const { settings, save } = useCtx();
  const t = useT();
  const { draft, onChange, onBlur } = useDraft<string>(
    settings.pinnedNote,
    (s) => s,
    (s) => trimNote(s),
    (s) => save({ pinnedNote: s }),
  );
  return (
    <div className="group">
      <label htmlFor="note" className="block-label">
        {t('note.title')}
      </label>
      <p className="hint">{t('note.hint')}</p>
      <textarea
        id="note"
        className="input area"
        rows={2}
        maxLength={NOTE_MAX}
        value={draft}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
      <div className="actions between">
        <span className="hint">
          {draft.length}/{NOTE_MAX}
        </span>
        <button
          type="button"
          className="btn"
          disabled={!draft && !settings.pinnedNote}
          onClick={() => {
            onChange('');
            save({ pinnedNote: '' });
          }}
        >
          {t('note.clear')}
        </button>
      </div>
    </div>
  );
}

export const MessagesTab = memo(function MessagesTab() {
  const { settings, save } = useCtx();
  const t = useT();
  // Local drafts so half-typed/invalid rows survive; only valid rows are persisted.
  const [list, setList] = useState<CustomMessage[]>(settings.messages);
  const listRef = useRef(list);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef(false);

  const persist = (): void => {
    clearTimeout(timer.current);
    if (!pending.current) return;
    pending.current = false;
    save({ messages: savableMessages(listRef.current) });
  };
  const update = (next: CustomMessage[], immediate = false): void => {
    listRef.current = next;
    setList(next);
    pending.current = true;
    clearTimeout(timer.current);
    if (immediate) persist();
    else timer.current = setTimeout(persist, 300);
  };
  const persistRef = useRef(persist);
  persistRef.current = persist;
  useEffect(() => () => persistRef.current(), []);
  // Messages changed elsewhere (a 'once' message disabling itself, sync folder, import): adopt them unless
  // we have unsaved local edits. Compared as saved rows so half-typed invalid drafts do not trigger a reset.
  useEffect(() => {
    if (pending.current) return;
    if (JSON.stringify(savableMessages(listRef.current)) === JSON.stringify(settings.messages))
      return;
    listRef.current = settings.messages;
    setList(settings.messages);
  }, [settings.messages]);

  return (
    <Section title={t('messages.title')} intro={t('messages.intro')}>
      {list.length === 0 && <p className="empty">{t('messages.empty')}</p>}
      <ul className="msg-list">
        {list.map((m) => (
          <MessageRow
            key={m.id}
            m={m}
            onChange={(nm) =>
              update(
                upsertMessage(listRef.current, nm),
                nm.enabled !== m.enabled || nm.repeat !== m.repeat,
              )
            }
            onDelete={(id) => update(removeMessage(listRef.current, id), true)}
          />
        ))}
      </ul>
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => update(upsertMessage(listRef.current, newMessage(makeId())))}
        >
          {t('messages.add')}
        </button>
      </div>
      <PinnedNote />
    </Section>
  );
});
