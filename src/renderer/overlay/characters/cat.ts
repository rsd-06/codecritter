// Cat: a deadpan chibi black cat. Round wide head with thin warm-brown line art, big white
// half-lidded "unimpressed" eyes (heavy flat lids, small dark pupils peeking under them), a tiny
// mouth, pointed ears (pink inner showing on the tilted one), a compact body and a tail.
// The lids double as brows (EyeSpec.lidBrows), so every expression still reads on a black face.
// Coats (black, tabby, orange, calico) are palette presets: stripes use the accent key, the
// muzzle/chest/socks use the belly key.
// Footprint: ~44 px tall (ear tip y~17 to feet y=62).
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, ExpressionName, MouthName } from '../engine/types';
import {
  createRigCharacter,
  defaultPoses,
  mirrorArm,
  type ArmSpec,
  type FrameCtx,
  type Layer,
  type Pt,
  type RigDef,
  type RigFrame,
} from './kit';
import { buildCup, buildLaptop, buildNote, buildRoll } from './props';

const EYE = { lx: 25.4, rx: 38.6, cy: 34, hw: 5.2, hh: 4 };
const HEAD_CY = 34;
const MOUTH_Y = 40;

/* ---------- head ---- */
function buildHead(): Part {
  const b = new GridBuilder();
  // round, slightly wide skull with soft cheeks; chin a little narrower
  b.ellipse(32, 33.4, 13.6, 10.6, 'b').ellipse(32, 38.6, 12.4, 6.4, 'b');
  b.both(() => b.ellipse(20.2, 39, 2.4, 2.8, 'b'));
  // tabby "M" on the forehead + cheek stripes (accent; nearly invisible on the black coat)
  b.rect(31, 24, 2, 3, 'a', { over: 'b' });
  b.both(() => b.set(28, 25, 'a', { over: 'b' }).set(28, 26, 'a', { over: 'b' }).set(27, 27, 'a', { over: 'b' }));
  b.both(() => b.rect(19, 37, 2, 1, 'a', { over: 'b' }).rect(19, 39, 2, 1, 'a', { over: 'b' }));
  // muzzle (belly key: white on tabby/calico, a soft lighter black on the black coat)
  b.ellipse(32, 40.6, 4.6, 2.6, 'w', { over: 'b' });
  // tiny nose
  b.rect(31, 38, 2, 1, 'i');
  b.underShade('b', 's');
  return makePart(b.rows());
}

/* ---------- body / feet ---- */
function buildBody(): Part {
  const b = new GridBuilder();
  // compact pear body: narrow at the neck, round at the haunches
  b.ellipse(32, 55.2, 8.6, 6.8, 'b').ellipse(32, 49, 5.8, 4, 'b');
  // haunches
  b.both(() => b.ellipse(25.4, 57.6, 3.6, 4, 'b'));
  // chest bib
  b.ellipse(32, 51.6, 3.4, 4.4, 'w', { over: 'b' });
  // back stripes
  b.both(() => b.rect(24, 52, 2, 1, 'a', { over: 'b' }).rect(23, 55, 2, 1, 'a', { over: 'b' }));
  b.underShade('b', 's').underShade('w', 'l');
  return makePart(b.rows());
}

function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.ellipse(27.6, 61, 2.6, 1.6, 'w'));
  b.both(() => b.set(27, 61, 'l').set(28, 61, 'l'));
  return makePart(b.rows());
}

/** Loaf: paws tucked away, body a wide low bread loaf. */
function buildLoaf(): Part {
  const b = new GridBuilder();
  b.ellipse(32, 56.4, 11.4, 6, 'b').ellipse(32, 51, 7, 3.4, 'b');
  b.rect(21, 56, 22, 6, 'b');
  b.ellipse(32, 52.4, 3.2, 3, 'w', { over: 'b' });
  // the tips of the tucked front paws peeking out
  b.both(() => b.ellipse(28.2, 60.8, 2, 1.1, 'w'));
  b.both(() => b.rect(23, 54, 2, 1, 'a', { over: 'b' }).rect(22, 57, 2, 1, 'a', { over: 'b' }));
  b.underShade('b', 's');
  return makePart(b.rows());
}

/* ---------- ears (asymmetric: left points up, right tilts out and shows its pink inner) ---- */
type Tri = [Pt, Pt, Pt]; // base-outer, tip, base-inner
interface EarSpec {
  L: Tri;
  R: Tri;
}
const EARS: Record<EarPose, EarSpec> = {
  neutral: {
    L: [[19.6, 30], [21.4, 17.6], [29.6, 24.4]],
    R: [[34.6, 24.2], [46, 18.6], [44.8, 30.6]],
  },
  perk: {
    L: [[20.2, 29], [22.6, 15.6], [30, 24]],
    R: [[34, 24], [44.2, 15.8], [44.4, 29.4]],
  },
  droop: {
    L: [[19.4, 31], [14.6, 24.6], [27.4, 24.4]],
    R: [[36.6, 24.4], [50.6, 26.4], [45, 32]],
  },
  back: {
    L: [[19.6, 30.6], [16.6, 21.6], [27.6, 24.6]],
    R: [[36.4, 24.6], [48.6, 22.6], [44.6, 31]],
  },
  flare: {
    L: [[19.6, 30.6], [13.6, 20.6], [28, 24.4]],
    R: [[36, 24.4], [50.4, 20.6], [44.6, 31]],
  },
};

function earPart(tri: Tri, pinkInner: boolean): Part {
  const b = new GridBuilder();
  const [o, tip, i] = tri;
  b.poly([o, tip, i], 'b');
  // inner ear: a smaller triangle pulled towards the centre
  const c: Pt = [(o[0] + tip[0] + i[0]) / 3, (o[1] + tip[1] + i[1]) / 3];
  const pull = (p: Pt, k: number): Pt => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k];
  if (pinkInner) {
    b.poly([pull(o, 0.62), pull(tip, 0.72), pull(i, 0.62)], 'p', { over: 'b' });
    b.poly([pull(o, 0.35), pull(tip, 0.42), pull(i, 0.35)], 'i', { over: 'p' });
  } else b.poly([pull(o, 0.5), pull(tip, 0.62), pull(i, 0.5)], 's', { over: 'b' });
  return makePart(b.rows());
}

function buildEars(): Record<EarPose, { L: Part; R: Part }> {
  const out = {} as Record<EarPose, { L: Part; R: Part }>;
  for (const k of Object.keys(EARS) as EarPose[]) out[k] = { L: earPart(EARS[k].L, false), R: earPart(EARS[k].R, true) };
  return out;
}

/* ---------- mouths (tiny) ---- */
const MOUTH_ROWS: Record<MouthName, string[]> = {
  neutral: ['ooo'],
  happy: ['o...o', '.ooo.'],
  open: ['.ooo.', 'oRRRo', 'oRTRo', '.ooo.'],
  o: ['.o.', 'oRo', '.o.'],
  flat: ['oooo'],
  smirk: ['...o', 'ooo.'],
  'cat-smile': ['o.o.o', '.o.o.'],
  grin: ['ooooo', 'oWRWo', '.ooo.'],
  wobbly: ['.o.o.', 'o.o.o'],
  tongue: ['ooo', 'oTo', '.o.'],
  yawn: ['.ooo.', 'oRRRo', 'oRTRo', 'oRTRo', '.ooo.'],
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
const S_L: Pt = [27.6, 50];
const arm = (h: Pt, s: Pt = S_L): [Pt, Pt] => [s, h];
const pair = (l: [Pt, Pt]): { L: [Pt, Pt]; R: [Pt, Pt] } => ({ L: l, R: mirrorArm(l) });

const ARMS: ArmSpec = {
  hand: 'b',
  outline: 'd',
  r: 1.5,
  hr: 1.9,
  claw: null,
  poses: {
    down: pair(arm([28.2, 59.6])),
    // kneading: one paw pushes down, the other lifts
    'knead-L': { L: arm([27.6, 60]), R: mirrorArm(arm([26.4, 54])) },
    'knead-R': { L: arm([26.4, 54]), R: mirrorArm(arm([27.6, 60])) },
    up: pair(arm([13.6, 29], [26.4, 49])),
    'hold-cup': pair(arm([27.6, 53.6])),
    'hold-paper': pair(arm([26.4, 53.6])),
    chin: { L: arm([28.2, 59.6]), R: [[36.4, 50], [35.4, 45.6]] },
    wave0: { L: arm([28.2, 59.6]), R: [[36.4, 50], [44.6, 41]] },
    wave1: { L: arm([28.2, 59.6]), R: [[36.4, 50], [46, 43.6]] },
  },
};

/* ---------- tail ---- */
type TailName = 'rest' | 'up' | 'flickA' | 'flickB' | 'wrap' | 'loaf' | 'swayA' | 'swayB';
const TAILS: Record<TailName, Pt[]> = {
  rest: [[38, 59.6], [44, 59], [47.6, 55], [48, 50], [46.4, 47]],
  swayA: [[38, 59.6], [44, 59], [47.6, 55], [48.6, 50.4], [48, 47]],
  swayB: [[38, 59.6], [44, 59], [47.4, 55.2], [47, 50.6], [44.8, 47.6]],
  up: [[38, 58], [42.6, 55], [44.4, 49], [44.6, 42], [43, 38.4]],
  flickA: [[38, 59.6], [44, 58.6], [47.6, 54.4], [49.4, 49.6], [51.6, 47.2]],
  flickB: [[38, 59.6], [44, 58.6], [47, 54.2], [46.2, 49.2], [43.4, 47]],
  wrap: [[37, 60], [42, 61], [40, 62], [33, 62.2], [26.4, 61.8]],
  loaf: [[40, 60], [43.6, 61.2], [41, 62.2], [34, 62.4], [29, 62.2]],
};

function tailPart(pts: Pt[]): Part {
  const b = new GridBuilder();
  for (let k = 0; k < pts.length - 1; k++) {
    const r = 1.75 - k * 0.12;
    b.capsule(pts[k]![0], pts[k]![1], pts[k + 1]![0], pts[k + 1]![1], r, 'b');
  }
  // two stripes near the tip
  const n = pts.length;
  for (const f of [0.62, 0.84]) {
    const i = Math.min(n - 2, Math.floor(f * (n - 1)));
    const u = f * (n - 1) - i;
    const x = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * u;
    const y = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * u;
    b.ellipse(x, y, 1.4, 1.4, 'a', { over: 'b' });
  }
  return makePart(b.rows());
}

/* ---------- touches ---- */
const UP: ReadonlySet<ExpressionName> = new Set(['happy', 'excited', 'proud', 'love', 'curious', 'surprised']);
const FLICK: ReadonlySet<ExpressionName> = new Set(['annoyed', 'worried', 'stressed', 'dizzy']);
const LOAF: ReadonlySet<ExpressionName> = new Set(['bored', 'relaxed', 'sleepy']);
const SLOW_BLINK_EVERY = 9;
const SLOW_BLINK_LEN = 1.2;

function createTouches(): { frame: (c: FrameCtx) => RigFrame | null; motion: (c: FrameCtx) => number } {
  const tails = Object.fromEntries((Object.keys(TAILS) as TailName[]).map((k) => [k, tailPart(TAILS[k])])) as Record<TailName, Part>;
  const loaf = buildLoaf();
  const back = (n: TailName): Layer[] => [{ part: tails[n] }];
  // pre-allocated results (frame() runs every redraw)
  const F: Record<string, RigFrame> = {
    rest: { back: back('rest') },
    swayA: { back: back('swayA') },
    swayB: { back: back('swayB') },
    up: { back: back('up') },
    flickA: { back: back('flickA') },
    flickB: { back: back('flickB') },
    sleep: { front: [{ part: tails.wrap, at: 'fixed' }] },
    loaf: { body: loaf, arms: false, feet: null, head: { dy: 2 }, front: [{ part: tails.loaf, at: 'fixed' }] },
    stretch: { back: back('up') },
    // petted: pushes its head up into your hand, ears folded back, eyes squeezed nearly shut, tail up
    pet: { back: back('up'), ears: { L: 'back', R: 'back' }, head: { dy: -1 }, eyeOpen: 0.15 },
  };
  const blinkPhase = (t: number): number => {
    const u = (t + SLOW_BLINK_EVERY - SLOW_BLINK_LEN - 2) % SLOW_BLINK_EVERY;
    return u < SLOW_BLINK_LEN ? Math.floor((u / SLOW_BLINK_LEN) * 3) : -1; // 0 closing, 1 shut, 2 opening
  };
  const blinkF: RigFrame[] = [
    { back: back('rest'), eyeOpen: 0.45 },
    { back: back('rest'), eyeOpen: 0 },
    { back: back('rest'), eyeOpen: 0.45 },
  ];
  const calm = (c: FrameCtx): boolean => c.st.pose === 'sit' && c.st.paws === 'down' && !c.st.prop && c.st.peek === 0;

  const frame = (c: FrameCtx): RigFrame | null => {
    const { st, name, t } = c;
    if (st.petted) return F.pet!;
    if (st.pose === 'sleep') return F.sleep!;
    if (st.pose === 'stretch' || st.paws === 'up') return F.stretch!;
    if (name && LOAF.has(name) && calm(c)) return F.loaf!;
    if (name && FLICK.has(name)) return Math.floor(t * 5) % 2 ? F.flickA! : F.flickB!;
    if (name && UP.has(name)) return F.up!;
    if (name === 'neutral' && calm(c)) {
      const p = blinkPhase(t);
      if (p >= 0) return blinkF[p]!;
    }
    // idle sway rides on the breathing ticks (no extra wake-ups)
    return Math.floor(t / 2) % 2 ? F.swayA! : F.swayB!;
  };
  const motion = (c: FrameCtx): number => {
    const { st, name, t } = c;
    if (st.petted || st.pose === 'sleep' || st.pose === 'stretch' || st.paws === 'up') return Infinity;
    if (name && LOAF.has(name) && calm(c)) return Infinity;
    if (name && FLICK.has(name)) return 0.2 - (t % 0.2);
    if (name && UP.has(name)) return Infinity;
    if (name === 'neutral' && calm(c)) {
      const u = (t + SLOW_BLINK_EVERY - SLOW_BLINK_LEN - 2) % SLOW_BLINK_EVERY;
      const step = SLOW_BLINK_LEN / 3;
      return u < SLOW_BLINK_LEN ? step - (u % step) : SLOW_BLINK_EVERY - u;
    }
    return Infinity;
  };
  return { frame, motion };
}

export function createCatRig(): RigDef {
  const touches = createTouches();
  return {
    id: 'cat',
    head: buildHead(),
    body: buildBody(),
    feet: buildFeet(),
    ears: buildEars(),
    mouths: buildMouths(MOUTH_Y),
    eye: {
      style: 'sclera',
      ...EYE,
      irisR: 1.5,
      irisKey: 'e',
      pupil: false,
      glint: false,
      baseLid: 0,
      browDy: 2,
      lidBrows: true,
      kindLid: { open: 0.44, 'side-eye': 0.44, half: 0.56, sleepy: 0.72, squint: 0.3, wide: 0, sparkle: 0.14 },
      travel: [3, 0.6],
    },
    arms: ARMS,
    poses: defaultPoses(),
    props: { cup: buildCup(29, 48), laptop: buildLaptop(), note: buildNote(48), roll: buildRoll(51) },
    sheet: { x: 26, y: 55, w: 12 },
    face: { blushY: 38, blushDx: 3, sweat: [43, 26], vein: [37, 24], tearY: 37, steam: [15, 18] },
    headCy: HEAD_CY,
    shadowW: 12,
    frame: touches.frame,
    motion: touches.motion,
  };
}

export const createCat = (palette: Palette) => createRigCharacter(createCatRig(), palette);
