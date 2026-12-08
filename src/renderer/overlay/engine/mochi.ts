// "Mochi" body physics for dragging (pure, no DOM). The window itself follows the cursor on a
// critically damped spring in the shell (src-tauri/src/motion.rs); this turns that window motion into
// a soft-body deformation of the sprite:
// - squash/stretch along the direction of travel, volume preserving (sx * sy = 1), clamped to
//   [MIN_SQUASH, MAX_STRETCH];
// - a gentle lean (row shear) against horizontal velocity;
// - an under-damped jelly spring, so a stop or a release wobbles briefly and settles;
// - impulses for pick-up (stretch) and landing (soft squash).
// Input velocities are low-pass filtered so cursor noise never reaches the pixels.

export const MAX_STRETCH = 1.25;
export const MIN_SQUASH = 1 / MAX_STRETCH; // 0.8: keeps sx * sy = 1 at both clamps
/** ln-deformation per logical px/s of (|vy| - |vx|): 1000 px/s ~ 13% stretch */
const K_VEL = 1.2e-4;
/** shear px at the head top per logical px/s of horizontal velocity */
const K_LEAN = 0.006;
export const MAX_LEAN = 4;
/** velocity low-pass time constant (s) */
const TAU = 0.045;

/** Damped oscillator x'' = -w^2 (x - target) - 2 z w x', integrated with fixed sub-steps. */
class Jelly {
  x = 0;
  v = 0;
  constructor(
    private readonly w: number,
    private readonly z: number,
  ) {}
  step(target: number, dt: number): void {
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.w * this.w * (this.x - target) - 2 * this.z * this.w * this.v) * h;
      this.x += this.v * h;
    }
  }
  settled(target: number): boolean {
    return Math.abs(this.x - target) < 0.004 && Math.abs(this.v) < 0.03;
  }
  reset(): void {
    this.x = this.v = 0;
  }
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export interface MochiFrame {
  sx: number;
  sy: number;
  /** horizontal shift of the head top relative to the feet, logical px (+ = leans right) */
  lean: number;
}

export class Mochi {
  /** filtered window velocity, logical px/s */
  vx = 0;
  vy = 0;
  /** the shell reports motion (dragging or settling) */
  private moving = false;
  private readonly deform = new Jelly(17, 0.38); // log(sy)
  private readonly tilt = new Jelly(13, 0.45); // lean px
  private rawVx = 0;
  private rawVy = 0;

  /** Window velocity sample (logical px/s). `moving` = false once the shell has stopped the window. */
  feed(vx: number, vy: number, moving = true): void {
    this.rawVx = Number.isFinite(vx) ? vx : 0;
    this.rawVy = Number.isFinite(vy) ? vy : 0;
    this.moving = moving;
    if (!moving) this.rawVx = this.rawVy = 0;
  }

  /** Picked up: a small upward stretch. */
  lift(): void {
    this.deform.v += 2.2;
  }

  /** Reached its resting place: a soft landing squash. `impact` 0..1 scales it. */
  land(impact = 1): void {
    this.deform.v -= 2.6 * clamp(impact, 0.3, 1);
    this.moving = false;
    this.rawVx = this.rawVy = 0;
  }

  step(dt: number): void {
    if (dt <= 0) return;
    const a = 1 - Math.exp(-dt / TAU);
    this.vx += (this.rawVx - this.vx) * a;
    this.vy += (this.rawVy - this.vy) * a;
    const target = clamp(K_VEL * (Math.abs(this.vy) - Math.abs(this.vx)), Math.log(MIN_SQUASH), Math.log(MAX_STRETCH));
    this.deform.step(target, dt);
    this.tilt.step(clamp(-this.vx * K_LEAN, -MAX_LEAN, MAX_LEAN), dt);
    // keep the state bounded so a long fling cannot wind the springs up
    const lim = Math.log(MAX_STRETCH) * 1.6;
    this.deform.x = clamp(this.deform.x, -lim, lim);
    this.tilt.x = clamp(this.tilt.x, -MAX_LEAN * 1.5, MAX_LEAN * 1.5);
  }

  get frame(): MochiFrame {
    const sy = clamp(Math.exp(this.deform.x), MIN_SQUASH, MAX_STRETCH);
    return { sx: 1 / sy, sy, lean: clamp(this.tilt.x, -MAX_LEAN, MAX_LEAN) };
  }

  /** Needs display-rate frames (moving, or still wobbling). */
  get active(): boolean {
    return (
      this.moving ||
      Math.abs(this.vx) > 2 ||
      Math.abs(this.vy) > 2 ||
      !this.deform.settled(0) ||
      !this.tilt.settled(0)
    );
  }

  reset(): void {
    this.vx = this.vy = this.rawVx = this.rawVy = 0;
    this.moving = false;
    this.deform.reset();
    this.tilt.reset();
  }
}
