import { describe, expect, it } from 'vitest';
import { MAX_LEAN, MAX_STRETCH, MIN_SQUASH, Mochi } from './mochi';
import { MAX_PULL } from './pull';

const DT = 1 / 60;
const run = (m: Mochi, s: number, each?: (i: number) => void): void => {
  for (let i = 0; i < Math.round(s / DT); i++) {
    each?.(i);
    m.step(DT);
  }
};

describe('Mochi drag physics', () => {
  it('stays volume preserving and clamped, even for violent vertical drags', () => {
    const m = new Mochi();
    m.lift();
    let minSy = Infinity;
    let maxSy = -Infinity;
    // the old bug: fast up/down drags turned the sprite into a pole / a pancake
    run(m, 3, (i) => {
      m.feed(0, (i % 20 < 10 ? 1 : -1) * 6000);
      const f = m.frame;
      expect(f.sx * f.sy).toBeCloseTo(1, 1);
      minSy = Math.min(minSy, f.sy);
      maxSy = Math.max(maxSy, f.sy);
    });
    expect(maxSy).toBeLessThanOrEqual(MAX_STRETCH + 1e-9);
    expect(minSy).toBeGreaterThanOrEqual(MIN_SQUASH - 1e-9);
  });

  it('pulls long while held up, stays long, and springs back after the drop', () => {
    const m = new Mochi();
    m.lift();
    run(m, 0.3, () => m.feed(0, -400, true, 2));
    run(m, 1.5, () => m.feed(0, 0, true, 2));
    expect(m.frame.pull).toBeCloseTo(2, 1);
    expect(m.active).toBe(true);
    m.drop();
    m.land();
    run(m, 2.5);
    expect(m.frame.pull).toBeCloseTo(1, 2);
    expect(m.active).toBe(false);
  });

  it('never exceeds the maximum pull, even while the spring overshoots', () => {
    const m = new Mochi();
    m.lift();
    run(m, 1, () => {
      m.feed(0, -4000, true, 99);
      expect(m.frame.pull).toBeLessThanOrEqual(MAX_PULL + 1e-9);
    });
  });

  it('a pull that is not held (settling) is ignored', () => {
    const m = new Mochi();
    run(m, 0.5, () => m.feed(0, -300, true, 2));
    expect(m.frame.pull).toBeCloseTo(1, 2);
  });

  it('sideways drags never stretch the body, they only lean', () => {
    const m = new Mochi();
    m.lift();
    run(m, 0.3);
    let minSy = Infinity;
    run(m, 1.2, () => {
      m.feed(1200, 0);
      minSy = Math.min(minSy, m.frame.sy);
    });
    expect(minSy).toBeGreaterThan(0.97);
    expect(m.frame.lean).toBeLessThan(0);
  });

  it('a vertical move stretches a little even when not held (settling)', () => {
    const v = new Mochi();
    run(v, 0.6, () => v.feed(0, -1200));
    expect(v.frame.sy).toBeGreaterThan(1.08);
  });

  it('leans against horizontal motion, within the limit', () => {
    const m = new Mochi();
    run(m, 0.6, () => m.feed(3000, 0));
    expect(m.frame.lean).toBeLessThan(-1);
    expect(Math.abs(m.frame.lean)).toBeLessThanOrEqual(MAX_LEAN);
  });

  it('filters cursor noise: tiny jitter does not visibly deform', () => {
    const m = new Mochi();
    run(m, 1, (i) => m.feed((i % 2 ? 1 : -1) * 120, (i % 2 ? -1 : 1) * 120));
    const f = m.frame;
    expect(Math.abs(f.sy - 1) * 64).toBeLessThan(0.5); // under half a sprite pixel
    expect(Math.abs(f.lean)).toBeLessThan(0.5);
  });

  it('wobbles after a release and then settles back to rest', () => {
    const m = new Mochi();
    run(m, 0.5, () => m.feed(0, -1500));
    m.feed(0, 0, false);
    const seen: number[] = [];
    run(m, 0.6, () => seen.push(m.frame.sy));
    expect(Math.min(...seen)).toBeLessThan(1); // overshoots past rest once (the wobble)
    run(m, 1.5);
    expect(m.active).toBe(false);
    expect(m.frame.sy).toBeCloseTo(1, 2);
    expect(m.frame.lean).toBeCloseTo(0, 1);
  });

  it('landing gives a soft squash that recovers', () => {
    const m = new Mochi();
    m.land(1);
    let min = 1;
    run(m, 0.3, () => (min = Math.min(min, m.frame.sy)));
    expect(min).toBeLessThan(0.95);
    expect(min).toBeGreaterThanOrEqual(MIN_SQUASH);
    run(m, 1.5);
    expect(m.active).toBe(false);
  });

  it('ignores garbage samples', () => {
    const m = new Mochi();
    m.feed(Number.NaN, Number.POSITIVE_INFINITY);
    run(m, 0.2);
    expect(Number.isFinite(m.frame.sy)).toBe(true);
    expect(m.frame.sy).toBeCloseTo(1, 3);
  });
});
