// Small builders shared by the newer characters (owl, frog, count).
import type { Part } from '../engine/rig';
import type { MouthName } from '../engine/types';
import { mirrorArm, type Pt } from './kit';

/** Centre each mouth's rows on the face at row `oy`. */
export function mouthsAt(rows: Record<MouthName, string[]>, oy: number): Record<MouthName, Part> {
  const out = {} as Record<MouthName, Part>;
  for (const k of Object.keys(rows) as MouthName[]) out[k] = { rows: rows[k], ox: Math.round(32 - rows[k][0]!.length / 2), oy };
  return out;
}

type Arm = [Pt, Pt];

/** The arm poses every rig needs, from a left shoulder and where the left hand rests. */
export function armPoses(shoulder: Pt, rest: Pt, up: Pt, holdY: number, chin: Pt): Record<string, { L: Arm; R: Arm }> {
  const arm = (h: Pt): Arm => [shoulder, h];
  const pair = (h: Pt): { L: Arm; R: Arm } => ({ L: arm(h), R: mirrorArm(arm(h)) });
  const lifted: Pt = [rest[0] - 1, rest[1] - 5];
  const wave = (h: Pt): { L: Arm; R: Arm } => ({ L: arm(rest), R: mirrorArm(arm(h)) });
  return {
    down: pair(rest),
    'knead-L': { L: arm(rest), R: mirrorArm(arm(lifted)) },
    'knead-R': { L: arm(lifted), R: mirrorArm(arm(rest)) },
    up: pair(up),
    'hold-cup': pair([27.4, holdY]),
    'hold-paper': pair([25.4, holdY]),
    chin: { L: arm(rest), R: mirrorArm(arm(chin)) },
    wave0: wave([shoulder[0] - 7.5, shoulder[1] - 9]),
    wave1: wave([shoulder[0] - 9, shoulder[1] - 6]),
  };
}
