import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scheduler, type Tickable } from './scheduler';

describe('Scheduler', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = (delay: () => number) => {
    let now = 0;
    const t = { updates: 0, renders: 0 };
    const target: Tickable = {
      update: () => t.updates++,
      render: () => t.renders++,
      nextDelay: delay,
    };
    const s = new Scheduler(target, () => now / 1000, () => false);
    vi.spyOn(globalThis, 'setTimeout');
    const advance = (ms: number) => {
      for (let i = 0; i < ms; i += 5) {
        now += 5;
        vi.advanceTimersByTime(5);
      }
    };
    return { s, t, advance };
  };

  it('runs at ~12 fps while animating', () => {
    const { s, t, advance } = make(() => 1 / 12);
    s.start();
    advance(2000);
    expect(t.renders).toBeGreaterThan(18);
    expect(t.renders).toBeLessThan(30);
    s.stop();
  });

  it('idles with very few redraws and still advances sim time', () => {
    const { s, t, advance } = make(() => 1.0);
    s.start();
    advance(5000);
    expect(t.renders).toBeLessThanOrEqual(7);
    expect(t.updates).toBeGreaterThan(40); // fixed steps keep timers honest
    s.stop();
  });

  it('runs at display rate only while the target asks for it, then drops back', () => {
    let fast = true;
    let now = 0;
    const t = { updates: 0, renders: 0, dts: [] as number[] };
    const target: Tickable = {
      update: (dt) => {
        t.updates++;
        t.dts.push(dt);
      },
      render: () => t.renders++,
      nextDelay: () => (fast ? 1 / 60 : 1.0),
      fps: () => (fast ? 60 : 12),
    };
    const frames: (() => void)[] = [];
    const s = new Scheduler(target, () => now / 1000, () => false, {
      raf: (cb) => frames.push(cb),
      caf: () => undefined,
    });
    s.start();
    const pump = (ms: number): void => {
      for (let i = 0; i < ms; i += 16) {
        now += 16;
        vi.advanceTimersByTime(16);
        const due = frames.splice(0);
        for (const f of due) f();
      }
    };
    pump(1000);
    expect(t.renders).toBeGreaterThan(50); // ~60 fps through rAF
    expect(Math.max(...t.dts)).toBeCloseTo(1 / 60, 6);
    fast = false;
    const before = t.renders;
    pump(3000);
    expect(t.renders - before).toBeLessThanOrEqual(5); // back to the low-power cadence
    s.stop();
  });

  it('wake() redraws promptly but not faster than fps cap', () => {
    const { s, t, advance } = make(() => Infinity);
    s.start();
    advance(100);
    const before = t.renders;
    for (let i = 0; i < 30; i++) {
      s.wake();
      advance(10);
    }
    expect(t.renders - before).toBeLessThanOrEqual(5);
    expect(t.renders - before).toBeGreaterThanOrEqual(2);
    s.stop();
  });
});
