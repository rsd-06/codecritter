import { describe, expect, it } from 'vitest';
import { MAX_PULL } from '../engine/pull';
import { textWidth } from '../engine/font';
import { STRETCH_INTRO_S, STRETCH_MOVES, STRETCH_TOTAL_S, stretchPhase, stretchPose } from './stretchRoutine';

describe('stretch routine', () => {
  it('runs hello, every move in order, goodbye', () => {
    const seen: string[] = [];
    for (let t = 0; t < STRETCH_TOTAL_S; t += 0.1) {
      const p = stretchPhase(t);
      const id = p.kind === 'move' ? STRETCH_MOVES[p.index]!.label : p.kind;
      if (seen[seen.length - 1] !== id) seen.push(id);
    }
    expect(seen).toEqual(['intro', ...STRETCH_MOVES.map((m) => m.label), 'outro']);
  });

  it('counts whole seconds down to 1 within a move', () => {
    const left = [0, 1, 2, 3, 4].map((s) => {
      const p = stretchPhase(STRETCH_INTRO_S + s + 0.01);
      return p.kind === 'move' ? p.left : 0;
    });
    expect(left).toEqual([5, 4, 3, 2, 1]);
  });

  it('starts and ends every move near rest, so moves flow into each other', () => {
    STRETCH_MOVES.forEach((_, i) => {
      for (const u of [0, 1]) {
        const p = stretchPose(i, u);
        expect(p.pull).toBeCloseTo(1, 2);
        expect(p.bend).toBeCloseTo(0, 2);
      }
      expect(stretchPose(i, 0.5).pull).toBeLessThan(MAX_PULL);
    });
  });

  it('leans to the side it names', () => {
    expect(stretchPose(1, 0.5).bend).toBeLessThan(-8);
    expect(stretchPose(2, 0.5).bend).toBeGreaterThan(8);
  });

  it('labels fit the panel', () => {
    for (const m of STRETCH_MOVES) expect(textWidth(m.label)).toBeLessThan(80);
  });
});
