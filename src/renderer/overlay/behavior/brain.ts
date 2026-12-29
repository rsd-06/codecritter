// The behaviour brain: pure TS (no DOM). Consumes bridge events, runs the priority state machine and
// writes a PoseState + effect requests (bubble, particles, sound) through `Sinks`.
// All time is read from an injectable clock so tests can drive it with a fake one.
import { DEFAULT_SETTINGS } from '@shared/defaults';
import type { FocusEvent } from '@shared/focus';
import type {
  AgentEvent,
  CharacterId,
  CursorSample,
  InputSample,
  MotionSample,
  PomodoroState,
  ReminderEvent,
  ReminderKind,
  Settings,
  TakeoverPhase,
} from '@shared/types';
import { timeToBreathChange } from '../engine/breath';
import { ExpressionBlender } from '../engine/expression';
import type { BubbleKind } from '../engine/bubble';
import { MAX_STRETCH, MIN_SQUASH, Mochi } from '../engine/mochi';
import type { ParticleKind } from '../engine/particles';
import { Spring } from '../engine/spring';
import {
  type ExpressionName,
  type MouthName,
  type PawPose,
  type PoseName,
  type PoseState,
  type PropName,
  STAGE_H,
  STAGE_W,
} from '../engine/types';
import { formatMMSS, type PomodoroView } from '../engine/widgets';
import { AgentTracker } from './agents';
import { ReminderNag, WaitingTapper, type SoundName } from '../engine/soundPlan';
import { ClickFrenzyDetector, PettingDetector, ShakeDetector } from './detectors';
import { FocusDirector } from './focus';
import { computeLook, type LookGeom } from './look';
import { ReminderQueue } from './reminderQueue';
import { pick, truncate } from './strings';
import {
  BORED_AFTER_MS,
  STATE_ORDER,
  PENDING_TTL_S,
  PAPER_ROLLBACK_AFTER_S,
  createStates,
  type BState,
  type StateId,
} from './states';
import type { StretchView } from '../engine/stretchUi';
import { STRETCH_INTRO_S, STRETCH_MOVES, STRETCH_OUTRO_S, STRETCH_TOTAL_S, stretchPhase, stretchPose } from './stretchRoutine';

const STEP = 1 / 12;
/** display-rate step while the user is interacting (drag physics, window travel) */
const FAST_STEP = 1 / 60;
const SESSION_PRUNE_S = 5;
/** The stretch break lasts this long unless a click / pet ends it early. */
export const TAKEOVER_HOLD_S = STRETCH_TOTAL_S;

/** Cursor tuning (logical stage px unless noted). */
export const NEAR_LOGICAL = 75; // "curious" radius (= 150 screen px at 2x)
export const HUNT_SPEED_LOGICAL = 600; // cursor speed (logical px/s)
export const HUNT_NEAR_LOGICAL = 110;
/** cursor-follow lean: px the head top shifts toward a moving cursor, and how long it holds after the mouse stops */
const CURSOR_LEAN_PX = 2;
/** scroll paper length cap with no Focus Guard streak (1 = down to the ground) */
const PAPER_BASE_MAX = 0.6;
const CURSOR_LEAN_HOLD_S = 0.8;
export const FAST_MOUSE_PX_S = 2500; // global mouse speed -> surprised
export const KEY_ACTIVE_S = 1.2;
const STALE_KPS_S = 2.5;

/** Effects the brain asks the host to perform. Stage + SoundEngine satisfy this structurally. */
export interface Sinks {
  pose: PoseState;
  head(): { x: number; y: number };
  /** eye centres + radius + layer rotation in stage coords (Stage.eyes); optional for tests */
  eyes?(): LookGeom;
  bubble: {
    show(kind: BubbleKind, text: string, ttlMs: number): void;
    update(dt: number): void;
    readonly animating: boolean;
    readonly timeToChange: number;
    readonly active: boolean;
    hide?(): void;
  };
  particles: {
    emit(
      kind: ParticleKind,
      x: number,
      y: number,
      opts?: { vx?: number; vy?: number; life?: number; variant?: number },
    ): void;
    update(dt: number): void;
    /** active particles that need frames (everything except slow Zzz) */
    readonly fastCount: number;
  };
  sound: {
    speak(len?: number): void;
    /** `delay` (s) staggers several sounds fired in the same tick; `level` is the reminder escalation 0..1 */
    play(name: SoundName, opts?: { level?: number; delay?: number }): unknown;
    purr(on: boolean): void;
  };
  /** coach panel of the stretch break (null = hidden) */
  setStretch(v: StretchView | null): void;
  setPomodoro(v: PomodoroView | null): void;
  setNote(text: string): void;
}

export interface BrainOptions {
  /** monotonic seconds */
  now?: () => number;
  /** wall-clock epoch milliseconds (pomodoro, late-night key) */
  epoch?: () => number;
  /** local hour 0-23 */
  hour?: () => number;
  rng?: () => number;
  settings?: Settings;
}

/** What the active state wants this frame; reset every tick. */
export interface Intent {
  expression: ExpressionName;
  pose: PoseName;
  paws: PawPose;
  prop: PropName | undefined;
  grow: number;
  /** extra vertical px (hunt pounce arc) */
  offY: number;
  /** horizontal wiggle px */
  wiggleX: number;
  /** spring target for horizontal slide (hunt pounce) */
  slideX: number;
  mouth: MouthName | undefined;
  /** glance interval multiplier (<1 = look around more) */
  glance: number;
  /** posture targets the body eases toward (engine transforms, every character): vertical reach, lean px */
  reach: number;
  bend: number;
  pull: number;
  petted: boolean;
}

const resetIntent = (i: Intent): void => {
  i.expression = 'neutral';
  i.pose = 'sit';
  i.paws = 'down';
  i.prop = undefined;
  i.grow = 1;
  i.offY = 0;
  i.wiggleX = 0;
  i.slideX = 0;
  i.mouth = undefined;
  i.glance = 1;
  i.reach = 1;
  i.bend = 0;
  i.pull = 1;
  i.petted = false;
};

/** min(d, until - t) when `until` is in the future */
const soonest = (d: number, t: number, until: number): number => (until > t ? Math.min(d, until - t) : d);
// symmetric rounding: Math.round(-0.5) = -0 would make leftward looks lag rightward ones
const q = (v: number, step: number): number => (Math.sign(v) * Math.round(Math.abs(v) / step) * step) || 0;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export interface DebugSnapshot {
  state: StateId;
  expression: ExpressionName;
  animating: boolean;
  heat: number;
  shake: number;
  paper: number;
  thinking: number;
  sessions: number;
  idleMs: number;
  pose: PoseState;
}

export class Brain {
  readonly intent: Intent = {
    expression: 'neutral',
    pose: 'sit',
    paws: 'down',
    prop: undefined,
    grow: 1,
    offY: 0,
    wiggleX: 0,
    slideX: 0,
    mouth: undefined,
    glance: 1,
    reach: 1,
    bend: 0,
    pull: 1,
    petted: false,
  };
  readonly i = this.intent;
  readonly blender: ExpressionBlender;
  readonly agents = new AgentTracker();
  /** Focus Guard (shell events -> nudge / visit behaviour); see focus.ts */
  readonly focus = new FocusDirector(this);
  readonly shake = new ShakeDetector();
  private readonly petting = new PettingDetector();
  private readonly states: BState[] = createStates();
  private readonly byId = new Map<StateId, BState>(this.states.map((s) => [s.id, s]));
  private readonly rank = new Map<StateId, number>(STATE_ORDER.map((id, n) => [id, n]));
  private readonly knead = this.rankOf('knead');
  state: BState;
  stateSince = 0;
  readonly rng: () => number;
  private readonly nowFn: () => number;
  private readonly epochFn: () => number;
  private readonly hourFn: () => number;
  private wakeFn: () => void = () => undefined;

  settings: Settings;
  character: CharacterId;

  /* ---- input */
  private lastInput: InputSample | null = null;
  private lastInputAt: number;
  lastKeyAt = -1e9;
  lastScrollAt = -1e9;
  /** Focus Guard: how far a short-video / social feed stretch is through its budget (0..1) */
  feedStreak = 0;
  /** displayed sheet length 0..1 (eases toward paperTarget) */
  paper = 0;
  /** where the sheet is heading: + on scroll down (unroll), - on scroll up (roll up), eases back to 0 when idle */
  paperTarget = 0;
  /** 0..1, how fast the wheel is spinning right now */
  scrollIntensity = 0;
  readonly frenzy = new ClickFrenzyDetector();
  private readonly nag = new ReminderNag();
  private readonly waitTap = new WaitingTapper();
  private waitStartedAt = 0;
  private prevKps = 0;
  private prevClicks = 0;
  private lastWorkSoundAt = -1e9;
  private readonly agentLast = new Map<string, string>();
  heat = 0;
  private fastMouseSeen = 0;

  /** the sheet is still easing toward its target length */
  get paperMoving(): boolean {
    return Math.abs(this.paperTarget - this.paper) > 0.002;
  }

  /* ---- cursor */
  private cursorAt = -1e9;
  private cursorMovedAt = -1e9;
  private cursorX = 0;
  private cursorY = 0;
  private cursorHave = false;
  private cursorDist = Infinity;
  private cursorSpeed = 0;
  private lookTx = 0;
  private lookTy = 0;
  private lookTc = 0;
  private glanceIn = 6;
  private glanceFor = 0;
  private pxPerLogical = 2;

  /* ---- requests / timers read by states */
  peeking = false;
  dragging = false;
  dizzyUntil = 0;
  nextSweatAt = 0;
  purrUntil = 0;
  huntActiveUntil = 0;
  huntReadyAt = 0;
  huntReq = { pending: false, until: 0, dir: 1 };
  doneUntil = 0;
  doneReq = { pending: false, until: 0, agent: 'generic', message: '' };
  alertUntil = 0;
  alertReq = { pending: false, until: 0, agent: 'generic', message: '', error: false };
  reminder: { kind: ReminderKind | null; until: number } = { kind: null, until: 0 };
  /** Reminders waiting for the one on screen to finish (sequential, ~6 s each). */
  private readonly reminderQ = new ReminderQueue();
  private reminderShowing: ReminderEvent | null = null;
  private reminderBusyUntil = 0;
  pomo: PomodoroState | null = null;
  private pomoTotalMs = 0;
  private lastPomoSecond = -1;
  private surprisedUntil = 0;
  private nudgeUntil = 0;
  private nextNudgeCheck = 0;
  private lastNudgeKey = -1;
  private hourOverride: number | null = null;
  private forced: { name: ExpressionName; until: number } | null = null;
  private nextPrune = SESSION_PRUNE_S;

  /* ---- stretch takeover (window travel is the shell's; this is the routine on screen) */
  takeover: 'travel' | 'stretch' | 'return' | null = null;
  takeoverSince = 0;
  takeoverUntil = 0;
  private takeoverText = '';
  /** move on screen now; -1 = the hello */
  private stretchMove = -1;
  /** host hook: ask the shell to shrink and go home */
  onTakeoverEnd: () => void = () => undefined;

  /* ---- physics */
  /** drag body physics (squash/stretch/lean from window motion) */
  readonly mochi = new Mochi();
  readonly sqx = new Spring(1, 260, 11);
  readonly sqy = new Spring(1, 260, 11);
  /** posture springs: soft, slightly bouncy, so routine poses blend instead of snapping */
  readonly reach = new Spring(1, 70, 9);
  readonly bend = new Spring(0, 55, 8);
  private lastPose: PoseName = 'sit';
  readonly lean = new Spring(0, 200, 12);
  readonly growSpring = new Spring(1, 120, 12);
  readonly peekSpring = new Spring(0, 110, 18);
  // critically damped (c = 2*sqrt(k)), time constant ~25 ms: no visible lag at 12 fps
  private readonly lookX = new Spring(0, 1600, 80);
  private readonly lookY = new Spring(0, 1600, 80);
  private readonly lookC = new Spring(0, 1600, 80);
  private wasCurious = false;
  private hopT = -1;
  private hopCount = 0;
  private landed = false;
  private kneadFlip = false;
  private kneadFlipAt = 0;
  private lastUpdate: number;
  private readonly tint = { color: '#ff3b30', amount: 0 };

  constructor(
    readonly sinks: Sinks,
    opts: BrainOptions = {},
  ) {
    this.nowFn = opts.now ?? ((): number => performance.now() / 1000);
    this.epochFn = opts.epoch ?? ((): number => Date.now());
    this.hourFn = opts.hour ?? ((): number => new Date().getHours());
    this.rng = opts.rng ?? Math.random;
    this.settings = opts.settings ?? DEFAULT_SETTINGS;
    this.character = this.settings.character;
    this.blender = new ExpressionBlender(this.rng);
    const t = this.nowFn();
    this.lastUpdate = t;
    this.lastInputAt = t;
    this.state = this.byId.get('idle')!;
    this.stateSince = t;
    this.glanceIn = 4 + this.rng() * 6;
    this.shake.reset();
    this.petting.reset();
  }

  private rankOf(id: StateId): number {
    return STATE_ORDER.indexOf(id);
  }

  /** Monotonic seconds (the brain's clock). */
  t(): number {
    return this.nowFn();
  }

  get name(): string {
    return this.settings.userName.trim();
  }

  setWake(fn: () => void): void {
    this.wakeFn = fn;
  }

  /** Ask the scheduler for a tick soon. */
  wake(): void {
    this.wakeFn();
  }

  handleFocus(e: FocusEvent): void {
    if (e.kind === 'streak') {
      this.feedStreak = e.category === 'shortVideo' ? Math.max(0, Math.min(1, e.fraction)) : 0;
      return;
    }
    this.focus.handle(e);
  }

  /** Longest the scroll paper may unroll: a normal sheet, growing to the full drop as a short-video / social
   *  feed stretch nears its Focus Guard budget (a gentle "you have been scrolling a while"). */
  get paperMax(): number {
    return PAPER_BASE_MAX + (1 - PAPER_BASE_MAX) * this.feedStreak;
  }

  /** Extrapolated: main goes quiet when idle, so idleMs keeps growing between samples. */
  get idleMs(): number {
    const s = this.lastInput;
    const base = s ? s.idleMs : 0;
    return base + (this.t() - this.lastInputAt) * 1000;
  }

  get kps(): number {
    const s = this.lastInput;
    return s && this.t() - this.lastInputAt <= STALE_KPS_S ? s.keysPerSec : 0;
  }

  get typing(): boolean {
    return this.t() - this.lastKeyAt < KEY_ACTIVE_S;
  }

  bubbleActive(): boolean {
    return this.sinks.bubble.active;
  }

  epochNowS(): number {
    return this.epochFn() / 1000;
  }

  /* ------------------------------------------------------------ settings ---- */

  applySettings(s: Settings): void {
    this.settings = s;
    this.character = s.character;
    this.sinks.setNote(this.peeking ? '' : s.pinnedNote); // peek: only reminders show
    if (!s.reactions.eyeFollow) {
      this.lookTx = this.lookTy = this.lookTc = 0;
      this.pushLook();
    }
    this.wakeFn();
  }

  /* ------------------------------------------------------------ cursor ---- */

  handleCursor(c: CursorSample): void {
    const t = this.t();
    const ppl = c.winW > 0 ? c.winW / STAGE_W : 2;
    this.pxPerLogical = ppl;
    const head = this.sinks.head();
    const hx = c.winX + head.x * ppl;
    const hy = c.winY + head.y * (c.winH > 0 ? c.winH / STAGE_H : ppl);
    const dx = c.x - hx;
    const dy = c.y - hy;
    const dist = Math.hypot(dx, dy) / ppl;
    this.cursorDist = dist;

    // cursor speed (logical px/s), smoothed
    if (this.cursorHave) {
      const dtS = t - this.cursorAt;
      const moved = Math.hypot(c.x - this.cursorX, c.y - this.cursorY);
      if (moved > 2) this.cursorMovedAt = t;
      if (dtS > 0.005) {
        const inst = moved / ppl / dtS;
        this.cursorSpeed = dtS > 0.5 ? inst : this.cursorSpeed * 0.4 + inst * 0.6;
      }
    }
    this.cursorHave = true;
    this.cursorX = c.x;
    this.cursorY = c.y;
    this.cursorAt = t;

    // eye follow
    const prevQx = q(this.lookTx, 0.25);
    const prevQy = q(this.lookTy, 0.25);
    const prevQc = q(this.lookTc, 0.25);
    if (this.settings.reactions.eyeFollow) {
      // per-eye direction from each eye's real screen position (not the window/head centre)
      const geom: LookGeom = this.sinks.eyes?.() ?? {
        l: { x: head.x - 5, y: head.y },
        r: { x: head.x + 5, y: head.y },
        radius: 4,
        rot: 0,
      };
      const look = computeLook(c, geom);
      this.lookTx = look.x;
      this.lookTy = look.y;
      this.lookTc = look.conv;
    } else {
      this.lookTx = this.lookTy = this.lookTc = 0;
    }
    const lookChanged =
      q(this.lookTx, 0.25) !== prevQx || q(this.lookTy, 0.25) !== prevQy || q(this.lookTc, 0.25) !== prevQc;
    this.glanceFor = 0;
    this.pushLook();
    const prevPurr = this.purrUntil;

    // petting: cursor rubbing back and forth over the head
    if (this.settings.reactions.purr && this.petting.push(dx / ppl, dy / ppl, t)) {
      this.purrUntil = t + 1.5;
      this.acknowledge();
    }
    let interesting = lookChanged || this.purrUntil !== prevPurr;

    // hunt: fast cursor near the character
    if (
      this.settings.reactions.hunt &&
      !this.peeking &&
      !this.dragging &&
      t >= this.huntReadyAt &&
      this.cursorSpeed > HUNT_SPEED_LOGICAL &&
      dist < HUNT_NEAR_LOGICAL &&
      !(this.state.id === 'hunt')
    ) {
      this.huntReq.pending = true;
      this.huntReq.until = t + 1;
      this.huntReq.dir = dx >= 0 ? 1 : -1;
      interesting = true;
    }
    const curious = this.cursorCurious();
    if (curious !== this.wasCurious) {
      this.wasCurious = curious;
      interesting = true;
    }
    // cursor samples that change nothing visible must not cost a redraw
    if (interesting) this.wakeFn();
  }

  private pushLook(): void {
    this.lookX.target = this.lookTx;
    this.lookY.target = this.lookTy;
    this.lookC.target = this.lookTc;
  }

  /**
   * Cursor moving (anywhere on screen): lean a little toward it and look attentive, like a cat tracking a
   * toy. Only on calm states that set no posture of their own; eases back once the mouse rests.
   */
  private followLean(i: Intent): void {
    if (!this.settings.reactions.eyeFollow || this.dragging || this.peeking || i.bend !== 0) return;
    const id = this.state.id;
    if (id !== 'idle' && id !== 'knead' && id !== 'paper' && id !== 'thinking') return;
    if (!this.cursorHave || this.t() - this.cursorMovedAt > CURSOR_LEAN_HOLD_S) return;
    const toward = Math.max(-1, Math.min(1, this.lookTx));
    if (Math.abs(toward) < 0.15) return;
    i.bend = Math.round(toward * CURSOR_LEAN_PX);
    if (id === 'idle' && i.expression === 'neutral') i.expression = 'focused';
  }

  /** Cursor close to the character and moving: "curious". */
  cursorCurious(): boolean {
    const t = this.t();
    return this.cursorHave && this.cursorDist < NEAR_LOGICAL && t - this.cursorMovedAt < 2 && t - this.cursorAt < 2;
  }

  /* ------------------------------------------------------------ input ---- */

  handleInput(s: InputSample): void {
    const t = this.t();
    const prevIdle = this.idleMs;
    this.lastInput = s;
    this.lastInputAt = t;
    if (s.keyBurst) this.lastKeyAt = t;
    if (s.mouseSpeed > FAST_MOUSE_PX_S) this.surprise(1.3);
    if (s.scrollDelta !== 0 && this.settings.reactions.paper) this.scroll(s.scrollDelta, t);
    this.inputSounds(s, t);
    if (this.frenzy.push(s.clicksPerSec ?? 0, t)) this.wakeFn();
    // any user input after the "agent is waiting" taps began stops them
    if (this.waitTap.active && s.idleMs < 400 && t - this.waitStartedAt > 0.4) this.waitTap.cancel();
    // heartbeat samples with nothing going on must not cost a redraw; waking from bored/sleep must
    const woke = prevIdle >= BORED_AFTER_MS - 1000 && s.idleMs < prevIdle - 1000;
    if (
      s.keyBurst ||
      s.keysPerSec > 0 ||
      s.scrollDelta !== 0 ||
      (s.clicksPerSec ?? 0) > 0 ||
      s.mouseSpeed > FAST_MOUSE_PX_S ||
      woke
    )
      this.wakeFn();
  }

  /** Wheel rotation (+down): unroll the sheet on down, roll it up on up; faster wheel = bigger, livelier steps. */
  private scroll(d: number, t: number): void {
    const mag = Math.abs(d);
    this.lastScrollAt = t;
    this.scrollIntensity = clamp(Math.max(this.scrollIntensity, (mag * 10) / 30), 0, 1); // notches/s over ~30
    if (this.paperTarget < 0.01 && this.paper < 0.01) this.paperTarget = d < 0 ? 0.55 : 0.22; // something to roll
    const step = clamp(mag * 0.12, 0.04, 0.35);
    this.paperTarget = clamp(this.paperTarget + (d > 0 ? step : -step), 0.15, this.paperMax);
  }

  /** Ease the sheet toward its target and roll it back once the wheel has been quiet for a while. */
  private paperTick(dt: number, t: number): void {
    this.scrollIntensity = Math.max(0, this.scrollIntensity - dt * 1.5);
    if (this.paperTarget <= 0 && this.paper <= 0) return;
    if (t - this.lastScrollAt > PAPER_ROLLBACK_AFTER_S) this.paperTarget = Math.max(0, this.paperTarget - dt * 0.5);
    const diff = this.paperTarget - this.paper;
    if (Math.abs(diff) < 0.002) this.paper = this.paperTarget;
    else this.paper += diff * Math.min(1, dt * (7 + this.scrollIntensity * 8));
  }

  /** Sounds that follow the user's own typing and clicking (counts only, like everything else). */
  private inputSounds(s: InputSample, t: number): void {
    const dk = s.keysPerSec - this.prevKps;
    this.prevKps = s.keysPerSec;
    if (dk > 0) for (let n = 0; n < Math.min(dk, 3); n++) this.sinks.sound.play('key', { delay: n * 0.045 });
    const clicks = s.clicksPerSec ?? 0;
    const dc = clicks - this.prevClicks;
    this.prevClicks = clicks;
    // single clicks click; a frenzy has its own rattle
    if (dc > 0 && !this.frenzy.active(t) && clicks < 6) this.sinks.sound.play('click');
  }

  /** The user reacted to the critter (pet / click / drag): stop any repeating reminder chime. */
  acknowledge(): void {
    this.nag.ack();
    this.focus.touch();
    if (this.takeover === 'stretch' || this.takeover === 'travel') this.finishTakeover(true);
    if (this.reminder.kind === 'stretch') this.reminder.until = this.reminderBusyUntil = this.t();
  }

  /* ------------------------------------------------------------ stretch takeover ---- */

  handleTakeover(phase: TakeoverPhase): void {
    const t = this.t();
    switch (phase) {
      case 'travel':
        this.takeover = 'travel';
        this.takeoverSince = t;
        this.takeoverUntil = t + TAKEOVER_HOLD_S + 3; // safety: the routine never outlives this
        break;
      case 'arrived':
        if (this.takeover === null) return; // already acknowledged mid-travel
        this.takeover = 'stretch';
        this.takeoverSince = t;
        this.takeoverUntil = t + TAKEOVER_HOLD_S;
        this.sqy.vel -= 2; // touch down
        this.stretchMove = -1;
        if (this.takeoverText) this.say('speech', this.takeoverText, STRETCH_INTRO_S * 1000, false);
        break;
      case 'return':
        this.takeover = 'return';
        this.sinks.setStretch(null);
        this.takeoverSince = t;
        break;
      case 'home':
        this.takeover = null;
        this.sinks.setStretch(null);
        this.sqy.vel -= 1.5;
        break;
    }
    this.wakeFn();
  }

  /** Routine over (clicked / petted, or timed out): thank the user, ask the shell to go home. */
  private finishTakeover(acked: boolean): void {
    if (this.takeover === null || this.takeover === 'return') return;
    this.takeover = 'return';
    this.takeoverSince = this.t();
    this.sinks.setStretch(null);
    this.nag.ack();
    if (acked) {
      this.burst('heart', 6);
      this.sinks.sound.speak(6);
    }
    this.onTakeoverEnd();
    this.wakeFn();
  }

  /** The stretch break: travel in, say hello, lead every move, then celebrate. */
  takeoverPose(): void {
    const i = this.i;
    if (this.takeover === 'travel') {
      i.pose = 'pounce';
      i.paws = 'up';
      i.expression = 'excited';
      i.reach = 1.08;
      return;
    }
    if (this.takeover === 'return') {
      i.expression = 'happy';
      return;
    }
    this.stretchPose(this.t() - this.takeoverSince, true);
  }

  /** `t` seconds into the stretch break. `coach` shows the panel, sounds and praise (centre stage only). */
  stretchPose(t: number, coach: boolean): void {
    const i = this.i;
    const ph = stretchPhase(t);
    if (ph.kind === 'move') {
      Object.assign(i, stretchPose(ph.index, ph.u));
      if (!coach) return;
      if (ph.index !== this.stretchMove) {
        this.stretchMove = ph.index;
        this.sqy.vel += 0.8;
        this.sinks.sound.play('lift');
      }
      const label = STRETCH_MOVES[ph.index]!.label;
      this.sinks.setStretch({ label, left: ph.left, index: ph.index, u: q(ph.u, 1 / 32), count: STRETCH_MOVES.length });
      return;
    }
    i.paws = ph.kind === 'intro' ? 'wave' : 'up';
    i.expression = ph.kind === 'intro' ? 'happy' : 'proud';
    if (!coach || ph.kind === 'intro' || this.stretchMove === STRETCH_MOVES.length) return;
    this.stretchMove = STRETCH_MOVES.length;
    this.sinks.setStretch(null);
    this.say('speech', pick(this.character, 'stretchDone', { name: this.name }, this.rng).text, STRETCH_OUTRO_S * 1000);
    this.burst('sparkle', 10);
    this.hop(2);
  }

  /** "Agent is waiting for you": a gentle tap, repeated up to 3 times until the user does anything. */
  startWaitingTaps(): void {
    this.waitTap.start(this.t());
    this.waitStartedAt = this.t();
  }

  surprise(sec: number): void {
    this.surprisedUntil = Math.max(this.surprisedUntil, this.t() + sec);
  }

  /* ------------------------------------------------------------ agents ---- */

  handleAgent(e: AgentEvent): void {
    const t = this.t();
    this.agents.event(e.agent, e.type, e.session, t);
    this.agentSound(e, t);
    if (this.peeking) {
      this.wakeFn();
      return; // peek mode: reminders only
    }
    if (e.type === 'done') {
      const r = this.doneReq;
      r.pending = true;
      r.until = t + PENDING_TTL_S;
      r.agent = e.agent;
      r.message = e.message ?? '';
    } else if (e.type === 'error' || e.type === 'attention') {
      const r = this.alertReq;
      r.pending = true;
      r.until = t + PENDING_TTL_S;
      r.agent = e.agent;
      r.message = e.message ?? '';
      r.error = e.type === 'error';
    }
    this.wakeFn();
  }

  /** thinking -> started replying / using a tool = a crisp double-clack. */
  private agentSound(e: AgentEvent, t: number): void {
    const key = `${e.agent}|${e.session ?? ''}`;
    if (e.type === 'tool' && this.agentLast.get(key) === 'thinking' && t - this.lastWorkSoundAt > 1.5) {
      this.lastWorkSoundAt = t;
      this.sinks.sound.play('agentWork');
    }
    if (e.type === 'done' || e.type === 'idle' || e.type === 'error') this.agentLast.delete(key);
    else {
      if (this.agentLast.size > 32) this.agentLast.clear();
      this.agentLast.set(key, e.type);
    }
  }

  donePending(t: number): boolean {
    return this.doneReq.pending && t < this.doneReq.until;
  }

  alertPending(t: number): boolean {
    return this.alertReq.pending && t < this.alertReq.until;
  }

  /* ------------------------------------------------------------ reminders / pomodoro / peek ---- */

  handleReminder(r: ReminderEvent): void {
    const t = this.t();
    if (t < this.reminderBusyUntil) {
      this.reminderQ.push(r, this.reminderShowing);
      this.wakeFn();
      return;
    }
    this.showReminder(r);
  }

  /** `nagLevel` >= 0 marks an escalating repeat of a stretch / water reminder (no new nag is started). */
  private showReminder(r: ReminderEvent, nagLevel = -1): void {
    const t = this.t();
    this.reminderShowing = r;
    this.reminderBusyUntil = t + Math.max(2.5, r.durationMs / 1000);
    let text: string;
    switch (r.kind) {
      case 'message':
        text = r.text ? truncate(r.text, 80) : pick(this.character, 'message', { name: this.name }, this.rng).text;
        break;
      case 'stretch':
      case 'water':
        text = pick(this.character, r.kind, { name: this.name }, this.rng).text;
        break;
      case 'pomodoro-focus':
        text = pick(this.character, 'pomodoroFocus', { name: this.name }, this.rng).text;
        break;
      case 'pomodoro-break':
        text = pick(this.character, 'pomodoroBreak', { name: this.name }, this.rng).text;
        break;
      case 'updated':
        text = pick(this.character, 'updated', { name: this.name, version: truncate(r.text, 16) }, this.rng).text;
        break;
      default:
        text = pick(this.character, 'pomodoroDone', { name: this.name }, this.rng).text;
    }
    // stretch takeover: the line waits for the critter to arrive at the screen centre, then stays up
    if (r.kind === 'stretch' && this.takeover !== null) {
      this.takeoverText = text;
      if (this.takeover === 'stretch' && this.stretchMove < 0) this.say('speech', text, STRETCH_INTRO_S * 1000, false);
      this.reminderSound(r, nagLevel, t);
      this.wakeFn();
      return;
    }
    // reminders always show a bubble, even while peeking; chimes replace the voice for timed reminders
    this.say('speech', text, Math.max(2500, r.durationMs), r.kind === 'message' || r.kind === 'updated');
    this.reminderSound(r, nagLevel, t);
    if (!this.peeking) {
      this.reminder.kind = r.kind;
      // a stretch break runs through every move; its later nags are only a short poke
      const stretching = r.kind === 'stretch' && nagLevel < 0;
      const sec = stretching ? STRETCH_TOTAL_S - STRETCH_INTRO_S : Math.max(2.5, r.durationMs / 1000);
      this.reminder.until = t + sec;
      if (stretching) this.reminderBusyUntil = t + sec;
      if (r.kind === 'message' || r.kind === 'pomodoro-done' || r.kind === 'updated') this.hop(1);
    }
    this.wakeFn();
  }

  private reminderSound(r: ReminderEvent, nagLevel: number, t: number): void {
    const snd = this.sinks.sound;
    switch (r.kind) {
      case 'stretch':
      case 'water':
        snd.play('reminder', { level: Math.max(0, nagLevel) });
        if (nagLevel < 0) {
          const s = this.settings.sound;
          if (s.enabled && s.volume > 0 && s.categories.reminders) this.nag.start(r.kind, t);
        }
        break;
      case 'pomodoro-focus':
        snd.play('pomodoroFocus');
        break;
      case 'pomodoro-break':
        snd.play('pomodoroBreak');
        break;
      case 'pomodoro-done':
        snd.play('pomodoroDone');
        break;
      default:
    }
  }

  /** Escalating repeats + waiting taps; called every tick. */
  private soundTimers(t: number): void {
    const step = this.nag.poll(t);
    if (step && this.nag.kind !== null) {
      const kind = this.nag.kind;
      if (t >= this.reminderBusyUntil) this.showReminder({ kind, text: '', durationMs: 3500 }, step.level);
      else this.sinks.sound.play('reminder', { level: step.level });
    } else if (step) {
      // last step of the schedule: the nag object already closed itself
      this.sinks.sound.play('reminder', { level: step.level });
    }
    if (this.waitTap.poll(t)) this.sinks.sound.play('agentWaiting');
  }

  handlePomodoro(p: PomodoroState): void {
    this.pomo = p.phase === 'idle' ? null : p;
    if (this.pomo) {
      const pm = this.settings.pomodoro;
      const min = p.phase === 'focus' ? pm.focusMin : p.phase === 'break' ? pm.breakMin : pm.longBreakMin;
      this.pomoTotalMs = min * 60_000;
    }
    this.refreshPomodoroView();
    this.wakeFn();
  }

  handlePeek(on: boolean): void {
    this.peeking = on;
    this.sinks.setNote(on ? '' : this.settings.pinnedNote);
    if (on) {
      this.reminder.kind = null;
      this.dragging = false;
    }
    this.peekSpring.target = on ? 1 : 0;
    this.wakeFn();
  }

  /** Playground helper: hold an expression for a while. */
  force(name: ExpressionName, ms = 4000): void {
    this.forced = { name, until: this.t() + ms / 1000 };
    this.wakeFn();
  }

  /** Playground / tests: pretend it is `hour` o'clock (null = real clock). */
  forceHour(hour: number | null): void {
    this.hourOverride = hour;
    this.lastNudgeKey = -1;
    this.nextNudgeCheck = 0;
  }

  /* ------------------------------------------------------------ drag ---- */

  dragStart(): void {
    this.dragging = true;
    this.acknowledge();
    this.sinks.sound.play('lift');
    this.shake.reset();
    this.dizzyUntil = 0;
    this.mochi.lift(); // pick-up stretch
    this.wakeFn();
  }

  /** Pointer deltas while dragging: only feed the shake (dizzy) detector. The body deformation comes
   *  from the window's real motion (handleMotion), so cursor jitter never reaches the pixels. */
  dragMove(dx: number, dy: number): void {
    this.shake.move(dx, dy, this.t());
  }

  dragEnd(): void {
    const t = this.t();
    if (this.shake.dizzy(t)) this.dizzyUntil = t + 2.5;
    this.dragging = false;
    this.mochi.drop();
    this.sinks.sound.play('drop');
    this.wakeFn();
  }

  /** Window motion from the shell (logical px/s); `land` when it came to rest after a drag. */
  handleMotion(m: MotionSample): void {
    if (!this.settings.reactions.drag) return;
    this.mochi.feed(m.vx, m.vy, m.moving, m.pull);
    if (m.land !== undefined) this.mochi.land(m.land);
    this.wakeFn();
  }

  /** Display-rate frames wanted: dragging, the body still wobbling, or the takeover on screen. */
  get interacting(): boolean {
    return this.dragging || this.mochi.active || this.takeover !== null;
  }

  /** Frame rate wanted now: display rate for direct manipulation and window travel, half that for the
   *  stretch routine on screen (smooth, but it can last 20 s), the low-power cadence otherwise. */
  fps(): number {
    if (this.dragging || this.mochi.active || this.takeover === 'travel' || this.takeover === 'return') return 60;
    if (this.takeover === 'stretch') return 30;
    return 12;
  }

  /* ------------------------------------------------------------ effects used by states ---- */

  say(kind: BubbleKind, text: string, ms: number, voice = true): void {
    this.sinks.bubble.show(kind, text, ms);
    if (voice) this.sinks.sound.speak(text.length);
  }

  emitAtHead(
    kind: ParticleKind,
    ox: number,
    oy: number,
    opts?: { vx?: number; vy?: number; life?: number; variant?: number },
  ): void {
    const h = this.sinks.head();
    this.sinks.particles.emit(kind, h.x + ox, h.y + oy, opts);
  }

  burst(kind: 'sparkle' | 'heart', n: number): void {
    const h = this.sinks.head();
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      this.sinks.particles.emit(kind, h.x + Math.cos(a) * 26, h.y - 4 + Math.sin(a) * 22, {
        vy: kind === 'sparkle' ? -4 : undefined,
        variant: k,
      });
    }
  }

  hop(n: number): void {
    this.hopT = 0;
    this.hopCount = n;
  }

  /** Alternate knead paws at a cadence that follows typing speed. */
  kneadPaws(): void {
    const t = this.t();
    const kps = Math.max(this.kps, 2);
    const interval = clamp(1 / (kps * 1.2), 0.14, 0.4);
    if (t - this.kneadFlipAt >= interval) {
      this.kneadFlip = !this.kneadFlip;
      this.kneadFlipAt = t;
    }
    this.i.paws = this.kneadFlip ? 'knead-L' : 'knead-R';
  }

  /* ------------------------------------------------------------ state machine ---- */

  private select(t: number): void {
    let cand: BState = this.state;
    for (const s of this.states) {
      if (s.wants(this)) {
        cand = s;
        break;
      }
    }
    const cur = this.state;
    if (cand === cur) return;
    const elapsed = t - this.stateSince;
    const candRank = this.rank.get(cand.id)!;
    const curRank = this.rank.get(cur.id)!;
    let ok: boolean;
    if (candRank < curRank) ok = cur.interruptible || elapsed >= cur.minDuration;
    else ok = !cur.wants(this) && elapsed >= cur.minDuration;
    if (!ok) return;
    cur.exit(this);
    this.state = cand;
    this.stateSince = t;
    cand.enter(this);
  }

  /** current state id */
  get stateId(): StateId {
    return this.state.id;
  }

  /* ------------------------------------------------------------ simulation ---- */

  update(dt: number): void {
    const t = this.t();
    const rt = clamp(t - this.lastUpdate, 0, 2);
    this.lastUpdate = t;
    const s = this.settings;
    const sp = this.sinks.pose;

    // heat accumulates while keys/sec stay at/above the threshold
    const hot = s.reactions.overheat && this.kps >= s.overheatKps && this.typing;
    this.heat = hot ? Math.min(5, this.heat + dt) : Math.max(0, this.heat - dt * 1.5);

    if (t >= this.nextPrune) {
      this.agents.prune(t);
      this.nextPrune = t + SESSION_PRUNE_S;
    }
    if (!this.dragging) this.shake.tick(t);

    if (this.reminderQ.length > 0 && t >= this.reminderBusyUntil) {
      const next = this.reminderQ.shift();
      if (next) this.showReminder(next);
    }
    this.paperTick(dt, t);
    this.soundTimers(t);
    if (this.takeover === 'stretch' && t >= this.takeoverUntil) this.finishTakeover(false);
    else if (this.takeover === 'travel' && t >= this.takeoverUntil) this.finishTakeover(false);
    this.select(t);
    resetIntent(this.i);
    this.state.update(dt, this);
    this.focus.sync(this.state.id === 'focus');
    const i = this.i;
    const rk = this.rank.get(this.state.id)!;
    const low = rk >= this.knead;

    // late-night nudge (typing between 23:00 and 05:00, once per hour)
    this.lateNight(t);
    if (low && t < this.nudgeUntil) i.expression = 'sleepy';
    // surprise (very fast mouse, waking up): short alert blink for calm states
    if (low && this.state.id !== 'sleep' && t < this.surprisedUntil) {
      i.expression = 'surprised';
      if (this.state.id === 'idle' || this.state.id === 'bored') i.pose = 'alert';
    }
    if (this.forced) {
      if (t < this.forced.until) i.expression = this.forced.name;
      else this.forced = null;
    }

    this.blender.set(i.expression);
    const asleep = i.pose === 'sleep';
    this.blender.update(dt, !asleep);

    // glance around when the cursor is not around (or far/still)
    if (!asleep && (t - this.cursorAt > 3 || !this.settings.reactions.eyeFollow)) {
      this.glanceIn -= dt;
      if (this.glanceFor > 0) {
        this.glanceFor -= dt;
        if (this.glanceFor <= 0) {
          this.lookTx = this.lookTy = this.lookTc = 0;
          this.pushLook();
          this.lookX.snap(0);
          this.lookY.snap(0);
          this.lookC.snap(0);
        }
      } else if (this.glanceIn <= 0) {
        this.glanceIn = (5 + this.rng() * 7) * i.glance;
        this.glanceFor = 0.9;
        this.lookTx = (this.rng() < 0.5 ? -1 : 1) * (0.5 + this.rng() * 0.5);
        this.lookTy = (this.rng() - 0.5) * 0.6;
        this.lookTc = 0;
        this.pushLook();
        this.lookC.snap(0);
        this.lookX.snap(this.lookTx); // saccade: one redraw, not a spring glide
        this.lookY.snap(this.lookTy);
      }
    }

    // hop (done / message / pounce landing)
    let hopY = 0;
    if (this.hopT >= 0) {
      this.hopT += dt;
      const dur = 0.5;
      const u = (this.hopT % dur) / dur;
      if (Math.floor(this.hopT / dur) >= this.hopCount) {
        this.hopT = -1;
        this.sqy.vel -= 3;
        this.sqx.vel += 2;
      } else {
        hopY = -Math.round(14 * 4 * u * (1 - u));
        if (u > 0.93 && !this.landed) {
          this.landed = true;
          this.sqy.vel -= 2.5;
          this.sqx.vel += 1.5;
        }
        if (u < 0.2) this.landed = false;
        if (u < 0.45 && i.pose === 'sit') i.pose = 'pounce';
      }
    }

    // a pose swap (sit -> crouch -> stretch ...) gets a tiny settle so it reads as a movement, not a cut
    if (i.pose !== this.lastPose) {
      if (this.lastPose !== 'sleep' && i.pose !== 'sleep') this.sqy.vel -= 0.6;
      this.lastPose = i.pose;
    }

    this.followLean(i);

    // springs
    this.growSpring.target = i.grow;
    this.lean.target = i.slideX;
    this.peekSpring.target = this.peeking ? 1 : 0;
    this.reach.target = i.reach;
    this.bend.target = i.bend;
    this.sqx.step(dt);
    this.sqy.step(dt);
    this.lean.step(dt);
    this.reach.step(dt);
    this.bend.step(dt);
    this.mochi.step(dt);
    this.growSpring.step(dt);
    this.peekSpring.step(dt);
    this.lookX.step(dt);
    this.lookY.step(dt);
    this.lookC.step(dt);
    this.sqx.target = this.sqy.target = 1;

    // purr loop must stop whenever we are not purring
    // (Purr.exit handles it; this guards against forced state changes)
    this.sinks.particles.update(rt);
    this.sinks.bubble.update(rt);

    // pomodoro widget refresh once per second
    if (this.pomo) {
      const rm = this.pomodoroRemaining();
      if (Math.floor(Math.max(0, rm) / 1000) !== this.lastPomoSecond) this.refreshPomodoroView();
    }

    // tint ramps with heat (starts before the overheat state kicks in)
    const tintAmount = this.heat > 1 ? q(Math.min(0.4, ((this.heat - 1) / 4) * 0.4), 0.04) : 0;
    this.tint.amount = tintAmount + (this.heat >= 3 ? 0.08 * (Math.floor(t * 4) % 2) : 0);

    // write the PoseState (quantised so unchanged frames compare equal)
    sp.pose = i.pose;
    sp.paws = i.paws;
    sp.prop = i.prop;
    sp.petted = i.petted;
    sp.held = this.dragging;
    sp.propProgress = this.paper;
    sp.expression = this.blender.current;
    sp.mouth = i.mouth;
    sp.eyes.open = this.blender.eyeOpen;
    sp.eyes.lookX = q(this.lookX.value, 0.25);
    sp.eyes.lookY = q(this.lookY.value, 0.25);
    sp.eyes.conv = q(this.lookC.value, 0.25);
    // body deformation = hop/landing springs x drag mochi x posture; volume preserving, clamped
    const mf = this.mochi.frame;
    const reach = this.reach.value;
    const sy = clamp(this.sqy.value * mf.sy * reach, MIN_SQUASH, MAX_STRETCH);
    const sx = clamp(this.sqx.value * mf.sx * (1 / reach), MIN_SQUASH, MAX_STRETCH);
    sp.squashX = q(sx, 1 / 64);
    sp.squashY = q(sy, 1 / 64);
    sp.pull = q(mf.pull * i.pull, 1 / 64);
    sp.lean = Math.round(mf.lean + this.bend.value);
    sp.scale = q(this.growSpring.value, 1 / 32);
    sp.offsetX = Math.round(this.lean.value + i.wiggleX);
    sp.offsetY = hopY + i.offY;
    sp.peek = Math.round(Math.min(1, Math.max(0, this.peekSpring.value)) * 32) / 32;
    sp.peekEdge = this.settings.peek.edge;
    sp.tint = this.tint.amount > 0 ? this.tint : undefined;
  }

  private lateNight(t: number): void {
    if (!this.typing || t < this.nextNudgeCheck) return;
    this.nextNudgeCheck = t + 5;
    const h = this.hourOverride ?? this.hourFn();
    if (h < 23 && h >= 5) return;
    const key = Math.floor(this.epochFn() / 3_600_000);
    if (key === this.lastNudgeKey || this.peeking) return;
    this.lastNudgeKey = key;
    this.nudgeUntil = t + 4;
    const text = pick(this.character, 'bedtime', { name: this.name }, this.rng).text;
    this.say('speech', text, 4500);
  }

  private pomodoroRemaining(): number {
    const p = this.pomo!;
    return p.paused || p.endsAt === null ? p.remainingMs : Math.max(0, p.endsAt - this.epochFn());
  }

  private refreshPomodoroView(): void {
    const p = this.pomo;
    if (!p) {
      this.sinks.setPomodoro(null);
      return;
    }
    const remaining = this.pomodoroRemaining();
    const total = this.pomoTotalMs || Math.max(remaining, 1);
    this.sinks.setPomodoro({
      text: formatMMSS(remaining),
      progress: clamp(1 - remaining / total, 0, 1),
      color: p.phase === 'focus' ? '#e0485c' : '#4fbf7a',
      paused: p.paused,
    });
    this.lastPomoSecond = Math.floor(remaining / 1000);
  }

  /* ------------------------------------------------------------ Tickable ---- */

  /** Needs ~12 fps right now. */
  get animating(): boolean {
    const sk = this.sinks;
    return (
      this.dragging ||
      this.hopT >= 0 ||
      this.blender.blinking ||
      sk.bubble.animating ||
      sk.particles.fastCount > 0 ||
      !this.sqx.settled ||
      !this.sqy.settled ||
      !this.lean.settled ||
      !this.growSpring.settled ||
      !this.peekSpring.settled ||
      !this.reach.settled ||
      !this.bend.settled ||
      this.mochi.active ||
      this.takeover !== null ||
      q(this.lookX.value, 0.25) !== q(this.lookX.target, 0.25) ||
      q(this.lookY.value, 0.25) !== q(this.lookY.target, 0.25) ||
      q(this.lookC.value, 0.25) !== q(this.lookC.target, 0.25) ||
      this.heat > 0.3 ||
      this.state.animates(this)
    );
  }

  /** Seconds until the next tick is needed (STEP while animating). */
  nextDelay(): number {
    if (this.interacting) return FAST_STEP;
    if (this.animating) return STEP;
    const t = this.t();
    const p = this.sinks.pose;
    let d = Math.min(this.blender.nextChangeIn, timeToBreathChange(p.pose, t) + 0.015, this.sinks.bubble.timeToChange);
    if (p.pose === 'sleep') {
      // eyes shut: no glances
    } else if (this.glanceFor > 0) d = Math.min(d, this.glanceFor);
    else if (t - this.cursorAt > 3 || !this.settings.reactions.eyeFollow) d = Math.min(d, this.glanceIn);
    else d = Math.min(d, 3 - (t - this.cursorAt) + 0.05); // cursor goes stale -> glances start
    // deadlines (no per-tick allocation: plain comparisons)
    d = soonest(d, t, this.forced ? this.forced.until : 0);
    d = soonest(d, t, this.reminder.kind ? this.reminder.until : 0);
    d = soonest(d, t, this.reminderQ.length > 0 ? this.reminderBusyUntil : 0);
    d = soonest(d, t, this.surprisedUntil);
    d = soonest(d, t, this.nudgeUntil);
    d = soonest(d, t, this.dizzyUntil);
    d = soonest(d, t, this.doneUntil);
    d = soonest(d, t, this.alertUntil);
    d = soonest(d, t, this.purrUntil);
    d = soonest(d, t, this.huntActiveUntil);
    if (this.bend.target !== 0) d = soonest(d, t, this.cursorMovedAt + CURSOR_LEAN_HOLD_S);
    d = Math.min(d, this.nag.nextIn(t), this.waitTap.nextIn(t));
    if (this.paperTarget > 0 || this.paper > 0) d = Math.min(d, 0.25);
    // pending requests that a busy higher state is holding back
    if (this.doneReq.pending || this.alertReq.pending || this.huntReq.pending) d = Math.min(d, 0.25);
    d = Math.min(d, this.state.nextEvent(this));
    if (this.pomo && !this.pomo.paused) d = Math.min(d, 1);
    if (this.settings.reactions.sleep) {
      const idle = this.idleMs;
      if (idle < 120_000) d = Math.min(d, (120_000 - idle) / 1000 + 0.05);
      else if (idle < 300_000) d = Math.min(d, (300_000 - idle) / 1000 + 0.05);
    }
    return Math.max(STEP, d);
  }

  debug(): DebugSnapshot {
    return {
      state: this.state.id,
      expression: this.blender.current,
      animating: this.animating,
      heat: this.heat,
      shake: this.shake.count(this.t()),
      paper: this.paper,
      thinking: this.agents.thinkingCount,
      sessions: this.agents.sessionCount,
      idleMs: Math.round(this.idleMs),
      pose: { ...this.sinks.pose },
    };
  }
}
