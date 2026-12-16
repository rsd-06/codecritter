import { DEFAULT_SETTINGS } from '@shared/defaults';
import {
  DEFAULT_FOCUS,
  DEFAULT_FOCUS_RULES,
  FOCUS_CATEGORIES,
  newRule,
  removeRule,
  ruleScope,
  updateRule,
  type FocusAction,
} from '@shared/focus';
import type { CharacterId, Settings } from '@shared/types';
import { describe, expect, it } from 'vitest';
import { FocusUi } from '../engine/focusUi';
import { layoutText } from '../engine/font';
import { defaultPoseState } from '../engine/types';
import { Brain, type Sinks } from './brain';
import { FOCUS_STRINGS, WHAT, formatFocus, type FocusStringKey } from './focusStrings';
import { shrinkFor } from './focus';

const CHARS: CharacterId[] = ['stitch', 'yoda', 'cat', 'dog'];

function rig(patch: Partial<Settings> = {}) {
  let T = 1000;
  const log = { bubbles: [] as string[], sounds: [] as string[], hides: 0 };
  const pose = defaultPoseState();
  // a bubble is "active" for its time to live, like the real one
  let bubbleUntil = 0;
  const sinks: Sinks = {
    pose,
    head: () => ({ x: 64, y: 76 }),
    bubble: {
      show: (_k, text, ttlMs) => {
        log.bubbles.push(text);
        bubbleUntil = T + ttlMs / 1000;
      },
      hide: () => {
        log.hides++;
        bubbleUntil = 0;
      },
      update: () => undefined,
      animating: false,
      timeToChange: Infinity,
      get active() {
        return T < bubbleUntil;
      },
    },
    particles: { emit: () => undefined, update: () => undefined, fastCount: 0 },
    sound: {
      speak: () => undefined,
      play: (name) => log.sounds.push(name),
      purr: () => undefined,
    },
    setPomodoro: () => undefined,
    setNote: () => undefined,
  };
  let seed = 3;
  const rng = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const settings: Settings = { ...DEFAULT_SETTINGS, userName: 'Sam', ...patch };
  const brain = new Brain(sinks, { now: () => T, epoch: () => 1_700_000_000_000 + T * 1000, hour: () => 12, rng, settings });
  const ui = new FocusUi();
  const actions: FocusAction[] = [];
  brain.focus.attach(ui, (a) => actions.push(a));
  const advance = (sec: number): void => {
    let left = sec;
    while (left > 1e-9) {
      const dt = Math.min(1 / 12, left);
      T += dt;
      brain.update(dt);
      left -= dt;
    }
  };
  return { brain, log, pose, ui, actions, advance };
}

describe('Focus Guard director', () => {
  it('a nudge shows one in-voice bubble with the minutes, then lets go', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'nudge', category: 'shortVideo', minutes: 10, daily: false });
    expect(r.log.bubbles).toHaveLength(1);
    expect(r.log.bubbles[0]).toMatch(/10|scrolling|Scroll/i);
    expect(r.log.sounds).toContain('reminder');
    r.advance(0.2);
    expect(r.brain.stateId).toBe('focus');
    expect(r.pose.scale).toBeGreaterThan(0.9); // a nudge does not shrink the critter
    r.advance(6);
    expect(r.brain.stateId).not.toBe('focus');
  });

  it('a visit shrinks the critter to title-bar size, antics at the edge, and grows back at home', () => {
    const r = rig({ scale: 2 });
    r.brain.handleFocus({ kind: 'visit-start', category: 'video', closable: false });
    r.advance(1.5);
    expect(r.brain.stateId).toBe('focus');
    expect(r.brain.focus.phase).toBe('travel');
    expect(r.pose.scale).toBeCloseTo(shrinkFor(2), 1);
    r.brain.handleFocus({ kind: 'arrived' });
    expect(r.brain.focus.phase).toBe('antics');
    const seen = new Set<string>();
    for (let n = 0; n < 150; n++) {
      r.advance(0.2);
      seen.add(`${r.pose.pose}|${r.pose.paws}|${String(r.pose.expression)}`);
    }
    expect(seen.size).toBeGreaterThan(4); // hops, waves, wiggles, peeks, stares
    expect(r.log.bubbles.length).toBeGreaterThanOrEqual(2); // arrival line + a later nag
    r.brain.handleFocus({ kind: 'visit-end', reason: 'back' });
    expect(r.brain.focus.phase).toBe('leaving');
    r.advance(1);
    expect(r.pose.scale).toBeCloseTo(shrinkFor(2), 1); // still small while walking home
    r.brain.handleFocus({ kind: 'home' });
    r.advance(2);
    expect(r.brain.focus.phase).toBe('idle');
    expect(r.pose.scale).toBeGreaterThan(0.95);
  });

  it('never stays shrunk forever if the shell never says home', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'games', closable: false });
    r.advance(8); // travel failsafe -> antics
    expect(r.brain.focus.phase).toBe('antics');
    r.brain.handleFocus({ kind: 'visit-end', reason: 'left' });
    r.advance(9);
    expect(r.brain.focus.phase).toBe('idle');
  });

  it('on the window edge the Stop nudging / 5 more min buttons stay up; pressing one tells the shell', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'shortVideo', closable: false });
    r.brain.handleFocus({ kind: 'arrived' });
    r.advance(5); // the arrival line has had its say
    expect(r.ui.view).toEqual({ kind: 'buttons', stop: 'Stop nudging', snooze: '5 more min' });
    r.advance(10);
    expect(r.ui.view?.kind).toBe('buttons'); // still there: no timeout
    r.brain.focus.press('stop');
    expect(r.actions).toEqual(['stop']);
    // once the snooze is used up the +5 button is not offered
    r.brain.handleFocus({ kind: 'visit-start', category: 'shortVideo', closable: false, canSnooze: false });
    r.brain.handleFocus({ kind: 'arrived' });
    r.advance(5);
    expect(r.ui.view).toEqual({ kind: 'buttons', stop: 'Stop nudging', snooze: null });
    r.brain.handleFocus({ kind: 'visit-end', reason: 'stop' });
    expect(r.brain.focus.phase).toBe('leaving');
    expect(r.log.bubbles.at(-1)).toBeTruthy();
    r.advance(0.2);
    expect(r.ui.view).toBeNull();
  });

  it('a speech bubble briefly takes the place of the buttons; clicking the critter clears it', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'shortVideo', closable: false });
    r.brain.handleFocus({ kind: 'arrived' });
    r.advance(0.5);
    expect(r.ui.view).toBeNull(); // the arrival line is showing
    r.brain.acknowledge(); // what main.ts does on a click / petting
    expect(r.log.hides).toBeGreaterThan(0);
  });

  it('patrols: marches along the edge leaning the way it walks, then antics at the end', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'video', closable: false });
    r.brain.handleFocus({ kind: 'patrol', dir: 1, ms: 3000 }); // the first leg also means "arrived"
    expect(r.brain.focus.phase).toBe('antics');
    expect(r.brain.focus.walking).toBe(true);
    r.advance(1);
    expect(r.brain.i.bend).toBe(2);
    expect(r.pose.expression).toBe('determined');
    r.brain.handleFocus({ kind: 'patrol', dir: -1, ms: 3000 });
    r.advance(0.5);
    expect(r.brain.i.bend).toBe(-2);
    r.advance(3);
    expect(r.brain.focus.walking).toBe(false);
  });

  it('the close countdown is a visible panel that a click cancels', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'video', closable: true });
    r.brain.handleFocus({ kind: 'arrived' });
    r.advance(1);
    r.brain.handleFocus({ kind: 'close-countdown', seconds: 10 });
    r.advance(0.3);
    expect(r.brain.focus.phase).toBe('countdown');
    let v = r.ui.view;
    expect(v?.kind).toBe('countdown');
    if (v?.kind === 'countdown') expect(v.title).toBe('Closing tab in 10');
    r.advance(4);
    v = r.ui.view;
    if (v?.kind === 'countdown') {
      expect(v.title).toBe('Closing tab in 6');
      expect(v.progress).toBeGreaterThan(0.3);
    }
    r.brain.acknowledge(); // clicking the critter cancels
    expect(r.actions).toEqual(['cancel']);
    r.brain.handleFocus({ kind: 'close-cancelled' });
    expect(r.brain.focus.phase).toBe('antics');
    r.advance(0.3);
    expect(r.ui.view).toBeNull();
  });

  it('a closed tab ends in a proud face, then home', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'video', closable: true });
    r.brain.handleFocus({ kind: 'arrived' });
    r.brain.handleFocus({ kind: 'close-countdown', seconds: 10 });
    r.brain.handleFocus({ kind: 'closed' });
    r.brain.handleFocus({ kind: 'visit-end', reason: 'closed' });
    r.advance(0.5);
    expect(String(r.pose.expression)).toBe('proud');
    r.brain.handleFocus({ kind: 'home' });
    r.advance(1);
    expect(r.brain.focus.phase).toBe('idle');
  });

  it('a nudge never interrupts a visit already under way', () => {
    const r = rig();
    r.brain.handleFocus({ kind: 'visit-start', category: 'video', closable: false });
    const n = r.log.bubbles.length;
    r.brain.handleFocus({ kind: 'nudge', category: 'video', minutes: 30, daily: false });
    expect(r.log.bubbles.length).toBe(n);
    expect(r.brain.focus.phase).toBe('travel');
  });

  it('perches at one clear size (80 px canvas) at any pet size, never bigger than the pet', () => {
    expect(64 * 2 * shrinkFor(2)).toBeCloseTo(80, 5);
    expect(64 * 3 * shrinkFor(3)).toBeCloseTo(80, 5);
    expect(shrinkFor(1)).toBe(1);
    expect(shrinkFor(4)).toBe(0.4);
  });
});

describe('Focus Guard on-stage widget', () => {
  function drawn(view: FocusUi['view']) {
    const ui = new FocusUi();
    ui.view = view;
    const ctx = { fillStyle: '', fillRect: () => undefined } as unknown as CanvasRenderingContext2D;
    ui.draw(ctx, 64, 80);
    return ui;
  }
  it('buttons are hit-testable and map to their actions', () => {
    const ui = drawn({ kind: 'buttons', stop: 'Stop nudging', snooze: '5 more min' });
    expect(drawn({ kind: 'buttons', stop: 'Stop nudging', snooze: null }).buttonAt(64, 72)).not.toBe('snooze');
    let back: FocusAction | null = null;
    let at: [number, number] = [-1, -1];
    let snooze: FocusAction | null = null;
    for (let y = 0; y < 112; y++) {
      for (let x = 0; x < 128; x++) {
        const id = ui.buttonAt(x, y);
        if (id === 'stop') {
          back = id;
          at = [x, y];
        }
        if (id === 'snooze') snooze = id;
      }
    }
    expect([back, snooze]).toEqual(['stop', 'snooze']);
    expect(ui.hit(at[0], at[1])).toBe(true);
    expect(ui.hit(2, 2)).toBe(false);
    expect(ui.press(2, 2)).toBeNull();
  });
  it('nothing is clickable without a view; the countdown panel presses as cancel', () => {
    const none = drawn(null);
    expect(none.hit(64, 60)).toBe(false);
    const cd = drawn({ kind: 'countdown', title: 'Closing tab in 7', hint: 'Click me to stop!', progress: 0.3 });
    expect(cd.press(64, 60)).toBe('cancel');
  });
});

describe('Focus Guard strings', () => {
  const KEYS = Object.keys(FOCUS_STRINGS.stitch) as FocusStringKey[];
  it('every character has 3+ variants for every key', () => {
    for (const c of CHARS) {
      for (const k of KEYS) expect(FOCUS_STRINGS[c][k].length, `${c}.${k}`).toBeGreaterThanOrEqual(3);
    }
  });
  it('every filled-in line fits a two line bubble (<= 44 chars) with a name and 3 digit minutes', () => {
    for (const c of CHARS) {
      for (const k of KEYS) {
        for (const tpl of FOCUS_STRINGS[c][k]) {
          for (const what of Object.values(WHAT)) {
            const text = formatFocus(tpl, { name: 'Sam', min: 120, what, n: 10 });
            const hint = k === 'hint';
            expect(text.length, `${c}.${k}: ${text}`).toBeLessThanOrEqual(hint ? 26 : 44);
            if (!hint) {
              const block = layoutText(text, 100, 2);
              expect(block.lines.join(' '), `${c}.${k} truncated`).toBe(text);
            }
          }
        }
      }
    }
  });
  it('lines still read without a name and never leave a token behind', () => {
    for (const c of CHARS) {
      for (const k of KEYS) {
        for (const tpl of FOCUS_STRINGS[c][k]) {
          const text = formatFocus(tpl, { name: '', min: 10, what: 'scrolling', n: 5 });
          expect(text, `${c}.${k}`).not.toMatch(/[{}]/);
          expect(text.length).toBeGreaterThan(3);
        }
      }
    }
  });
  it('Yoda speaks in object-subject-verb order and the cat stays deadpan', () => {
    expect(FOCUS_STRINGS.yoda.nudge.some((s) => /you have been|you are|you must/.test(s))).toBe(true);
    expect(FOCUS_STRINGS.cat.back.join(' ')).toMatch(/Work|work/);
  });
});

describe('Focus Guard shared defaults', () => {
  it('is off by default, with sensible budgets and closing tabs off', () => {
    expect(DEFAULT_FOCUS.enabled).toBe(false);
    expect(DEFAULT_FOCUS.closeTab).toBe(false);
    expect(DEFAULT_FOCUS.budgets).toEqual({ shortVideo: 10, video: 30, games: 20 });
    expect(DEFAULT_SETTINGS.focus).toBe(DEFAULT_FOCUS);
  });
  it('default rules have unique ids, valid categories and cover every category', () => {
    const ids = DEFAULT_FOCUS_RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of DEFAULT_FOCUS_RULES) {
      expect(FOCUS_CATEGORIES).toContain(r.category);
      expect(r.app || r.title).toBeTruthy();
    }
    for (const c of FOCUS_CATEGORIES) expect(DEFAULT_FOCUS_RULES.some((r) => r.category === c)).toBe(true);
    // shorts must come before the general YouTube rule (first match wins)
    const i = (id: string): number => ids.indexOf(id);
    expect(i('sv-yt-shorts')).toBeLessThan(i('v-youtube'));
  });
  it('rule list helpers', () => {
    let list = DEFAULT_FOCUS_RULES.slice();
    list = updateRule(list, 'sv-tiktok', { enabled: false });
    expect(list.find((r) => r.id === 'sv-tiktok')?.enabled).toBe(false);
    list = removeRule(list, 'sv-tiktok');
    expect(list.some((r) => r.id === 'sv-tiktok')).toBe(false);
    expect(DEFAULT_FOCUS_RULES.find((r) => r.id === 'sv-tiktok')?.enabled).toBe(true); // original untouched
    expect(ruleScope(newRule('x'))).toBe('none');
    expect(ruleScope({ ...newRule('x'), title: 'a' })).toBe('browser');
    expect(ruleScope({ ...newRule('x'), app: 'a' })).toBe('app');
    expect(ruleScope({ ...newRule('x'), app: 'a', title: 'b' })).toBe('both');
  });
});
