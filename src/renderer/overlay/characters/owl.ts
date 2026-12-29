// Owl: an original tiny wise owl. Round as a teapot, big slow-blinking eyes behind gold-rimmed
// spectacles, soft ear tufts and stubby wings for arms. Its head swivels after the cursor, it nods when
// an agent finishes, and it sleeps with one eye open.
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, ExpressionName, MouthName } from '../engine/types';
import { createRigCharacter, defaultPoses, splitLR, type FrameCtx, type RigDef, type RigFrame } from './kit';
import { armPoses, mouthsAt } from './parts';
import { buildCup, buildLaptop, buildNote, buildRoll } from './props';

const EYE = { lx: 26, rx: 38, cy: 33, hw: 4, hh: 4 };

function buildHead(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 33, 14, 11, 'b').ellipse(32, 38, 13, 7, 'b');
  b.underShade('b', 's').topLight('b', 'u');
  // pale heart-shaped face around the eyes
  b.both(() => b.ellipse(26.2, 34, 7, 7, 'w', { over: 'bsu' }));
  b.poly([[28, 40], [32, 45], [36, 40]], 'w', { over: 'bsu' });
  b.underShade('w', 'l');
  // brow feathers sweep up from the beak to the tufts
  b.poly([[32, 34], [27, 26.4], [32, 28.6], [37, 26.4]], 'b', { over: 'wl' });
  b.both(() => b.set(24, 26, 's').set(28, 25, 's').set(31, 25, 's'));
  // the spectacles' bridge (the rims are the eye rings)
  b.rect(30, 32, 4, 1, 'a');
  return makePart(b.rows());
}

function buildBody(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 53, 12, 8.6, 'b');
  b.underShade('b', 's');
  b.ellipse(32, 54, 7.6, 7.4, 'w', { over: 'bs' });
  b.underShade('w', 'l');
  // breast feathers: little v marks in offset rows
  for (const [x, y] of [[29, 50], [35, 50], [32, 53], [26, 53], [38, 53], [29, 56], [35, 56]] as const)
    b.set(x - 1, y, 's', { over: 'wl' }).set(x, y + 1, 's', { over: 'wl' }).set(x + 1, y, 's', { over: 'wl' });
  return makePart(b.rows());
}

function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.rect(25, 60, 5, 2, 'Y').set(25, 61, 'y').set(27, 61, 'y').set(29, 61, 'y'));
  return makePart(b.rows());
}

const TUFTS: Record<EarPose, readonly [number, number]> = {
  neutral: [17.6, 17.4],
  perk: [19.4, 14.6],
  droop: [14.4, 24],
  back: [15.6, 20.6],
  flare: [14, 17],
};

function buildTufts(): Record<EarPose, { L: Part; R: Part }> {
  const out = {} as Record<EarPose, { L: Part; R: Part }>;
  for (const k of Object.keys(TUFTS) as EarPose[]) {
    const [tx, ty] = TUFTS[k];
    const b = new GridBuilder();
    b.both(() => {
      b.poly([[19, 31], [tx, ty], [28, 24]], 'b');
      b.poly([[21, 28], [tx + 1.6, ty + 3], [25, 25.4]], 'p', { over: 'b' });
    });
    out[k] = splitLR(b);
  }
  return out;
}

/* A beak: closed it is a small drop, open it drops a jaw. */
const MOUTHS: Record<MouthName, string[]> = {
  neutral: ['.YY.', 'yYYy', '.yy.'],
  happy: ['.YY.', 'yYYy', '.yy.', 'o..o'],
  open: ['.YY.', 'yYYy', 'oRRo', '.yy.'],
  o: ['.YY.', 'yYYy', 'oRRo', '.yy.'],
  flat: ['YYYY', 'yyyy'],
  smirk: ['.YY..', 'yYYy.', '.yy.o'],
  'cat-smile': ['..YY..', '.yYYy.', 'o.yy.o'],
  grin: ['..YY..', '.yYYy.', 'oRRRRo', '.oyyo.'],
  wobbly: ['.YY.', 'yYyy', 'y.y.'],
  tongue: ['.YY.', 'yYYy', 'oTTo', '.oo.'],
  yawn: ['.YY.', 'yYYy', 'oRRo', 'oRTo', 'oTTo', '.yy.'],
};

function wing(up: boolean): Part {
  const b = new GridBuilder();
  b.both(() => {
    if (up) b.poly([[21, 48], [8, 36], [6, 43], [12, 47], [10, 50], [20, 54]], 'b');
    else b.poly([[21, 48], [7, 50], [8, 55], [13, 55], [13, 58], [20, 56]], 'b');
  });
  b.underShade('b', 's');
  return makePart(b.rows());
}

const NOD: ReadonlySet<ExpressionName> = new Set(['proud', 'excited']);
const TILT: ReadonlySet<ExpressionName> = new Set(['curious', 'thinking']);
const NOD_S = 0.3;
const BLINK_EVERY = 5;
const BLINK_S = 0.7;

function touches(): Pick<RigDef, 'frame' | 'motion'> {
  const flap = [wing(true), wing(false)] as const;
  const slowBlink = (t: number): number => {
    const u = (t % BLINK_EVERY) / BLINK_S;
    return u >= 1 ? 1 : Math.round(Math.abs(u * 2 - 1) * 4) / 4;
  };
  const nodding = (c: FrameCtx): boolean => !!c.name && NOD.has(c.name) && c.st.offsetY === 0;
  return {
    frame(c): RigFrame {
      const { st, t } = c;
      if (st.pose === 'sleep') return { eyeKinds: ['closed', 'sleepy'] };
      if (st.held) return { back: [{ part: flap[Math.floor(t * 9) % 2]! }], arms: false };
      if (st.petted) return { head: { dx: Math.round(Math.sin(t * 3) * 2), dy: 1 }, ears: { L: 'droop', R: 'droop' }, eyeKinds: ['happy', 'happy'] };
      if (st.offsetY <= -3) return { back: [{ part: flap[Math.floor(t * 10) % 2]! }], arms: false };
      if (nodding(c)) return { head: { dy: Math.floor(t / NOD_S) % 2 ? 3 : 0 } };
      if (c.name && TILT.has(c.name)) return { head: { dx: 2 }, ears: { L: 'perk', R: 'droop' }, eyeDy: [-1, 1], eyeOpen: slowBlink(t) };
      // the whole head swivels after the cursor, further than any other critter turns
      return { head: { dx: Math.round(st.eyes.lookX * 3) }, eyeOpen: slowBlink(t) };
    },
    motion(c): number {
      const { st, t } = c;
      if (st.pose === 'sleep') return Infinity;
      if (st.held || st.petted || st.offsetY <= -3) return 0.1;
      if (nodding(c)) return NOD_S - (t % NOD_S);
      const u = t % BLINK_EVERY;
      return u < BLINK_S ? 1 / 12 : BLINK_EVERY - u;
    },
  };
}

export function createOwlRig(): RigDef {
  return {
    id: 'owl',
    head: buildHead(),
    body: buildBody(),
    feet: buildFeet(),
    ears: buildTufts(),
    mouths: mouthsAt(MOUTHS, 37),
    eye: {
      style: 'sclera',
      ...EYE,
      baseLid: 0,
      browDy: 3,
      browKey: 'd',
      irisR: 2.8,
      irisKey: 'e',
      scleraKey: 'k',
      ringKey: 'a',
      lidKey: 'w',
      lidEdgeKey: 's',
      lineKey: 'd',
      travel: [1.4, 1.2],
    },
    arms: { hand: 'b', r: 2.6, hr: 2.2, claw: null, poses: armPoses([22, 49], [19.6, 56], [11, 32], 53.6, [28.6, 45.6]) },
    poses: defaultPoses(),
    props: { cup: buildCup(29, 49), laptop: buildLaptop(), note: buildNote(49), roll: buildRoll(51) },
    sheet: { x: 26, y: 55, w: 12 },
    face: { blushY: 39, blushDx: 4, sweat: [44, 24], vein: [38, 23], tearY: 38, steam: [16, 20] },
    headCy: 34,
    shadowW: 13,
    ...touches(),
  };
}

export const createOwl = (palette: Palette) => createRigCharacter(createOwlRig(), palette);
