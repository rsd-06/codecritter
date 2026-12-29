// Count Dusk: an original pint-sized vampire. Lilac skin, slicked-back hair with a silver streak, a tall
// plum collar lined in amber and a star brooch. The cape swirls when he hops, opens into bat wings when
// you carry him, and he sleeps hanging upside down from a perch.
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, MouthName } from '../engine/types';
import { createRigCharacter, defaultPoses, splitLR, type RigDef, type RigFrame } from './kit';
import { armPoses, mouthsAt } from './parts';
import { buildCup, buildLaptop, buildNote, buildRoll } from './props';

const EYE = { lx: 26.6, rx: 37.4, cy: 35, hw: 2.8, hh: 3.4 };

function buildHead(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 34, 11, 10, 'b').ellipse(32, 38, 9.6, 6.6, 'b');
  b.underShade('b', 's');
  return makePart(b.rows());
}

function buildHair(): Part {
  const b = new GridBuilder();
  // slicked straight back: a smooth dome that hugs the skull down to the ears
  b.ellipse(32, 31, 12, 9.4, 'p');
  // the bare forehead, two arches meeting in a widow's peak
  b.both(() => b.ellipse(26.6, 35, 6.2, 7, '.'));
  b.rect(18, 36, 28, 6, '.');
  b.poly([[29, 28], [35, 28], [32, 33]], 'p');
  b.topLight('p', 'q');
  // comb lines, and one silver streak sweeping back from the peak
  b.both(() => b.set(27, 24, 'q').set(26, 25, 'q').set(24, 26, 'q'));
  b.poly([[33, 28.4], [35.6, 28.4], [40, 23], [37.4, 21.6]], 'H', { over: 'pq' });
  return makePart(b.rows());
}

function buildBody(): Part {
  const b = new GridBuilder();
  b.poly([[25, 45], [39, 45], [44, 61], [20, 61]], 'p');
  b.underShade('p', 'q');
  // the cape parts over a pale shirt, amber lining along both edges
  b.poly([[29.4, 46], [34.6, 46], [37.4, 61], [26.6, 61]], 'a', { over: 'pq' });
  b.poly([[30.4, 46], [33.6, 46], [35.8, 61], [28.2, 61]], 'w', { over: 'a' });
  b.set(31, 54, 'l').set(31, 57, 'l');
  // star brooch
  b.stamp(['.Y.', 'YWY', '.y.'], 30, 46);
  return makePart(b.rows());
}

function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.ellipse(28, 61, 3, 1.4, 'N'));
  return makePart(b.rows());
}

function collar(): Part {
  const b = new GridBuilder();
  b.both(() => {
    b.poly([[31, 49], [18, 47], [14, 33], [20, 37], [26, 46]], 'p');
    b.poly([[28, 47], [19.6, 45], [16.6, 36.6], [21, 39], [26, 46]], 'a', { over: 'p' });
  });
  return makePart(b.rows());
}

/** Cape swirl for hops: the hem flies out to one side. */
function swirl(side: 1 | -1): Part {
  const b = new GridBuilder();
  const X = (x: number): number => 32 + (x - 32) * side;
  b.poly([[X(28), 46], [X(48), 50], [X(55), 58], [X(47), 57], [X(44), 61], [X(26), 60]], 'p');
  b.poly([[X(34), 50], [X(46), 52], [X(50), 56], [X(38), 58]], 'a', { over: 'p' });
  return makePart(b.rows());
}

/** Bat wings: scalloped, up or down. */
function wings(up: boolean): Part {
  const b = new GridBuilder();
  const y = up ? 30 : 44;
  b.both(() => {
    b.poly([[27, 46], [17, y], [4, y + 4], [3, y + 16], [9, y + 12], [13, y + 17], [18, y + 13], [24, 57]], 'p');
    b.capsule(26, 47, 17, y + 1, 0.8, 'a').capsule(17, y + 1, 5, y + 5, 0.8, 'a');
  });
  return makePart(b.rows());
}

function perch(): Part {
  const b = new GridBuilder();
  b.rect(17, 61, 30, 2, 'B').rect(17, 62, 30, 1, 'D');
  return makePart(b.rows());
}

const EARS: Record<EarPose, readonly [number, number]> = {
  neutral: [14.6, 29],
  perk: [15.6, 26.6],
  droop: [14, 36.6],
  back: [15.6, 32.6],
  flare: [12.6, 30],
};

function buildEars(): Record<EarPose, { L: Part; R: Part }> {
  const out = {} as Record<EarPose, { L: Part; R: Part }>;
  for (const k of Object.keys(EARS) as EarPose[]) {
    const [tx, ty] = EARS[k];
    const b = new GridBuilder();
    b.both(() => b.poly([[23, 32], [tx, ty], [22, 39]], 'b').set(20, 35, 's'));
    out[k] = splitLR(b);
  }
  return out;
}

const MOUTHS: Record<MouthName, string[]> = {
  neutral: ['ooooo', '.W...'],
  happy: ['o.....o', '.ooooo.', '..W.W..'],
  open: ['.ooooo.', 'oWRRRWo', 'oRRTRRo', '.ooooo.'],
  o: ['.ooo.', 'oWRWo', 'oRRRo', '.ooo.'],
  flat: ['oooooo', '.W....'],
  smirk: ['.....o', 'ooooo.', '..W...'],
  'cat-smile': ['o..o..o', '.oo.oo.', '.W...W.'],
  grin: ['ooooooo', 'oWRRRWo', '.ooooo.'],
  wobbly: ['.o.o.o', 'o.o.o.', '.W....'],
  tongue: ['ooooo', '.WoTo', '..oTo', '...o.'],
  yawn: ['.ooooo.', 'oWRRRWo', 'oRRRRRo', 'oRTTTRo', '.ooooo.'],
};

const FLAP_HZ = 7;

function touches(): Pick<RigDef, 'frame' | 'motion'> {
  const col = { part: collar() };
  const wing = [wings(true), wings(false)] as const;
  const hem = [swirl(1), swirl(-1)] as const;
  const bar = { part: perch(), at: 'fixed' as const };
  const rest: RigFrame = { back: [col] };
  const hanging: RigFrame = { back: [col], front: [bar], upsideDown: true };
  const flying: RigFrame[] = wing.map((part) => ({ back: [{ part }, col], ears: { L: 'perk', R: 'perk' } }));
  const swirling: RigFrame[] = hem.map((part) => ({ back: [{ part }, col] }));
  const petted: RigFrame[] = [0, 1].map((dy) => ({ back: [col], head: { dy }, ears: { L: 'droop', R: 'droop' }, mouth: 'cat-smile' }));
  const pick = (list: RigFrame[], hz: number, t: number): RigFrame => list[Math.floor(t * hz) % list.length]!;
  return {
    frame({ st, t }): RigFrame {
      if (st.pose === 'sleep') return hanging;
      if (st.held) return pick(flying, FLAP_HZ, t);
      if (st.offsetY <= -3) return pick(swirling, FLAP_HZ, t);
      if (st.petted) return pick(petted, 2, t);
      return rest;
    },
    motion({ st, t }): number {
      if (st.pose === 'sleep') return Infinity;
      if (st.held || st.offsetY <= -3) return 1 / FLAP_HZ - (t % (1 / FLAP_HZ));
      return st.petted ? 0.5 - (t % 0.5) : Infinity;
    },
  };
}

export function createCountRig(): RigDef {
  return {
    id: 'count',
    head: buildHead(),
    hair: buildHair(),
    body: buildBody(),
    feet: buildFeet(),
    ears: buildEars(),
    mouths: mouthsAt(MOUTHS, 40),
    eye: {
      style: 'sclera',
      ...EYE,
      baseLid: 1.4,
      browDy: 2,
      browKey: 'p',
      browW: 5,
      irisR: 2.1,
      irisKey: 'e',
      scleraKey: 'k',
      ringKey: 'b',
      lidKey: 's',
      lidEdgeKey: 'o',
      lineKey: 'o',
    },
    arms: {
      sleeve: 'p',
      hand: 'b',
      r: 1.8,
      hr: 1.9,
      claw: null,
      poses: armPoses([25.4, 49], [23.4, 56.4], [13.6, 31], 53.6, [28.6, 46.6]),
    },
    poses: { ...defaultPoses(), sleep: { bodyDy: 0, headDy: 1, headDx: 0, sx: 1, sy: 1, feetSpread: 0 } },
    props: { cup: buildCup(29, 49), laptop: buildLaptop(), note: buildNote(49), roll: buildRoll(51) },
    sheet: { x: 26, y: 55, w: 12 },
    face: { blushY: 39, blushDx: 3, sweat: [42, 25], vein: [37, 24], tearY: 37, steam: [15, 20] },
    headCy: 34,
    shadowW: 12,
    hangs: true,
    ...touches(),
  };
}

export const createCount = (palette: Palette) => createRigCharacter(createCountRig(), palette);
