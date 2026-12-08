import { describe, expect, it } from 'vitest';
import { shearBands } from './shear';

describe('shearBands', () => {
  it('covers every row exactly once with whole-pixel shifts', () => {
    const b = shearBands(112, 60, 110, 3.6);
    expect(b[0]!.y0).toBe(0);
    expect(b[b.length - 1]!.y1).toBe(112);
    for (let i = 1; i < b.length; i++) expect(b[i]!.y0).toBe(b[i - 1]!.y1);
    for (const x of b) expect(Number.isInteger(x.dx)).toBe(true);
  });

  it('leans most at the head top, not at all from the feet down, and is symmetric', () => {
    const r = shearBands(112, 60, 110, 4);
    const at = (y: number) => r.find((x) => y >= x.y0 && y < x.y1)!.dx;
    expect(at(60)).toBe(4);
    expect(at(10)).toBe(4); // above the head (bubbles are drawn elsewhere) keeps the max
    expect(at(110)).toBe(0);
    expect(at(111)).toBe(0);
    const l = shearBands(112, 60, 110, -4);
    for (const y of [60, 70, 85, 100, 109]) {
      const fl = l.find((x) => y >= x.y0 && y < x.y1)!.dx;
      expect(fl + at(y)).toBe(0);
    }
  });

  it('is a single zero band when there is no lean', () => {
    expect(shearBands(112, 60, 110, 0.2)).toEqual([{ y0: 0, y1: 112, dx: 0 }]);
  });
});
