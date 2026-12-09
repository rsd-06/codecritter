// Crisp lean: shift whole pixel rows sideways, more the higher they are above the feet. Pure; the
// Stage copies the character layer band by band (no rotation, no resampling, so pixels never blur).

export interface ShearBand {
  /** first row (inclusive) */
  y0: number;
  /** last row (exclusive) */
  y1: number;
  /** horizontal shift, whole logical px */
  dx: number;
}

const sround = (v: number): number => (Math.sign(v) * Math.round(Math.abs(v))) || 0;

/**
 * Rows [0, height) split into bands of equal shift. `lean` is the shift at row `top`; the shift falls
 * linearly to 0 at row `feet` (and stays 0 below it).
 */
export function shearBands(height: number, top: number, feet: number, lean: number): ShearBand[] {
  const span = Math.max(1, feet - top);
  const bands: ShearBand[] = [];
  for (let y = 0; y < height; y++) {
    const dx = y >= feet ? 0 : sround((lean * Math.min(feet - y, span)) / span);
    const last = bands[bands.length - 1];
    if (last && last.dx === dx) last.y1 = y + 1;
    else bands.push({ y0: y, y1: y + 1, dx });
  }
  return bands;
}
