// Dirty-flag frame scheduler. No permanent loop: ticks are scheduled only when something is
// animating or when the next autonomous change (breath step, blink) is due.
// Two cadences: the low-power one (FPS, setTimeout) for ambient animation, and display rate
// (FAST_FPS, requestAnimationFrame) only while the target reports an interaction (drag physics,
// window travel). Back to the low-power cadence as soon as that settles.
import { FixedStepper } from './spring';

export interface Tickable {
  /** advance simulation by a fixed step (seconds) */
  update(dt: number): void;
  /** draw the current state */
  render(): void;
  /** seconds until the next tick is needed (1/12 while animating; Infinity if nothing is pending) */
  nextDelay(): number;
  /** frames per second wanted right now (FPS when omitted) */
  fps?(): number;
}

export const FPS = 12;
export const FAST_FPS = 60;
const MAX_IDLE = 5; // safety wake (s)

type Raf = (cb: () => void) => number;
type Caf = (id: number) => void;

export class Scheduler {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private raf: number | null = null;
  private running = false;
  private lastTick = 0;
  private readonly stepper = new FixedStepper(1 / FPS, FPS * 6);
  /** diagnostics */
  ticks = 0;

  constructor(
    private readonly target: Tickable,
    private readonly now: () => number = () => performance.now() / 1000,
    private readonly hidden: () => boolean = () =>
      typeof document !== 'undefined' && document.visibilityState === 'hidden',
    private readonly rafFns: { raf: Raf; caf: Caf } | null = typeof requestAnimationFrame === 'function'
      ? { raf: (cb) => requestAnimationFrame(cb), caf: (id) => cancelAnimationFrame(id) }
      : null,
  ) {}

  private fps(): number {
    return Math.max(1, this.target.fps?.() ?? FPS);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.stepper.reset(this.now());
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVis);
    this.wake();
  }

  stop(): void {
    this.running = false;
    this.cancel();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVis);
  }

  private cancel(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.raf !== null) this.rafFns?.caf(this.raf);
    this.raf = null;
  }

  private onVis = (): void => {
    if (this.hidden()) this.cancel();
    else {
      this.stepper.reset(this.now());
      this.wake();
    }
  };

  /** Something changed (event, pointer): tick soon, but never faster than the current fps. */
  wake(): void {
    if (!this.running || this.hidden()) return;
    const sinceLast = this.now() - this.lastTick;
    this.schedule(Math.max(0, 1 / this.fps() - sinceLast));
  }

  /** Draw right now (e.g. after a canvas resize cleared it), without advancing the simulation. */
  renderNow(): void {
    this.target.render();
  }

  private schedule(delaySec: number): void {
    if (!this.running) return;
    this.cancel();
    const fast = this.fps() > FPS;
    if (fast && this.rafFns && delaySec <= 1 / FPS) {
      // display rate: let the compositor pace us (vsync), not a timer
      this.raf = this.rafFns.raf(this.tick);
      return;
    }
    this.timer = setTimeout(this.tick, Math.max(0, delaySec) * 1000);
  }

  private tick = (): void => {
    this.timer = null;
    this.raf = null;
    if (!this.running || this.hidden()) return;
    const now = this.now();
    const fps = this.fps();
    if (this.rafFns && fps > FPS && now - this.lastTick < 1 / fps - 0.004) {
      this.raf = this.rafFns.raf(this.tick); // below display rate (e.g. 30 fps): skip this vsync
      return;
    }
    this.stepper.setStep(1 / fps);
    const steps = this.stepper.advance(now);
    for (let i = 0; i < steps; i++) this.target.update(this.stepper.step);
    this.target.render();
    this.lastTick = now;
    this.ticks++;
    const d = this.target.nextDelay();
    const minD = 1 / this.fps() - 0.001;
    if (Number.isFinite(d)) this.schedule(Math.min(MAX_IDLE, Math.max(d, minD)));
    else this.schedule(MAX_IDLE);
  };
}
