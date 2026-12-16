// Focus Guard director (pure TS, no DOM): turns shell events (`critter:focus`: a category and counters, never a
// title) into the critter's behaviour. The shell moves the overlay window; this decides how the critter looks:
// nudge bubble, shrinking to title-bar size, travel bob, walking back and forth along the window edge with
// antics at each end, the always-on "Stop nudging" / "5 more min" buttons, close countdown, return.
// Everything uses existing expressions, poses and engine effects (no new art).
import type { FocusAction, FocusCategory, FocusEvent } from '@shared/focus';
import type { FocusUiView } from '../engine/focusUi';
import type { Brain } from './brain';
import { WHAT, pickFocus, type FocusStringKey } from './focusStrings';

export type FocusPhase = 'idle' | 'nudge' | 'travel' | 'antics' | 'countdown' | 'leaving';
type Antic = 'hop' | 'wave' | 'wiggle' | 'peek' | 'stare';

const ANTICS: readonly Antic[] = ['hop', 'wave', 'wiggle', 'peek', 'stare'];
const ANTIC_S: Record<Antic, number> = { hop: 1.3, wave: 2, wiggle: 1.6, peek: 2.4, stare: 2 };
const NUDGE_S = 4.5;
const TRAVEL_FAILSAFE_S = 6;
const LEAVE_FAILSAFE_S = 7;
/** Height the critter's 64 px canvas should have on the window edge (logical px): small enough to sit on a
 * browser's top bar, big enough to be clearly seen (about 60% of the default 2x pet). */
const PERCH_PX = 80;
const FIRST_NAG_S = 20;
const NAG_EVERY_S = 26;
const ANTIC_GAP_S = 0.8;

/** Size factor on the window edge: the same on-screen size at any pet size, never bigger than the pet itself. */
export function shrinkFor(scale: number): number {
  return Math.min(1, Math.max(0.4, PERCH_PX / (64 * Math.max(1, scale))));
}

export class FocusDirector {
  phase: FocusPhase = 'idle';
  category: FocusCategory = 'shortVideo';
  closable = false;
  /** "5 more min" still on offer for this visit */
  canSnooze = true;
  /** why the visit ended (drives the face while walking home) */
  private endReason = 'back';
  private since = 0;
  private until = 0;
  /** a patrol leg is under way until then, heading `walkDir` */
  private walkUntil = 0;
  private walkDir: -1 | 1 = 1;
  private countdownEnd = 0;
  private countdownTotal = 10;
  private anticKind: Antic = 'hop';
  private anticStart = -1e9;
  private nextAntic = 0;
  private nextNag = 0;
  private arriveSaid = false;
  private lastCountdownSec = -1;
  private lastLine = new Map<FocusStringKey, number>();
  private onAction: (a: FocusAction) => void = () => undefined;
  private ui: { view: FocusUiView | null } | null = null;

  constructor(private readonly b: Brain) {}

  /** Wire the stage widget and the shell callback (overlay/main.ts). */
  attach(ui: { view: FocusUiView | null }, onAction: (a: FocusAction) => void): void {
    this.ui = ui;
    this.onAction = onAction;
  }

  private t(): number {
    return this.b.t();
  }

  /** a nudge / visit is in progress (timed phases that ran out fall back to idle here, even when the state is not selected) */
  active(): boolean {
    if (this.phase === 'idle') return false;
    const t = this.t();
    if ((this.phase === 'nudge' || this.phase === 'leaving') && t >= this.until) {
      this.phase = 'idle';
      return false;
    }
    return true;
  }

  /** the shell is mid-visit (the critter is away from home) */
  visiting(): boolean {
    return this.phase === 'travel' || this.phase === 'antics' || this.phase === 'countdown';
  }

  wants(): boolean {
    return this.active();
  }

  private say(key: FocusStringKey, vars: { min?: number; what?: string; n?: number } = {}, ms = 4200): void {
    const r = pickFocus(
      this.b.character,
      key,
      { name: this.b.name, what: WHAT[this.category], ...vars },
      this.b.rng,
      this.lastLine.get(key) ?? -1,
    );
    this.lastLine.set(key, r.index);
    this.b.say('speech', r.text, ms);
  }

  /* ------------------------------------------------------------ shell events ---- */

  handle(e: FocusEvent): void {
    const t = this.t();
    switch (e.kind) {
      case 'nudge':
        if (this.visiting()) return;
        this.category = e.category;
        this.phase = 'nudge';
        this.since = t;
        this.until = t + NUDGE_S;
        this.say(e.daily ? 'nudgeDaily' : 'nudge', { min: e.minutes, what: WHAT[e.category] }, 4500);
        this.b.sinks.sound.play('reminder', { level: 0 });
        this.b.hop(1);
        break;
      case 'visit-start': {
        // the nudge comes in the same breath: keep its bubble up while the critter sets off
        const fromNudge = this.phase === 'nudge';
        this.category = e.category;
        this.closable = e.closable;
        this.canSnooze = e.canSnooze ?? true;
        this.phase = 'travel';
        this.since = t;
        this.walkUntil = 0;
        this.arriveSaid = fromNudge;
        this.anticStart = -1e9;
        if (!fromNudge) this.hideBubble();
        this.b.sinks.sound.play('lift');
        break;
      }
      case 'patrol':
        if (this.phase === 'travel') this.arrive(t);
        if (this.phase !== 'antics') return;
        this.walkDir = e.dir;
        this.walkUntil = t + Math.max(0.2, e.ms / 1000);
        break;
      case 'arrived':
        if (this.phase === 'travel' || this.phase === 'nudge') this.arrive(t);
        break;
      case 'close-countdown':
        if (!this.visiting()) return;
        this.phase = 'countdown';
        this.countdownTotal = Math.max(1, e.seconds);
        this.countdownEnd = t + this.countdownTotal;
        this.lastCountdownSec = -1;
        this.walkUntil = 0;
        this.hideBubble();
        this.b.sinks.sound.play('reminder', { level: 0.4 });
        break;
      case 'close-cancelled':
        if (this.phase === 'countdown') {
          this.phase = 'antics';
          this.nextAntic = t + 0.5;
          this.say('cancelled', {}, 3200);
        }
        break;
      case 'closed':
        this.endReason = 'closed';
        this.phase = 'leaving';
        this.until = t + LEAVE_FAILSAFE_S;
        this.walkUntil = 0;
        this.say('closed', {}, 4200);
        this.b.burst('sparkle', 6);
        this.b.sinks.sound.play('pomodoroDone');
        break;
      case 'visit-end':
        this.walkUntil = 0;
        if (this.phase === 'idle' || (this.phase === 'nudge' && !this.visiting())) return;
        if (this.endReason !== 'closed' || e.reason !== 'closed') {
          this.endReason = e.reason;
          if (this.phase !== 'leaving') this.until = t + LEAVE_FAILSAFE_S;
          this.phase = 'leaving';
          if (e.reason === 'back' || e.reason === 'stop' || e.reason === 'snooze' || e.reason === 'left' || e.reason === 'dragged') {
            this.say(e.reason, {}, 3800);
          }
          if (e.reason === 'back') this.b.burst('heart', 4);
        }
        break;
      case 'home':
        if (this.phase === 'leaving' || this.phase === 'travel' || this.phase === 'antics' || this.phase === 'countdown') {
          this.phase = 'idle';
          this.walkUntil = 0;
        }
        break;
    }
    this.b.wake();
  }

  private arrive(t: number): void {
    this.phase = 'antics';
    this.nextAntic = t + 0.2;
    this.nextNag = t + FIRST_NAG_S;
    this.arriveSaid = false;
    this.until = t;
  }

  private hideBubble(): void {
    this.b.sinks.bubble.hide?.();
  }

  /* ------------------------------------------------------------ user ---- */

  /** The critter was clicked, petted or grabbed: during the countdown that cancels; on the edge it clears the
   * speech bubble so the buttons are in reach. */
  touch(): void {
    if (this.phase === 'countdown') {
      this.press('cancel');
    } else if (this.phase === 'antics') {
      this.hideBubble();
      this.b.wake();
    }
  }

  /** A stage button was pressed (or the countdown was clicked). */
  press(a: FocusAction): void {
    this.b.sinks.sound.play('click');
    this.onAction(a);
    this.b.wake();
  }

  /** On the window edge the buttons stay up the whole time (they give way only to a speech bubble). */
  get buttonsShown(): boolean {
    return this.phase === 'antics' && !this.b.bubbleActive();
  }

  /** mid patrol leg */
  get walking(): boolean {
    return this.phase === 'antics' && this.t() < this.walkUntil;
  }

  /** What the stage widget should show right now. */
  view(): FocusUiView | null {
    const t = this.t();
    if (this.phase === 'countdown') {
      const left = Math.max(0, this.countdownEnd - t);
      const sec = Math.ceil(left);
      const hint = pickFocus(this.b.character, 'hint', { name: this.b.name }, () => 0).text;
      return {
        kind: 'countdown',
        title: `Closing tab in ${sec}`,
        hint,
        progress: 1 - left / this.countdownTotal,
      };
    }
    if (this.buttonsShown) return { kind: 'buttons', stop: 'Stop nudging', snooze: this.canSnooze ? '5 more min' : null };
    return null;
  }

  /** Keeps the stage widget in step with the brain (called every tick). */
  sync(selected: boolean): void {
    if (this.ui) this.ui.view = selected ? this.view() : null;
  }

  /* ------------------------------------------------------------ simulation ---- */

  update(): void {
    const b = this.b;
    const t = this.t();
    const i = b.i;
    const small = shrinkFor(b.settings.scale);
    if (this.phase === 'nudge' && t >= this.until) {
      this.phase = 'idle';
      return;
    }
    if (this.phase === 'leaving' && t >= this.until) {
      this.phase = 'idle'; // the shell never said "home": do not stay shrunk forever
      return;
    }
    if (this.phase === 'travel' && t - this.since > TRAVEL_FAILSAFE_S) this.arrive(t);

    switch (this.phase) {
      case 'nudge':
        i.expression = 'worried';
        i.paws = 'wave';
        break;
      case 'travel':
        i.grow = small;
        i.expression = 'determined';
        i.paws = 'up';
        i.offY = -Math.round(Math.abs(Math.sin(t * 9)) * 3);
        break;
      case 'antics':
        i.grow = small;
        this.antics(t, i);
        break;
      case 'countdown': {
        i.grow = small;
        i.expression = 'determined';
        i.paws = 'up';
        i.wiggleX = Math.floor(t * 8) % 2 === 0 ? -1 : 1;
        const sec = Math.ceil(Math.max(0, this.countdownEnd - t));
        if (sec !== this.lastCountdownSec) {
          this.lastCountdownSec = sec;
          if (sec <= 3 && sec > 0) b.sinks.sound.play('agentWaiting');
        }
        break;
      }
      case 'leaving':
        i.grow = small;
        i.offY = -Math.round(Math.abs(Math.sin(t * 9)) * 3);
        if (this.endReason === 'closed') {
          i.expression = 'proud';
          i.paws = 'up';
        } else if (this.endReason === 'back') {
          i.expression = 'proud';
          i.paws = 'wave';
        } else {
          i.expression = 'happy';
          i.paws = 'down';
        }
        break;
      default:
    }
  }

  private antics(t: number, i: Brain['i']): void {
    const b = this.b;
    if (!this.arriveSaid && t - this.since >= 0 && this.phase === 'antics' && t >= this.nextAntic - 0.1) {
      this.arriveSaid = true;
      this.say('arrive', {}, 4000);
    }
    if (t >= this.nextNag && !this.b.bubbleActive()) {
      this.nextNag = t + NAG_EVERY_S;
      this.say('nag', {}, 4200);
    }
    if (this.walking) {
      // a steady little march along the edge, leaning the way it goes
      const step = Math.floor(t * 6) % 2 === 0;
      i.expression = 'determined';
      i.paws = step ? 'up' : 'down';
      i.offY = -Math.round(Math.abs(Math.sin(t * 12)) * 2);
      i.bend = this.walkDir * 2;
      i.wiggleX = step ? this.walkDir : 0;
      this.anticStart = -1e9; // a fresh antic when it stops at the end
      return;
    }
    const e = t - this.anticStart;
    if (e >= ANTIC_S[this.anticKind] + ANTIC_GAP_S && t >= this.nextAntic) {
      let k = ANTICS[Math.floor(b.rng() * ANTICS.length) % ANTICS.length]!;
      if (k === this.anticKind) k = ANTICS[(ANTICS.indexOf(k) + 1) % ANTICS.length]!;
      this.anticKind = k;
      this.anticStart = t;
      if (k === 'hop') b.hop(2);
    }
    const u = t - this.anticStart;
    if (u > ANTIC_S[this.anticKind]) {
      i.expression = 'happy';
      return;
    }
    switch (this.anticKind) {
      case 'hop':
        i.expression = 'excited';
        i.paws = 'up';
        break;
      case 'wave':
        i.expression = 'happy';
        i.paws = 'wave';
        i.wiggleX = Math.floor(t * 6) % 2 === 0 ? -1 : 0;
        break;
      case 'wiggle':
        i.expression = Math.floor(t * 3) % 2 === 0 ? 'excited' : 'sneaky';
        i.wiggleX = Math.floor(t * 12) % 2 === 0 ? -2 : 2;
        break;
      case 'peek':
        // sink behind the edge and look around, then pop back up
        if (u < 1.5) {
          i.pose = 'crouch';
          i.expression = 'sneaky';
          i.glance = 0.3;
        } else {
          i.expression = 'surprised';
          i.paws = 'up';
          if (u < 1.6) b.hop(1);
        }
        break;
      case 'stare':
        i.expression = 'curious';
        i.paws = 'chin';
        break;
    }
  }

  animates(): boolean {
    return this.phase !== 'idle';
  }

  /** seconds until the director needs a tick on its own */
  nextEvent(): number {
    const t = this.t();
    switch (this.phase) {
      case 'nudge':
      case 'leaving':
        return Math.max(0.05, this.until - t);
      default:
        return 1 / 12;
    }
  }
}
