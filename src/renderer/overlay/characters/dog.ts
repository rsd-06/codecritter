// Dog: an original chibi puppy. Round head with a cream muzzle and a shiny black button nose,
// glossy round eyes, long floppy ears (accent key), red collar with a gold tag, cream paws and a
// tail that wags when it is happy or an agent finishes. Head tilt while curious / thinking /
// waiting for you; ears fly up mid-hop ("fetch" hop). Coats are palette presets.
// Footprint: ~42 px tall (head top y~21 to feet y=62); the floppy ears add width, not height.
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, ExpressionName, MouthName } from '../engine/types';
import {
  createRigCharacter,
  defaultPoses,
  mirrorArm,
  splitLR,
  type ArmSpec,
  type FrameCtx,
  type Pt,
  type RigDef,
  type RigFrame,
} from './kit';
import { buildCup, buildLaptop, buildNote, buildRoll } from './props';

const EYE = { lx: 26.4, rx: 37.6, cy: 33.6, hw: 2.4, hh: 2.8 };
const HEAD_CY = 34;
const MOUTH_Y = 40;

/* ---------- head ---- */
function buildHead(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 33.6, 12.2, 10.2, 'b').ellipse(32, 38, 11.4, 6.6, 'b');
  // fluffy cheeks
  b.both(() => b.ellipse(21.4, 39.2, 2.4, 2.6, 'b'));
  b.underShade('b', 's');
  b.topLight('b', 'u');
  // cream muzzle + forehead blaze
  b.ellipse(32, 40, 6, 3.8, 'w');
  b.ellipse(32, 41.6, 4.4, 2.6, 'w');
  b.poly([[30.6, 37], [31.4, 27.4], [32.6, 27.4], [33.4, 37]], 'w', { over: 'bu' });
  b.underShade('w', 'l');
  // shiny black button nose
  b.ellipse(32, 38.4, 2.4, 1.6, 'N');
  b.set(31, 37, 'W');
  return makePart(b.rows());
}

/* ---------- body / feet ---- */
function buildBody(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 55, 8.4, 7, 'b').ellipse(32, 49, 6.4, 4, 'b');
  b.ellipse(32, 54.6, 4.6, 5.6, 'w', { over: 'b' });
  b.underShade('b', 's').underShade('w', 'l');
  // red collar with a gold tag
  b.rect(25, 46, 14, 2, 'R', { over: 'bswl' });
  b.rect(25, 47, 14, 1, 'r', { over: 'R' });
  b.rect(31, 48, 2, 2, 'Y').set(31, 49, 'y').set(32, 49, 'y');
  return makePart(b.rows());
}

function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.ellipse(27, 60.8, 3.4, 1.8, 'w'));
  b.both(() => b.set(26, 61, 'l').set(28, 61, 'l'));
  return makePart(b.rows());
}

/* ---------- floppy ears ---- */
interface EarGeom {
  bx: number;
  by: number;
  rx: number;
  ry: number;
  /** base->tip axis, degrees clockwise from straight up (-180 = hanging straight down) */
  deg: number;
}
const EAR_GEOM: Record<EarPose, EarGeom> = {
  neutral: { bx: 21.8, by: 26.4, rx: 3.6, ry: 7.6, deg: -162 },
  perk: { bx: 22, by: 25.6, rx: 3.6, ry: 7.2, deg: -122 },
  droop: { bx: 21.2, by: 28, rx: 3.4, ry: 8, deg: -170 },
  back: { bx: 23, by: 26, rx: 3, ry: 6, deg: -146 },
  flare: { bx: 22, by: 25.4, rx: 3.6, ry: 7.4, deg: -64 },
};

function buildEars(): Record<EarPose, { L: Part; R: Part }> {
  const out = {} as Record<EarPose, { L: Part; R: Part }>;
  (Object.keys(EAR_GEOM) as EarPose[]).forEach((pose) => {
    const g = EAR_GEOM[pose];
    const a = (g.deg * Math.PI) / 180;
    const axis = [Math.sin(a), -Math.cos(a)] as const;
    const cx = g.bx + axis[0] * g.ry * 0.82;
    const cy = g.by + axis[1] * g.ry * 0.82;
    const b = new GridBuilder();
    b.both(() => {
      b.rotEllipse(cx, cy, g.rx, g.ry, g.deg, 'a');
      // a darker fold along the inner edge
      b.rotEllipse(cx + axis[1] * 1.2, cy - axis[0] * 1.2, g.rx * 0.45, g.ry * 0.78, g.deg, 'z', { over: 'a' });
    });
    out[pose] = splitLR(b);
  });
  return out;
}

/* ---------- mouths: a "w" muzzle, tongue out when happy ---- */
const MOUTH_ROWS: Record<MouthName, string[]> = {
  neutral: ['..o..', 'oo.oo'],
  happy: ['...o...', 'o.o.o.o', '.o...o.'],
  open: ['..ooo..', '.oRRRo.', 'oRRTRRo', '.oRTRo.', '..ooo..'],
  o: ['.ooo.', 'oRRRo', 'oRTRo', '.ooo.'],
  flat: ['..o..', 'ooooo'],
  smirk: ['..o...', 'oo.ooo', '.....o'],
  'cat-smile': ['...o...', '.oo.oo.', 'o.....o'],
  grin: ['...o...', 'ooooooo', 'oWWWWWo', '.ooooo.'],
  wobbly: ['..o..', '.o.o.', 'o...o'],
  tongue: ['...o...', '.oo.oo.', 'o.oTo.o', '..oTo..', '..oTo..', '...o...'],
  yawn: ['...o...', '.ooooo.', 'oRRRRRo', 'oRTTTRo', '.ooooo.'],
};

function buildMouths(oy: number): Record<MouthName, Part> {
  const out = {} as Record<MouthName, Part>;
  for (const k of Object.keys(MOUTH_ROWS) as MouthName[]) {
    const rows = MOUTH_ROWS[k];
    out[k] = { rows, ox: Math.round(32 - rows[0]!.length / 2), oy };
  }
  return out;
}

/* ---------- front legs ---- */
const S_L: Pt = [26.6, 50];
const arm = (h: Pt, s: Pt = S_L): [Pt, Pt] => [s, h];
const pair = (l: [Pt, Pt]): { L: [Pt, Pt]; R: [Pt, Pt] } => ({ L: l, R: mirrorArm(l) });

const ARMS: ArmSpec = {
  hand: 'b',
  r: 1.7,
  hr: 2.1,
  claw: null,
  poses: {
    down: pair(arm([26.6, 58.6])),
    'knead-L': { L: arm([27.4, 59.4]), R: mirrorArm(arm([25.4, 53.4])) },
    'knead-R': { L: arm([25.4, 53.4]), R: mirrorArm(arm([27.4, 59.4])) },
    up: pair(arm([13, 30], [25.4, 49])),
    'hold-cup': pair(arm([27.6, 53.6])),
    'hold-paper': pair(arm([25.6, 53.6])),
    chin: { L: arm([26.6, 58.6]), R: [[37.4, 50], [36, 45.6]] },
    wave0: { L: arm([26.6, 58.6]), R: [[37.4, 50], [45, 40.6]] },
    wave1: { L: arm([26.6, 58.6]), R: [[37.4, 50], [46.4, 43]] },
  },
};

/* ---------- tail ---- */
type TailName = 'rest' | 'wagA' | 'wagB' | 'down' | 'up';
const TAILS: Record<TailName, Pt[]> = {
  rest: [[38.6, 57], [43, 54.6], [45.6, 50.6], [46.4, 47.4]],
  wagA: [[38.6, 57], [43.6, 55.4], [47.6, 52.6], [50.4, 50]],
  wagB: [[38.6, 57], [42, 53.6], [43, 49.4], [42.4, 46]],
  down: [[38.6, 58], [43, 59.4], [46.6, 61], [49, 61.6]],
  up: [[38.6, 56.4], [42, 52], [43.4, 47], [43, 42.6]],
};

function tailPart(pts: Pt[]): Part {
  const b = new GridBuilder();
  for (let k = 0; k < pts.length - 1; k++) {
    const r = 1.9 - k * 0.2;
    b.capsule(pts[k]![0], pts[k]![1], pts[k + 1]![0], pts[k + 1]![1], r, 'b');
  }
  // cream tip
  const e = pts[pts.length - 1]!;
  b.ellipse(e[0], e[1], 1.4, 1.4, 'w', { over: 'b' });
  return makePart(b.rows());
}

/* ---------- touches ---- */
const WAG: ReadonlySet<ExpressionName> = new Set(['happy', 'excited', 'proud', 'love']);
const TILT: ReadonlySet<ExpressionName> = new Set(['curious', 'thinking', 'worried']);
const SAD: ReadonlySet<ExpressionName> = new Set(['worried', 'stressed', 'annoyed', 'sleepy', 'bored', 'dizzy']);
const WAG_HZ = 6;
const PET_WAG_HZ = 10;

function createTouches(): { frame: (c: FrameCtx) => RigFrame | null; motion: (c: FrameCtx) => number } {
  const tails = Object.fromEntries((Object.keys(TAILS) as TailName[]).map((k) => [k, tailPart(TAILS[k])])) as Record<TailName, Part>;
  const t = (n: TailName): RigFrame => ({ back: [{ part: tails[n] }] });
  const F = {
    rest: t('rest'),
    wagA: t('wagA'),
    wagB: t('wagB'),
    down: t('down'),
    up: t('up'),
    tiltDown: { back: [{ part: tails.down }], ears: { L: 'perk', R: 'droop' }, head: { dx: 2, dy: 1 }, eyeDy: [-1, 1] } as RigFrame,
    tilt: { back: [{ part: tails.rest }], ears: { L: 'perk', R: 'droop' }, head: { dx: 2, dy: 1 }, eyeDy: [-1, 1] } as RigFrame,
    // mid-hop "fetch": ears fly up, tail up
    airA: { back: [{ part: tails.wagA }], ears: { L: 'flare', R: 'flare' } } as RigFrame,
    airB: { back: [{ part: tails.wagB }], ears: { L: 'flare', R: 'flare' } } as RigFrame,
    // petted: leans its head into your hand, ears flopped, tongue out, tail going like mad
    petA: { back: [{ part: tails.wagA }], ears: { L: 'droop', R: 'droop' }, head: { dx: 1, dy: 1 }, mouth: 'tongue' } as RigFrame,
    petB: { back: [{ part: tails.wagB }], ears: { L: 'droop', R: 'droop' }, head: { dx: 1, dy: 1 }, mouth: 'tongue' } as RigFrame,
  };
  const wagging = (c: FrameCtx): boolean => !!c.name && WAG.has(c.name) && c.st.pose !== 'sleep';
  const frame = (c: FrameCtx): RigFrame | null => {
    const { st, name } = c;
    const phase = Math.floor(c.t * WAG_HZ) % 2;
    if (st.petted) return Math.floor(c.t * PET_WAG_HZ) % 2 ? F.petA : F.petB;
    if (st.offsetY <= -3) return phase ? F.airA : F.airB;
    if (st.pose === 'sleep') return F.down;
    if (wagging(c)) return phase ? F.wagA : F.wagB;
    if (name && TILT.has(name) && st.peek === 0) return name === 'worried' ? F.tiltDown : F.tilt;
    if (name && SAD.has(name)) return F.down;
    if (st.pose === 'stretch' || st.pose === 'alert') return F.up;
    return F.rest;
  };
  const motion = (c: FrameCtx): number => {
    if (c.st.petted) return 1 / PET_WAG_HZ - (c.t % (1 / PET_WAG_HZ));
    if (c.st.offsetY <= -3 || wagging(c)) return 1 / WAG_HZ - (c.t % (1 / WAG_HZ));
    return Infinity;
  };
  return { frame, motion };
}

export function createDogRig(): RigDef {
  const touches = createTouches();
  return {
    id: 'dog',
    head: buildHead(),
    body: buildBody(),
    feet: buildFeet(),
    ears: buildEars(),
    mouths: buildMouths(MOUTH_Y),
    eye: {
      style: 'solid',
      ...EYE,
      baseLid: 0,
      browDy: 2,
      browKey: 'd',
      browW: 3,
      travel: [0.9, 0.8],
      glintSize: 1,
      glint2: true,
    },
    arms: ARMS,
    poses: defaultPoses(),
    props: { cup: buildCup(29, 49), laptop: buildLaptop(), note: buildNote(49), roll: buildRoll(51) },
    sheet: { x: 26, y: 55, w: 12 },
    face: { blushY: 38, blushDx: 3, sweat: [42, 26], vein: [37, 25], tearY: 36, steam: [15, 20] },
    headCy: HEAD_CY,
    shadowW: 12,
    frame: touches.frame,
    motion: touches.motion,
  };
}

export const createDog = (palette: Palette) => createRigCharacter(createDogRig(), palette);
