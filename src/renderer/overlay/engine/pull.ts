// Mochi pull (pure): how far a held critter is pulled long, and which sprite rows give way.
// The feet stay put, the head keeps its shape, and the body between them does the stretching.

/** Longest pull, as a multiple of the standing height. Keep in sync with src-tauri/src/motion.rs. */
export const MAX_PULL = 2.2;
const PULL_PX = 34;
const DEAD_PX = 3;

/** Pull for a cursor `rise` logical px above the lowest point it reached since the grab. */
export function pullFor(rise: number): number {
  return 1 + (MAX_PULL - 1) * Math.tanh(Math.max(0, rise - DEAD_PX) / PULL_PX);
}

export interface PullShape {
  /** topmost drawn row */
  top: number;
  /** first row below the head */
  neck: number;
  /** rows from here down never move (feet) */
  foot: number;
}

export interface PullRow {
  /** source row */
  y: number;
  /** destination span, box rows (fractional; the caller snaps after its own scaling) */
  y0: number;
  y1: number;
  /** width factor about the centre line */
  kx: number;
}

const HEAD_GIVE = 0.14;
const RAMP = 3;

/** How much a row gives way: a little in the head, fully in the body, none in the feet. */
const give = (y: number, s: PullShape): number => {
  if (y >= s.foot) return 0;
  const u = Math.min(1, Math.max(0, (y + 0.5 - (s.neck - RAMP)) / RAMP));
  return HEAD_GIVE + (1 - HEAD_GIVE) * u;
};

/** Every sprite row with its place after a pull of `p` (1 = at rest), top to bottom, without gaps. */
export function pullRows(p: number, s: PullShape, rows = 64): PullRow[] {
  const total = (p - 1) * (s.foot - s.top);
  let sum = 0;
  for (let y = s.top; y < s.foot; y++) sum += give(y, s);
  const per = sum > 0 ? total / sum : 0;
  const thin = 1 - 1 / Math.sqrt(p);
  const out: PullRow[] = new Array<PullRow>(rows);
  let y1 = rows;
  for (let y = rows - 1; y >= 0; y--) {
    const g = y >= s.top ? give(y, s) : 0;
    const y0 = y1 - 1 - per * g;
    // the waist narrows most half way up the body, so it joins the head and the feet smoothly
    const v = (y - s.neck) / Math.max(1, s.foot - s.neck);
    const waist = v > 0 && v < 1 ? Math.sin(Math.PI * v) : 0;
    out[y] = { y, y0, y1, kx: 1 - thin * (0.1 * (g > 0 ? 1 : 0) + 0.45 * waist) };
    y1 = y0;
  }
  return out;
}

/** Where box row `y` ends up after a pull of `p`. */
export function pullY(y: number, p: number, s: PullShape): number {
  if (p <= 1) return y;
  const rows = pullRows(p, s);
  const i = Math.min(rows.length - 1, Math.max(0, Math.floor(y)));
  const r = rows[i]!;
  return r.y0 + (y - i) * (r.y1 - r.y0);
}
