import { describe, expect, it } from 'vitest';
import { MAX_PULL, pullFor, pullRows, pullY, type PullShape } from './pull';

const S: PullShape = { top: 18, neck: 46, foot: 58 };

describe('mochi pull', () => {
  it('grows with the lift, ignores a twitch, and never passes the maximum', () => {
    expect(pullFor(-50)).toBe(1);
    expect(pullFor(2)).toBe(1);
    expect(pullFor(20)).toBeGreaterThan(1.4);
    expect(pullFor(5000)).toBeLessThanOrEqual(MAX_PULL);
    expect(pullFor(120)).toBeGreaterThan(MAX_PULL - 0.05);
  });

  it('leaves every row in place at rest', () => {
    for (const r of pullRows(1, S)) {
      expect(r.y0).toBeCloseTo(r.y, 9);
      expect(r.kx).toBeCloseTo(1, 9);
    }
  });

  it('keeps the feet planted, has no gaps, and makes the critter exactly p times as tall', () => {
    const rows = pullRows(2, S);
    expect(rows[60]!.y0).toBeCloseTo(60, 9);
    for (let y = 1; y < 64; y++) expect(rows[y]!.y0).toBeCloseTo(rows[y - 1]!.y1, 9);
    expect(S.foot - pullY(S.top, 2, S)).toBeCloseTo(2 * (S.foot - S.top), 6);
  });

  it('stretches the body far more than the face', () => {
    const rows = pullRows(2.2, S);
    const h = (y: number): number => rows[y]!.y1 - rows[y]!.y0;
    expect(h(30)).toBeLessThan(1.5);
    expect(h(52)).toBeGreaterThan(3);
  });
});
