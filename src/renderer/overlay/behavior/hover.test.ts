import { describe, expect, it } from 'vitest';
import { HoverGate, REASSERT_S } from './hover';

/** Fake shell: the overlay window's real click-through flag. */
class Shell {
  interactive = false;
  /** show-after-hide, a peek slide or a native menu reset click-through without telling the renderer */
  reset(): void {
    this.interactive = false;
  }
}

describe('HoverGate (click-through over the critter)', () => {
  it('sends only changes while the state is fresh', () => {
    const g = new HoverGate();
    expect(g.update(true, 0)).toBe(true);
    expect(g.update(true, 0.1)).toBeNull();
    expect(g.update(false, 0.2)).toBe(false);
    expect(g.update(false, 0.3)).toBeNull();
  });

  // Regression (user video: peek + pause reactions, right-click went to the browser behind the critter):
  // the shell made the window click-through again while the renderer's cache still said "interactive",
  // so hovering the visible head never re-enabled clicks.
  it('recovers when the shell silently resets click-through while the cursor stays on the critter', () => {
    const g = new HoverGate();
    const shell = new Shell();
    const hover = (over: boolean, t: number) => {
      const v = g.update(over, t);
      if (v !== null) shell.interactive = v;
    };
    hover(true, 0);
    expect(shell.interactive).toBe(true);
    shell.reset(); // e.g. companion hidden + shown, peek slide, menu closed
    hover(true, 0.05);
    hover(true, 0.1);
    let t = 0.1;
    while (!shell.interactive && t < 2) hover(true, (t += 1 / 30));
    expect(shell.interactive).toBe(true);
    expect(t).toBeLessThanOrEqual(REASSERT_S + 0.05);
  });

  it('invalidate() makes the very next hit-test go through', () => {
    const g = new HoverGate();
    g.update(true, 0);
    g.invalidate();
    expect(g.update(true, 0.01)).toBe(true);
  });

  it('also re-asserts click-through away from the critter (clicks must reach other apps)', () => {
    const g = new HoverGate();
    g.update(false, 0);
    expect(g.update(false, 0.2)).toBeNull();
    expect(g.update(false, REASSERT_S + 0.01)).toBe(false);
  });
});
