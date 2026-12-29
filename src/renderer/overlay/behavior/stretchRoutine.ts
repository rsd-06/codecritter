// The stretch break the critter leads (pure): a fixed list of moves, each held long enough to follow.
// It faces you, so it leans to the same side of the screen as you do.
import type { ExpressionName, PawPose, PoseName } from '../engine/types';

export interface StretchMove {
  /** pixel-font label shown above the critter */
  label: string;
  sec: number;
}

export const STRETCH_INTRO_S = 2.6;
export const STRETCH_OUTRO_S = 2.4;

export const STRETCH_MOVES: readonly StretchMove[] = [
  { label: 'Reach up high', sec: 5 },
  { label: 'Lean left', sec: 4 },
  { label: 'Lean right', sec: 4 },
  { label: 'Roll shoulders', sec: 5 },
  { label: 'Touch your toes', sec: 4 },
];

const MOVES_S = STRETCH_MOVES.reduce((a, m) => a + m.sec, 0);
/** The whole break, hello to goodbye. */
export const STRETCH_TOTAL_S = STRETCH_INTRO_S + MOVES_S + STRETCH_OUTRO_S;

export type StretchPhase =
  | { kind: 'intro' }
  | { kind: 'move'; index: number; /** 0..1 through this move */ u: number; /** whole seconds left */ left: number }
  | { kind: 'outro' };

export function stretchPhase(t: number): StretchPhase {
  let at = t - STRETCH_INTRO_S;
  if (at < 0) return { kind: 'intro' };
  for (let index = 0; index < STRETCH_MOVES.length; index++) {
    const { sec } = STRETCH_MOVES[index]!;
    if (at < sec) return { kind: 'move', index, u: at / sec, left: Math.max(1, Math.ceil(sec - at - 1e-6)) };
    at -= sec;
  }
  return { kind: 'outro' };
}

export interface StretchPose {
  pose: PoseName;
  paws: PawPose;
  expression: ExpressionName;
  /** mochi pull, 1 = standing height */
  pull: number;
  /** sideways lean, px at the head */
  bend: number;
  reach: number;
}

/** Ease into the move, hold it with a slow breath, ease out. 0..1 */
const hold = (u: number): number => {
  const edge = Math.min(1, Math.min(u, 1 - u) / 0.2);
  const s = edge * edge * (3 - 2 * edge);
  return s * (0.92 + 0.08 * Math.sin(u * Math.PI * 6));
};

/** What the critter does during move `index`, `u` of the way through. */
export function stretchPose(index: number, u: number): StretchPose {
  const h = hold(u);
  switch (index) {
    case 0:
      return { pose: 'stretch', paws: 'up', expression: 'happy', pull: 1 + 0.42 * h, bend: 0, reach: 1 };
    case 1:
    case 2: {
      const side = index === 1 ? -1 : 1;
      return {
        pose: 'stretch',
        paws: side < 0 ? 'side-L' : 'side-R',
        expression: 'relaxed',
        pull: 1 + 0.16 * h,
        bend: side * 11 * h,
        reach: 1,
      };
    }
    case 3:
      return { pose: 'sit', paws: 'roll', expression: 'relaxed', pull: 1, bend: 0, reach: 1 };
    default:
      return { pose: 'crouch', paws: 'toes', expression: 'determined', pull: 1, bend: 0, reach: 1 - 0.14 * h };
  }
}
