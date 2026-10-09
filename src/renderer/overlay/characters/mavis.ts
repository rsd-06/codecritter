// Mavis (Hotel Transylvania) as chibi fan art: black choppy bob with spiky bangs, pale skin, big
// blue eyes, little fangs in her grins, black dress with long sleeves, red-and-black striped
// stockings and black shoes. Touches: tiny bat wings flap mid-hop; a little bat flutters above
// her while she sleeps. Her "ears" are the flicks at the ends of her bob.
// Palette mapping: body = skin, belly = stockings, earInner = hair, accent = dress, eye = iris.
// Footprint: ~44 px tall (hair top y~19 to feet y=62).
import type { Palette } from '@shared/types';
import { GridBuilder, makePart, type Part } from '../engine/rig';
import type { EarPose, MouthName } from '../engine/types';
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

const EYE = { lx: 27.2, rx: 36.8, cy: 35.4, hw: 2.8, hh: 3.1 };
const HEAD_CY = 33;
const MOUTH_Y = 42;

/* ---------- head (face) ---- */
function buildHead(): Part {
  const b = new GridBuilder();
  // big chibi head, heart-shaped: round cranium, soft pointed chin
  b.ellipse(32, 32.6, 11.6, 10.4, 'b').ellipse(32, 37.6, 9.8, 6.2, 'b');
  b.poly([[26, 40], [38, 40], [32.6, 45.2], [31.4, 45.2]], 'b');
  b.underShade('b', 's');
  // tiny nose shadow
  b.set(32, 39, 's');
  return makePart(b.rows());
}

/** Light rim: every `from` pixel touching transparency on its left, right or top becomes `to` (reads on dark desktops). */
function rim(b: GridBuilder, from: string, to: string, sides = true): void {
  const hits: Array<[number, number]> = [];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (b.get(x, y) !== from) continue;
      const open = (dx: number, dy: number): boolean => b.get(x + dx, y + dy) === '.';
      if (open(0, -1) || (sides && (open(-1, 0) || open(1, 0)))) hits.push([x, y]);
    }
  for (const [x, y] of hits) b.set(x, y, to);
}

/* ---------- hair: bob cap + spiky bangs + front side locks (drawn over the face) ---- */
function buildHair(): Part {
  const b = new GridBuilder();
  // cap over the cranium
  b.ellipse(32, 29.4, 12.8, 9.4, 'p');
  // cut the face window out below the bangs line
  b.ellipse(32, 38, 10.4, 9, '.');
  // spiky bangs (choppy points hanging over the forehead)
  const spikes: Array<[number, number]> = [
    [22.6, 32],
    [25.6, 30.6],
    [28.4, 31.2],
    [31.2, 30],
    [34, 31],
    [36.8, 30.4],
    [39.6, 31.4],
    [41.6, 32.6],
  ];
  for (const [x, y] of spikes) b.poly([[x - 1.8, 26], [x + 1.8, 26], [x, y - 1.6]], 'p');
  b.rect(22, 24, 20, 3, 'p');
  // front side locks framing the cheeks down to the jaw
  b.both(() => b.poly([[19.4, 28], [23.4, 28], [22.8, 38], [21.4, 42.6], [19.6, 40]], 'p'));
  // shade the lower ends, cool rim around the silhouette
  b.underShade('p', 'q');
  rim(b, 'p', 'j');
  // glossy anime shine: short diagonal streaks on the crown, a darker under-line beneath each
  for (const [x, y] of [
    [24, 26],
    [25, 25],
    [26, 25],
    [30, 24],
    [31, 24],
    [32, 24],
    [37, 25],
    [38, 25],
    [39, 26],
  ] as const)
    b.set(x, y, 'm', { over: 'pj' });
  for (const [x, y] of [
    [25, 26],
    [31, 25],
    [38, 26],
  ] as const)
    b.set(x, y, 'j', { over: 'p' });
  return makePart(b.rows());
}

/* ---------- body: black dress with long sleeves, flared skirt ---- */
function buildBody(): Part {
  const b = new GridBuilder();
  // neck
  b.rect(30, 44, 4, 3, 'b');
  // bodice + flared skirt
  b.poly([[26.4, 46.4], [37.6, 46.4], [39.4, 52], [42.6, 57.6], [21.4, 57.6], [24.6, 52]], 'a');
  b.ellipse(32, 47.6, 6, 2.2, 'a');
  // skirt folds + hem
  b.both(() => b.poly([[28.6, 52.6], [29.4, 52.6], [28.6, 57.6], [27.6, 57.6]], 'A', { over: 'a' }));
  b.rect(22, 57, 20, 1, 'z', { over: 'a' });
  // lighter edge so the dress reads on dark desktops
  rim(b, 'a', 'A');
  // wine collar trim
  b.rect(28, 46, 8, 1, 'r', { over: 'aA' });
  b.set(31, 47, 'r').set(32, 47, 'r');
  return makePart(b.rows());
}

/* ---------- legs: red/black striped stockings + black shoes ---- */
function buildFeet(): Part {
  const b = new GridBuilder();
  b.both(() => b.rect(27, 57, 3, 4, 'w'));
  b.both(() => b.rect(27, 58, 3, 1, 'a').rect(27, 60, 3, 1, 'a'));
  // chunky shoes with a light sole
  b.both(() => b.ellipse(27.6, 61.4, 3.2, 1.4, 'N'));
  b.both(() => b.rect(25, 62, 5, 1, 'g'));
  return makePart(b.rows());
}

/* ---------- "ears": the flicks at the ends of the bob (behind the head) ---- */
interface Flick {
  /** points of the lock, starting at the root behind the head */
  pts: Pt[];
}
const FLICKS: Record<EarPose, Flick> = {
  neutral: { pts: [[20.4, 27], [17.6, 34], [17.4, 41], [19, 44.4], [21.6, 44]] },
  perk: { pts: [[20.4, 27], [17.4, 33.6], [17, 39.6], [16, 42.6], [14.4, 41.4]] },
  droop: { pts: [[20.6, 27.6], [18.4, 35], [18.6, 42], [20, 46], [21.6, 46.4]] },
  back: { pts: [[21, 27], [19.6, 33], [19.6, 39], [21, 42], [22.6, 42]] },
  flare: { pts: [[20.4, 27], [16.6, 32], [14.6, 37.6], [12.6, 40.4], [12, 38.6]] },
};

function buildEars(): Record<EarPose, { L: Part; R: Part }> {
  const out = {} as Record<EarPose, { L: Part; R: Part }>;
  for (const k of Object.keys(FLICKS) as EarPose[]) {
    const pts = FLICKS[k].pts;
    const b = new GridBuilder();
    b.both(() => {
      for (let i = 0; i < pts.length - 1; i++) {
        const r = 2.8 - i * 0.55;
        b.capsule(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], Math.max(0.8, r), 'p');
      }
    });
    b.underShade('p', 'q');
    rim(b, 'p', 'j');
    out[k] = splitLR(b);
  }
  return out;
}

/* ---------- mouths (small; fangs in the open ones) ---- */
const MOUTH_ROWS: Record<MouthName, string[]> = {
  neutral: ['.ooo.'],
  happy: ['o...o', '.ooo.'],
  open: ['.oooo.', 'oWRRWo', 'oRTTRo', '.oooo.'],
  o: ['.oo.', 'oRRo', '.oo.'],
  flat: ['oooo'],
  smirk: ['....o', '.ooo.', 'W....'],
  'cat-smile': ['o.oo.o', '.o..o.'],
  grin: ['oooooo', 'oWRRWo', '.oRRo.', '..oo..'],
  wobbly: ['.o.o.', 'o.o.o'],
  tongue: ['oooo', 'oTTo', '.oo.'],
  yawn: ['.oooo.', 'oRRRRo', 'oRTTRo', '.oooo.'],
};

function buildMouths(oy: number): Record<MouthName, Part> {
  const out = {} as Record<MouthName, Part>;
  for (const k of Object.keys(MOUTH_ROWS) as MouthName[]) {
    const rows = MOUTH_ROWS[k];
    out[k] = { rows, ox: Math.round(32 - rows[0]!.length / 2), oy };
  }
  return out;
}

/* ---------- arms: black sleeves, pale hands ---- */
const S_L: Pt = [26.6, 48];
const arm = (h: Pt, s: Pt = S_L): [Pt, Pt] => [s, h];
const pair = (l: [Pt, Pt]): { L: [Pt, Pt]; R: [Pt, Pt] } => ({ L: l, R: mirrorArm(l) });

const ARMS: ArmSpec = {
  sleeve: 'a',
  hand: 'b',
  r: 1.5,
  hr: 1.6,
  claw: null,
  poses: {
    down: pair(arm([24.4, 55])),
    'knead-L': { L: arm([27.6, 56.4]), R: mirrorArm(arm([25.4, 51.4])) },
    'knead-R': { L: arm([25.4, 51.4]), R: mirrorArm(arm([27.6, 56.4])) },
    up: pair(arm([14, 30.6], [26, 47.4])),
    'hold-cup': pair(arm([28, 52.6])),
    'hold-paper': pair(arm([26, 53])),
    chin: { L: arm([24.4, 55]), R: [[37.4, 48], [35.6, 44]] },
    wave0: { L: arm([24.4, 55]), R: [[37.4, 48], [44.6, 38.6]] },
    wave1: { L: arm([24.4, 55]), R: [[37.4, 48], [46, 41]] },
  },
};

/* ---------- touches: bat wings on hops, a bat while sleeping ---- */
function buildWings(open: boolean): Part {
  const b = new GridBuilder();
  b.both(() => {
    if (open) {
      // spread: three scallops along the bottom edge
      b.poly([[26, 48], [16.6, 42], [13.4, 44.6], [15.6, 47], [17.4, 46.4], [19.4, 49], [21.4, 48.4], [24, 51]], 'N');
      b.set(17, 44, 'g').set(19, 45, 'g');
    } else {
      // folded up
      b.poly([[26, 48], [19.6, 40.6], [18, 42.6], [19.6, 45.4], [21.6, 46.6], [24, 50]], 'N');
    }
  });
  return makePart(b.rows(), { outlineCh: 'o' });
}

function buildBat(up: boolean): Part {
  const b = new GridBuilder();
  const rows = up
    ? ['N.....N', 'NN.N.NN', 'NNNNNNN', '..NNN..', '...N...']
    : ['.......', '...N...', 'NNNNNNN', 'NN.N.NN', 'N.....N'];
  b.stamp(rows, 42, 18);
  return makePart(b.rows(), { outline: false });
}

const FLAP_HZ = 7;

function createTouches(): { frame: (c: FrameCtx) => RigFrame | null; motion: (c: FrameCtx) => number } {
  const open = buildWings(true);
  const shut = buildWings(false);
  const batUp = buildBat(true);
  const batDown = buildBat(false);
  const F = {
    open: { back: [{ part: open }] } as RigFrame,
    shut: { back: [{ part: shut }] } as RigFrame,
    batUp: { front: [{ part: batUp, at: 'fixed' }] } as RigFrame,
    batDown: { front: [{ part: batDown, at: 'fixed' }] } as RigFrame,
  };
  const airborne = (c: FrameCtx): boolean => c.st.offsetY <= -2 || c.st.pose === 'pounce';
  const frame = (c: FrameCtx): RigFrame | null => {
    if (airborne(c)) return Math.floor(c.t * FLAP_HZ) % 2 ? F.open : F.shut;
    // the bat flaps on the breathing ticks only (sleep stays ~1 redraw/s)
    if (c.st.pose === 'sleep') return Math.floor(c.t / 1.2) % 2 ? F.batUp : F.batDown;
    return null;
  };
  const motion = (c: FrameCtx): number => (airborne(c) ? 1 / FLAP_HZ - (c.t % (1 / FLAP_HZ)) : Infinity);
  return { frame, motion };
}

export function createMavisRig(): RigDef {
  const touches = createTouches();
  return {
    id: 'mavis',
    head: buildHead(),
    hair: buildHair(),
    body: buildBody(),
    feet: buildFeet(),
    ears: buildEars(),
    mouths: buildMouths(MOUTH_Y),
    eye: {
      style: 'sclera',
      ...EYE,
      irisR: 2.3,
      ringKey: 'V',
      irisKey: 'e',
      baseLid: 2,
      browDy: 1,
      browW: 4,
      lash: true,
      lidClip: true,
      lineKey: 'o',
      kindLid: { half: 0.48, sleepy: 0.64 },
    },
    arms: ARMS,
    poses: defaultPoses(),
    props: { cup: buildCup(29, 48), laptop: buildLaptop(), note: buildNote(48), roll: buildRoll(50) },
    sheet: { x: 26, y: 54, w: 12 },
    face: { blushY: 38, blushDx: 3, sweat: [41, 27], vein: [37, 24], tearY: 38, steam: [14, 20] },
    headCy: HEAD_CY,
    shadowW: 12,
    frame: touches.frame,
    motion: touches.motion,
  };
}

export const createMavis = (palette: Palette) => createRigCharacter(createMavisRig(), palette);
