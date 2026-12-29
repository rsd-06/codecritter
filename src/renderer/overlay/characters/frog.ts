// Frog: an original sleepy frog. Low and wide, eyes on top of the head behind heavy lids, a mile-wide
// mouth and a lily pad for a hat. It puffs its throat when petted, flicks its tongue when it pounces at
// the cursor, and drops off to sleep sooner than anyone else.
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, MouthName } from '../engine/types';
import { createRigCharacter, defaultPoses, type RigDef, type RigFrame } from './kit';
import { armPoses, mouthsAt } from './parts';
import { buildCup, buildLaptop, buildNote, buildRoll } from './props';

const EYE = { lx: 22, rx: 42, cy: 30.5, hw: 4.2, hh: 4.2 };

function buildHead(): Part {
  const b = new GridBuilder();
  b.both(() => b.ellipse(22, 30.6, 6.6, 6.8, 'b'));
  b.ellipse(32, 40, 16, 8.4, 'b');
  b.underShade('b', 's').topLight('b', 'u');
  b.ellipse(32, 45.6, 12.4, 3.6, 'w', { over: 'bs' });
  // freckles and nostrils
  b.both(() => b.set(18, 38, 's').set(20, 40, 's').set(17, 41, 's').set(30, 37, 'd'));
  return makePart(b.rows());
}

/** A lily pad worn as a hat, with a small flower: the part that shows when it peeks. */
function buildPad(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 31, 3.6, 1.6, 'a');
  b.stamp(['.TTT.', 'TTYTT', '.TTT.'], 30, 27);
  return makePart(b.rows(), { outlineCh: 'z' });
}

function buildBody(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 54, 11.6, 7.4, 'b');
  // folded hind legs
  b.both(() => b.ellipse(20.6, 56.6, 5, 4.6, 'b'));
  b.underShade('b', 's');
  b.ellipse(32, 54.6, 7.4, 6.4, 'w', { over: 'bs' });
  b.underShade('w', 'l');
  return makePart(b.rows());
}

function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.ellipse(20.4, 61, 6, 1.6, 'b').set(15, 61, 'u').set(18, 61, 'u').set(21, 61, 'u'));
  return makePart(b.rows());
}

/** Frogs have no outer ears: a speck behind the head keeps the rig's ear slots filled. */
function noEars(): Record<EarPose, { L: Part; R: Part }> {
  const speck: Part = { rows: ['b'], ox: 32, oy: 40 };
  const pair = { L: speck, R: speck };
  return { neutral: pair, perk: pair, droop: pair, back: pair, flare: pair };
}

const wide = (mid: string): string => `o${mid.padStart(15, 'o').slice(-15)}o`;
const MOUTHS: Record<MouthName, string[]> = {
  neutral: ['o...............o', `.${'o'.repeat(15)}.`],
  happy: ['o...............o', '.oo...........oo.', '...ooooooooooo...'],
  open: [wide(''), 'oRRRRRRRRRRRRRRRo', '.oRRRTTTTTTTRRRo.', '..ooooooooooooo..'],
  o: ['..ooooo..', '.oRRRRRo.', '.oRTTTRo.', '..ooooo..'],
  flat: ['o'.repeat(17)],
  smirk: ['................o', `.${'o'.repeat(15)}.`],
  'cat-smile': ['o.......o.......o', '.ooooooo.ooooooo.'],
  grin: ['o...............o', `.${'o'.repeat(15)}.`, '..oRRRRRRRRRRRo..', '...ooooooooooo...'],
  wobbly: ['.oo..oo..oo..oo..', 'o..oo..oo..oo..oo'],
  tongue: ['o...............o', `.${'o'.repeat(15)}.`, '.......oTTTo.....', '........ooo......'],
  yawn: ['..ooooooooooooo..', '.oRRRRRRRRRRRRRo.', 'oRRRRRRRRRRRRRRRo', 'oRRRTTTTTTTTTRRRo', '.oTTTTTTTTTTTTTo.', '..ooooooooooooo..'],
};

function throat(size: number): Part {
  const b = new GridBuilder();
  b.ellipse(32, 48 + size * 0.4, 6 + size, 2.6 + size, 'w');
  b.topLight('w', 'W').underShade('w', 'l');
  return makePart(b.rows());
}

/** The tongue, out as far as `len`, towards the side the frog is looking. */
function tongue(side: number, len: number): Part {
  const b = new GridBuilder();
  const x = 32 + side * len;
  const y = 44 - len * 0.55;
  b.capsule(32, 44, x, y, 1, 'T').ellipse(x, y, 2.2, 2.2, 'T').set(Math.round(x) - 1, Math.round(y) - 1, 'W');
  return makePart(b.rows());
}

const PUFF_S = 0.4;

function touches(): Pick<RigDef, 'frame' | 'motion'> {
  const pad = { part: buildPad(), at: 'head' as const };
  const puffs = [throat(0.4), throat(2.4), throat(4), throat(2.4)];
  const flicks = { L: [tongue(-1, 14), tongue(-1, 24)], R: [tongue(1, 14), tongue(1, 24)] };
  const rest: RigFrame = { front: [pad] };
  const puffed: RigFrame[] = puffs.map((part) => ({ front: [{ part, at: 'head' }, pad], mouth: 'cat-smile' }));
  return {
    frame({ st, t }): RigFrame {
      if (st.petted) return puffed[Math.floor(t / PUFF_S) % puffed.length]!;
      if (st.pose === 'pounce' && !st.held && st.paws !== 'up') {
        const f = flicks[st.eyes.lookX < 0 ? 'L' : 'R'];
        return { front: [{ part: f[Math.floor(t * 12) % 2]!, at: 'head' }, pad], mouth: 'open' };
      }
      return rest;
    },
    motion({ st, t }): number {
      if (st.petted) return PUFF_S - (t % PUFF_S);
      return st.pose === 'pounce' ? 1 / 12 : Infinity;
    },
  };
}

export function createFrogRig(): RigDef {
  return {
    id: 'frog',
    head: buildHead(),
    body: buildBody(),
    feet: buildFeet(),
    ears: noEars(),
    mouths: mouthsAt(MOUTHS, 41),
    eye: {
      style: 'sclera',
      ...EYE,
      baseLid: 2.6,
      browDy: 3,
      browKey: 'd',
      irisR: 2.5,
      irisKey: 'e',
      scleraKey: 'k',
      ringKey: 'b',
      lidKey: 'u',
      lidEdgeKey: 'o',
      lineKey: 'o',
      travel: [1.6, 1.1],
    },
    arms: { hand: 'b', r: 1.7, hr: 2.2, claw: 'u', poses: armPoses([24.6, 51], [25, 59], [11, 34], 53.6, [28, 48]) },
    poses: {
      ...defaultPoses(),
      crouch: { bodyDy: 2, headDy: 4, headDx: 0, sx: 1.08, sy: 0.9, feetSpread: 0 },
      sleep: { bodyDy: 2, headDy: 7, headDx: 0, sx: 1.12, sy: 0.88, feetSpread: 0 },
    },
    props: { cup: buildCup(29, 49), laptop: buildLaptop(), note: buildNote(49), roll: buildRoll(51) },
    sheet: { x: 26, y: 55, w: 12 },
    face: { blushY: 38, blushDx: -1, sweat: [47, 25], vein: [30, 23], tearY: 36, steam: [16, 20] },
    headCy: 38,
    shadowW: 16,
    ...touches(),
  };
}

export const createFrog = (palette: Palette) => createRigCharacter(createFrogRig(), palette);
