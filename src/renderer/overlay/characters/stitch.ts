// Stitch: chibi blue alien. Parts are authored procedurally into 64x64 key-grids (see engine/rig.ts).
// Footprint: ~46 px tall (ear tip y~15 to feet y=62) inside the 64x64 box. Head is a wide, flat
// koala skull with puffy cheeks, much wider than the body; huge glossy black eyes, a big dark oval
// nose and a very wide mouth.
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, MouthName } from '../engine/types';
import { createRigCharacter, defaultPoses, mirrorArm, splitLR, type ArmSpec, type FrameCtx, type Pt, type RigDef, type RigFrame } from './kit';
import { buildCup, buildLaptop, buildNote, buildRoll } from './props';

/* ---------- face geometry (shared by head, eyes and anchors) ---- */
const EYE = { lx: 25.4, rx: 38.6, cy: 34.4, hw: 4.1, hh: 5.1 };
const HEAD_CY = 35;
const MOUTH_Y = 43;

/* ---------- head ---- */
function buildHead(): Part {
  const b = new GridBuilder();
  // wide, flat koala skull + broad jaw; the cheeks puff out past the skull at the bottom
  b.ellipse(32, 33.4, 15.4, 9.2, 'b').ellipse(32, 40.2, 14.4, 7, 'b');
  b.both(() => b.ellipse(18.2, 39.4, 2.8, 3.4, 'b'));
  b.both(() => b.ellipse(19.8, 42.8, 2.4, 2.2, 'b'));
  // rim light on top, shade on the jaw (before the features, so they do not get rims)
  b.underShade('b', 's');
  b.topLight('b', 'u');
  // darker crown patch with the three stripes running back from the brow
  b.poly(
    [
      [29.4, 29.4],
      [30, 24.4],
      [34, 24.4],
      [34.6, 29.4],
    ],
    's',
    { over: 'b' },
  );
  b.rect(31, 24, 2, 4, 'd', { over: 's' });
  b.both(() => b.set(28, 26, 's', { over: 'b' }).set(27, 27, 's', { over: 'b' }));
  // big wide dark-navy oval nose with a glint, below and between the eyes
  b.ellipse(32, 40.2, 4.9, 2.7, 'n');
  b.rect(29, 38, 3, 1, 'u', { over: 'n' });
  b.set(28, 39, 'u', { over: 'n' });
  // cheek light
  b.both(() => b.set(19, 37, 'u', { over: 'b' }).set(18, 38, 'u', { over: 'b' }).set(20, 36, 'u', { over: 'b' }));
  return makePart(b.rows());
}

/* ---------- body / feet ---- */
function buildBody(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 54.6, 8.6, 7, 'b').ellipse(32, 49.4, 6.6, 3.6, 'b');
  // light-blue chest/belly patch
  b.ellipse(32, 55.4, 5.4, 5.4, 'w', { over: 'b' });
  b.underShade('w', 'l').underShade('b', 's');
  // darker back markings on the shoulders and sides
  b.both(() => b.rect(23.6, 51, 1, 6, 'd', { over: 'b' }).rect(24.6, 49, 1, 2, 'd', { over: 'b' }));
  return makePart(b.rows());
}

function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.ellipse(26.6, 60.6, 3.8, 1.9, 'b'));
  b.underShade('b', 's');
  // dark toe claws
  b.both(() => b.set(23, 61, 'n').set(25, 61, 'n').set(27, 61, 'n'));
  return makePart(b.rows());
}

/* ---------- ears ---- */
interface EarGeom {
  /** base (where the ear joins the head) */
  bx: number;
  by: number;
  rx: number;
  ry: number;
  /** clockwise rotation of the base->tip axis from vertical (negative = outward on the left) */
  deg: number;
}
const EAR_GEOM: Record<EarPose, EarGeom> = {
  neutral: { bx: 21.4, by: 30, rx: 7.4, ry: 10.2, deg: -60 },
  perk: { bx: 22, by: 28.8, rx: 7.6, ry: 10.4, deg: -42 },
  droop: { bx: 20.4, by: 32.4, rx: 6, ry: 9.8, deg: -112 },
  back: { bx: 21.8, by: 30, rx: 5.4, ry: 8, deg: -70 },
  flare: { bx: 20.8, by: 30.6, rx: 7.2, ry: 11, deg: -78 },
};

function buildEars(): Record<EarPose, { L: Part; R: Part }> {
  const out = {} as Record<EarPose, { L: Part; R: Part }>;
  (Object.keys(EAR_GEOM) as EarPose[]).forEach((pose) => {
    const g = EAR_GEOM[pose];
    const a = (g.deg * Math.PI) / 180;
    const axis = [Math.sin(a), -Math.cos(a)] as const; // base -> tip
    const nrm = [-Math.cos(a), -Math.sin(a)] as const; // outward (left) normal
    const cx = g.bx + axis[0] * g.ry * 0.74;
    const cy = g.by + axis[1] * g.ry * 0.74;
    const at = (s: number, n: number): Pt => [cx + axis[0] * g.ry * s + nrm[0] * g.rx * n, cy + axis[1] * g.ry * s + nrm[1] * g.rx * n];
    const b = new GridBuilder();
    b.both(() => {
      b.rotEllipse(cx, cy, g.rx, g.ry, g.deg, 'b');
      // dark-navy interior, pink-purple inner area towards the base
      const [nx, ny] = at(-0.04, -0.06);
      b.rotEllipse(nx, ny, g.rx * 0.64, g.ry * 0.8, g.deg, 'n', { over: 'b' });
      const [px, py] = at(-0.18, -0.08);
      b.rotEllipse(px, py, g.rx * 0.4, g.ry * 0.56, g.deg, 'p', { over: 'n' });
    });
    // his signature notches: two bites out of the left ear's outer rim
    const [qx, qy] = at(0.5, 0.98);
    b.ellipse(qx, qy, 1.5, 1.5, '.');
    const [rx2, ry2] = at(0.1, 1.02);
    b.ellipse(rx2, ry2, 1.1, 1.1, '.');
    out[pose] = splitLR(b);
  });
  return out;
}

/* ---------- mouths (very wide) ---- */
const MOUTH_ROWS: Record<MouthName, string[]> = {
  neutral: ['o..............o', '.oooooooooooooo.'],
  happy: ['oooooooooooooooo', 'oWWWWWWWWWWWWWWo', '.oRRRRRTTRRRRRo.', '..oooooooooooo..'],
  open: ['..oooooooooooo..', '.oRRRRRRRRRRRRo.', 'oRRRRTTTTTTRRRRo', '.oRRTTTTTTTTRRo.', '..oooooooooooo..'],
  o: ['.ooo.', 'oRRRo', 'oRTRo', '.ooo.'],
  flat: ['oooooooooooo'],
  smirk: ['............oo', '.oooooooooooo.', 'oo............'],
  'cat-smile': ['o.....oo.....o', '.ooooo..ooooo.'],
  grin: [
    'oooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWo',
    '.oRRRRRTTTTTTRRRRRo.',
    '..ooWWWWWWWWWWWWoo..',
    '....oooooooooooo....',
  ],
  wobbly: ['.o..o..o..o..o.', 'o.oo.oo.oo.oo.o'],
  tongue: ['oooooooooooooo', '.oooooooooooo.', '.....oTTo.....', '.....oTTo.....', '......oo......'],
  yawn: ['...oooooooo...', '.ooRRRRRRRRoo.', 'oRRRRTTTTRRRRo', 'oRRRTTTTTTRRRo', '.oooooooooooo.'],
};

function buildMouths(oy: number): Record<MouthName, Part> {
  const out = {} as Record<MouthName, Part>;
  for (const k of Object.keys(MOUTH_ROWS) as MouthName[]) {
    const rows = MOUTH_ROWS[k];
    out[k] = { rows, ox: Math.round(32 - rows[0]!.length / 2), oy };
  }
  return out;
}

/* ---------- arms (short and stubby, dark claws) ---- */
const S_L: Pt = [25, 50];
const arm = (h: Pt, s: Pt = S_L): [Pt, Pt] => [s, h];
const pair = (l: [Pt, Pt]): { L: [Pt, Pt]; R: [Pt, Pt] } => ({ L: l, R: mirrorArm(l) });

const ARMS: ArmSpec = {
  hand: 'b',
  r: 1.8,
  hr: 2.3,
  claw: 'n',
  clawAt: -0.5,
  clawSpread: 1.2,
  poses: {
    down: pair(arm([22.5, 56])),
    'knead-L': { L: arm([26.5, 59]), R: mirrorArm(arm([24, 53])) },
    'knead-R': { L: arm([24, 53]), R: mirrorArm(arm([26.5, 59])) },
    up: pair(arm([10.5, 30], [24.5, 49])),
    'hold-cup': pair(arm([27.5, 53.5])),
    'hold-paper': pair(arm([25.5, 53.5])),
    chin: { L: arm([22.5, 56]), R: [[39, 50], [36.5, 46.5]] },
    wave0: { L: arm([22.5, 56]), R: [[39, 50], [46, 40]] },
    wave1: { L: arm([22.5, 56]), R: [[39, 50], [47.5, 42]] },
  },
};

/** Petted: ears flatten back, a huge toothy grin and a happy little side-to-side wiggle. */
const PET_WIGGLE_HZ = 4;
const PET_L: RigFrame = { ears: { L: 'back', R: 'back' }, mouth: 'grin', head: { dx: -1 } };
const PET_R: RigFrame = { ears: { L: 'back', R: 'back' }, mouth: 'grin', head: { dx: 1 } };
const petFrame = (c: FrameCtx): RigFrame | null => (c.st.petted ? (Math.floor(c.t * PET_WIGGLE_HZ) % 2 ? PET_L : PET_R) : null);
const petMotion = (c: FrameCtx): number => (c.st.petted ? 1 / PET_WIGGLE_HZ - (c.t % (1 / PET_WIGGLE_HZ)) : Infinity);

export function createStitchRig(): RigDef {
  return {
    id: 'stitch',
    head: buildHead(),
    body: buildBody(),
    feet: buildFeet(),
    ears: buildEars(),
    mouths: buildMouths(MOUTH_Y),
    eye: {
      style: 'solid',
      ...EYE,
      tilt: 16,
      baseLid: 0,
      browDy: 2,
      browKey: 'u',
      browW: 5,
      travel: [1.2, 1],
      glintSize: 2,
      glint2: true,
    },
    arms: ARMS,
    poses: defaultPoses(),
    props: { cup: buildCup(), laptop: buildLaptop(), note: buildNote(), roll: buildRoll() },
    sheet: { x: 26, y: 55, w: 12 },
    face: { blushY: 40, blushDx: 5, sweat: [45, 28], vein: [38, 25], tearY: 39, steam: [17, 16] },
    headCy: HEAD_CY,
    shadowW: 13,
    frame: petFrame,
    motion: petMotion,
  };
}

export const createStitch = (palette: Palette) => createRigCharacter(createStitchRig(), palette);
