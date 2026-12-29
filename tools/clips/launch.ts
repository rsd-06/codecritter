// Launch video capture page (see tools/clips/launch.mjs): a 1920x1080 / 30 fps cut that features ONLY the
// original Cat and Dog. Like capture.ts it runs the REAL overlay engine (Stage + OverlayDriver + Brain) on a
// manual clock with a seeded rng, so every run renders the same frames. Each scene gets a fresh engine and a
// short unrecorded pre-roll (so e.g. the cat is already warm when the overheat scene starts).
//
// Scene grid (in beats; the score in tools/chiptune.py has 13 bars x 4 beats, so cuts land on the beat):
//   hook (cat eyes) | overheat (cat) | agent done (dog) | Focus Guard (cat) | stretch takeover (dog)
//   | more characters (text card) | stats tiles | end card
// Everything on screen is pixel art drawn here: no third-party characters, no brand logos (the mock browser tab
// only carries the plain text "YouTube"; the "More characters" card names two fan-art options as TEXT only).
import type { FocusEvent } from '@shared/focus';
import { DEFAULT_SETTINGS } from '@shared/defaults';
import type { CharacterId, Settings } from '@shared/types';
import { OverlayDriver } from '../../src/renderer/overlay/behavior/driver';
import { createCharacter } from '../../src/renderer/overlay/characters';
import { drawText, glyph, textWidth } from '../../src/renderer/overlay/engine/font';
import { Stage } from '../../src/renderer/overlay/engine/stage';
import { STAGE_H, STAGE_W } from '../../src/renderer/overlay/engine/types';
// The new cat logo (mark + wordmark, light-on-dark variant) made by tools/logo.py; served by vite from the repo.
import logoUrl from '../../docs/media/logo-cat-dark.png?url';

/* ------------------------------------------------------------------ constants & helpers ---- */

const K = 6; // scene pixel = 6 output px: the scene is 320x180 logical = 1920x1080
const W = 1920;
const H = 1080;
const LW = W / K;
const FPS = 30;
const DT = 1 / FPS;
const DURATION = 22; // seconds; 52 beats
const BEATS = 52;
const BEAT = DURATION / BEATS;
const EPOCH = Date.UTC(2026, 11, 8, 9, 41, 0);
const TASKBAR_Y = 172; // logical
const BASE_SCALE = 8;
const GROUND = TASKBAR_Y * K; // stage bottom of a critter sitting on the taskbar

type Ctx = CanvasRenderingContext2D;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rect = (g: Ctx, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const clamp01 = (u: number): number => Math.max(0, Math.min(1, u));
const smooth = (u: number): number => {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
};
const easeInOutCubic = (u: number): number => {
  const c = clamp01(u);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};
const easeOutBack = (u: number): number => {
  const c = clamp01(u);
  const k = 1.9;
  return 1 + (k + 1) * (c - 1) ** 3 + k * (c - 1) ** 2;
};
const crossed = (t: number, s: number, prev: number): boolean => t > prev + 1e-9 && t <= s + 1e-9;
const every = (period: number, s: number, prev: number): boolean => Math.floor(s / period + 1e-9) !== Math.floor(prev / period + 1e-9);

type KF = [t: number, x: number, y: number];
/** Piecewise eased path through keyframes. */
function path(kfs: KF[], s: number): { x: number; y: number } {
  const first = kfs[0]!;
  const last = kfs[kfs.length - 1]!;
  if (s <= first[0]) return { x: first[1], y: first[2] };
  if (s >= last[0]) return { x: last[1], y: last[2] };
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i]!;
    const b = kfs[i + 1]!;
    if (s >= a[0] && s < b[0]) {
      const e = smooth((s - a[0]) / (b[0] - a[0]));
      return { x: lerp(a[1], b[1], e), y: lerp(a[2], b[2], e) };
    }
  }
  return { x: last[1], y: last[2] };
}

function layer(draw: (g: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.setTransform(K, 0, 0, K, 0, 0);
  draw(g);
  return c;
}
const cache = new Map<string, HTMLCanvasElement>();
const cached = (key: string, make: () => HTMLCanvasElement): HTMLCanvasElement => {
  let c = cache.get(key);
  if (!c) {
    c = make();
    cache.set(key, c);
  }
  return c;
};
const blit = (g: Ctx, c: HTMLCanvasElement): void => {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(c, 0, 0);
  g.setTransform(K, 0, 0, K, 0, 0);
};
const logical = (g: Ctx): void => g.setTransform(K, 0, 0, K, 0, 0);

/** The built-in font draws '&' and '~' too small to read at video size; these two are redrawn here. */
const EXTRA: Record<string, string[]> = {
  '&': ['.###..', '#...#.', '.###..', '#...##', '.###.#'],
  '~': ['.....', '.##.#', '#..#.', '.....', '.....'],
};
const gl = (ch: string): string[] => EXTRA[ch] ?? glyph(ch);
const tw = (text: string): number => {
  let w = 0;
  for (const ch of text) w += gl(ch)[0]!.length + 1;
  return Math.max(0, w - 1);
};

/** Pixel text in SCREEN pixels: `px` output pixels per font pixel. Returns the width. */
function pix(g: Ctx, text: string, x: number, y: number, px: number, color: string, shadow?: string): number {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const pass = (ox: number, oy: number, c: string): void => {
    g.fillStyle = c;
    let cx = x + ox;
    for (const ch of text) {
      const gg = gl(ch);
      for (let j = 0; j < gg.length; j++) {
        const row = gg[j]!;
        for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(cx + i * px, y + oy + j * px, px, px);
      }
      cx += (gg[0]!.length + 1) * px;
    }
  };
  if (shadow) pass(Math.max(3, Math.round(px / 3)), Math.max(3, Math.round(px / 3)), shadow);
  pass(0, 0, color);
  return textWidth(text) * px;
}
const pixW = (text: string, px: number): number => tw(text) * px;
const pixCentered = (g: Ctx, text: string, cx: number, y: number, px: number, color: string, shadow?: string): void => {
  pix(g, text, Math.round(cx - pixW(text, px) / 2), y, px, color, shadow);
};

/* ------------------------------------------------------------------ palette of the fake desktop ---- */

const C = {
  ink: '#0a0e24',
  panel: '#1a2048',
  panel2: '#12162f',
  bar: '#2d3563',
  line: '#3a4480',
  dim: '#6a76b8',
  text: '#dfe6ff',
  pink: '#ff8ac0',
  gold: '#ffd98a',
  mint: '#6ee7c8',
  cyan: '#8de6ff',
  red: '#ff6b8a',
  green: '#9dffb4',
};

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Vertical gradient with ordered dithering between the stops (pixel-art "soft wallpaper"). */
function gradient(g: Ctx, y0: number, y1: number, stops: string[]): void {
  const n = y1 - y0;
  for (let y = 0; y < n; y++) {
    const pos = (y / n) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(pos));
    const f = pos - i;
    for (let x = 0; x < LW; x++) {
      const thr = (BAYER[y & 3]![x & 3]! + 0.5) / 16;
      g.fillStyle = f > thr ? stops[i + 1]! : stops[i]!;
      g.fillRect(x, y0 + y, 1, 1);
    }
  }
}

function wallpaper(stops: string[], hills: [string, string], seed: number, ground: number): HTMLCanvasElement {
  return layer((g) => {
    const rng = mulberry32(seed);
    gradient(g, 0, ground, stops);
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(rng() * LW);
      const y = Math.floor(rng() * 90);
      rect(g, x, y, 1, 1, rng() < 0.3 ? '#ffffff' : '#9aa4e8');
    }
    const cx = 286;
    const cy = 36;
    for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) if (i * i + j * j <= 81) rect(g, cx + i, cy + j, 1, 1, '#fff3d6');
    for (let j = -9; j <= 9; j++)
      for (let i = -9; i <= 9; i++) if (i * i + j * j <= 81 && (i + 3) * (i + 3) + (j - 2) * (j - 2) <= 42) rect(g, cx + i, cy + j, 1, 1, '#f5dca8');
    for (let x = 0; x < LW; x++) {
      const hy = Math.round(ground - 16 + Math.sin(x / 31) * 6 + Math.sin(x / 11.3) * 2);
      rect(g, x, hy, 1, ground - hy, hills[0]);
      const hy2 = Math.round(ground - 7 + Math.sin(x / 19 + 2) * 4 + Math.sin(x / 7) * 1.5);
      rect(g, x, hy2, 1, ground - hy2, hills[1]);
    }
  });
}

const WALL = {
  dusk: () => cached('dusk', () => wallpaper(['#0c1230', '#1c2060', '#3b2a80', '#7a3d96', '#c95a9a', '#f2a07b'], ['#141a4a', '#0e1238'], 7, TASKBAR_Y)),
  teal: () => cached('teal', () => wallpaper(['#07182b', '#0b3550', '#126b78', '#2fa59a', '#8fe0b8', '#e8f6c8'], ['#0c3a4a', '#08293a'], 11, TASKBAR_Y)),
  plum: () => cached('plum', () => wallpaper(['#150a2e', '#32155e', '#6a2a8a', '#b04a98', '#f0788a', '#ffc58a'], ['#2a1450', '#1c0c3a'], 19, TASKBAR_Y)),
};

function taskbar(g: Ctx, minutes: number): void {
  logical(g);
  rect(g, 0, TASKBAR_Y, LW, 8, C.ink);
  rect(g, 0, TASKBAR_Y, LW, 1, C.line);
  rect(g, 4, TASKBAR_Y + 2, 5, 5, C.mint);
  rect(g, 5, TASKBAR_Y + 3, 3, 3, C.ink);
  [C.pink, C.gold, C.cyan, C.green].forEach((c, i) => {
    rect(g, 16 + i * 8, TASKBAR_Y + 2, 5, 5, C.bar);
    rect(g, 17 + i * 8, TASKBAR_Y + 3, 3, 3, c);
  });
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  drawText(g, text, LW - textWidth(text) - 4, TASKBAR_Y + 2, C.text);
}

function windowFrame(g: Ctx, x: number, y: number, w: number, h: number, title: string, body = C.panel): void {
  rect(g, x - 1, y - 1, w + 2, h + 2, C.ink);
  rect(g, x, y, w, 7, C.bar);
  rect(g, x + 2, y + 2, 3, 3, C.red);
  rect(g, x + 6, y + 2, 3, 3, C.gold);
  rect(g, x + 10, y + 2, 3, 3, C.mint);
  drawText(g, title, x + 17, y + 1, '#a9b4f0');
  rect(g, x, y + 7, w, h - 7, body);
}

/* ----- code drawing (typewriter) */
const TOKEN_RE = /(\/\/.*)|('[^']*')|\b(const|let|new|await|function|return|if|async)\b|\b(\d+)\b|([A-Za-z_]\w*)(?=[(.])|(\w+)|(.)/g;
function colorize(line: string): { text: string; color: string }[] {
  const out: { text: string; color: string }[] = [];
  for (const m of line.matchAll(TOKEN_RE)) {
    const color = m[1] ? C.dim : m[2] ? C.gold : m[3] ? C.pink : m[4] ? C.green : m[5] ? C.cyan : m[6] ? C.text : '#8892c8';
    out.push({ text: m[0], color });
  }
  return out;
}
/** Draws `count` characters of the code; returns the caret position. */
function drawCode(g: Ctx, lines: string[], count: number, x: number, y: number): { x: number; y: number } {
  let left = count;
  let caret = { x, y };
  for (let i = 0; i < lines.length; i++) {
    const ly = y + i * 8;
    let cx = x;
    caret = { x: cx, y: ly };
    for (const tok of colorize(lines[i]!)) {
      if (left <= 0) break;
      const n = Math.min(left, tok.text.length);
      drawText(g, tok.text, cx, ly, tok.color, n);
      cx += textWidth(tok.text.slice(0, n)) + 1;
      left -= n;
      caret = { x: cx, y: ly };
    }
    if (left <= 0) break;
  }
  return caret;
}

function editor(g: Ctx, x: number, y: number, w: number, h: number, title: string, nLines: number): void {
  windowFrame(g, x, y, w, h, title, C.panel2);
  rect(g, x, y + 7, 13, h - 7, C.panel);
  for (let i = 0; i < nLines; i++) drawText(g, String(i + 1), x + 3, y + 10 + i * 8, C.line);
}

/** Headline block in screen px: a dark plate, then lines (first white, then accent). */
function headline(g: Ctx, lines: string[], x: number, y: number, px: number, colors: string[]): void {
  const w = Math.max(...lines.map((l) => pixW(l, px)));
  const lh = px * 9;
  const padX = px * 3;
  const padY = px * 2.5;
  g.setTransform(1, 0, 0, 1, 0, 0);
  rect(g, x - padX - 6, y - padY - 6, w + padX * 2 + 12, lines.length * lh + padY * 2 + 12 - px * 2, C.ink);
  rect(g, x - padX, y - padY, w + padX * 2, lines.length * lh + padY * 2 - px * 2, 'rgba(26,32,72,0.96)');
  rect(g, x - padX, y - padY, w + padX * 2, 6, colors[1] ?? C.gold);
  lines.forEach((l, i) => pix(g, l, x, y + i * lh, px, colors[i % colors.length]!, C.ink));
}

/* ----- cursor sprites */
const ARROW = [
  'X...........',
  'XX..........',
  'X#X.........',
  'X##X........',
  'X###X.......',
  'X####X......',
  'X#####X.....',
  'X######X....',
  'X#######X...',
  'X########X..',
  'X#####XXXXX.',
  'X##X##X.....',
  'X#X.X##X....',
  'XX..X##X....',
  'X....X##X...',
  '.....XXXX...',
];
function drawArrow(g: Ctx, x: number, y: number, px: number): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  ARROW.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === 'X') rect(g, x0 + i * px, y0 + j * px, px, px, '#0a0e24');
      else if (ch === '#') rect(g, x0 + i * px, y0 + j * px, px, px, '#ffffff');
    }
  });
}

/* ------------------------------------------------------------------ audio event log ---- */

interface SfxEvent {
  t: number;
  k: string;
  v?: number;
}
const events: SfxEvent[] = [];
let absT = 0;
const sfx = (k: string, v?: number): void => void events.push({ t: Math.round(absT * 1000) / 1000, k, v });

/* ------------------------------------------------------------------ the rig (engine on a manual clock) ---- */

interface Rig {
  t: number;
  stage: Stage;
  driver: OverlayDriver;
  settings: Settings;
  scale: number;
  win: { x: number; y: number };
  lastWin: { x: number; y: number };
  cursor: { x: number; y: number; visible: boolean };
  visible: boolean;
}

const SOUND = { speak() {}, play() {}, purr() {} };

/** Stage window top-left for a bottom-centre anchor (what the shell animates). */
const winAt = (ax: number, ay: number, scale: number): { x: number; y: number } => ({ x: Math.round(ax - (STAGE_W * scale) / 2), y: Math.round(ay - STAGE_H * scale) });

/** `t0` is the engine clock at the start; the cat's slow blink (every 9 s, ~t%9 = 2.2..3.2) is steered with it. */
function makeRig(character: CharacterId, seed: number, scale: number, anchor: { x: number; y: number }, t0 = 1000): Rig {
  const settings: Settings = structuredClone(DEFAULT_SETTINGS);
  settings.character = character;
  settings.scale = scale as Settings['scale'];
  settings.sound = { enabled: false, volume: 0 };
  const canvas = document.createElement('canvas');
  const stage = new Stage(canvas, createCharacter(character, settings.palettes[character]), scale);
  const rig: Rig = {
    t: t0,
    stage,
    driver: null as unknown as OverlayDriver,
    settings,
    scale,
    win: winAt(anchor.x, anchor.y, scale),
    lastWin: winAt(anchor.x, anchor.y, scale),
    cursor: { x: 0, y: 0, visible: false },
    visible: true,
  };
  rig.driver = new OverlayDriver(stage, SOUND as never, {
    now: () => rig.t,
    epoch: () => EPOCH + rig.t * 1000,
    hour: () => 14,
    rng: mulberry32(seed),
    settings,
  });
  rig.driver.applySettings(settings);
  return rig;
}

function setScale(rig: Rig, scale: number): void {
  if (scale === rig.scale) return;
  rig.stage.setScale(scale);
  rig.scale = scale;
}

const input = (rig: Rig, o: Partial<{ keysPerSec: number; keyBurst: boolean; idleMs: number; scrollDelta: number; mouseSpeed: number }>): void =>
  rig.driver.handleInput({ keysPerSec: 0, keyBurst: false, scrollDelta: 0, mouseSpeed: 0, idleMs: 200, ...o });

const headOf = (rig: Rig): { x: number; y: number } => {
  const h = rig.stage.head;
  return { x: rig.win.x + h.x * rig.scale, y: rig.win.y + h.y * rig.scale };
};

/** One engine step: cursor sample, window motion (the jelly/lean), then update + render. */
function advance(rig: Rig): void {
  if (rig.cursor.visible) {
    rig.driver.handleCursor({
      x: rig.cursor.x,
      y: rig.cursor.y,
      winX: rig.win.x,
      winY: rig.win.y,
      winW: STAGE_W * rig.scale,
      winH: STAGE_H * rig.scale,
    });
  }
  const dx = rig.win.x - rig.lastWin.x;
  const dy = rig.win.y - rig.lastWin.y;
  if (dx || dy) rig.driver.handleMotion({ vx: dx / DT, vy: dy / DT, moving: true });
  rig.lastWin = { ...rig.win };
  rig.t += DT;
  rig.driver.update(DT);
  rig.driver.render();
}

function drawRig(g: Ctx, rig: Rig): void {
  if (!rig.visible) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(rig.stage.canvas, rig.win.x, rig.win.y, STAGE_W * rig.scale, STAGE_H * rig.scale);
}

/* ------------------------------------------------------------------ scenes ---- */

interface SceneDef {
  id: string;
  /** first / last beat */
  from: number;
  to: number;
  /** unrecorded pre-roll seconds */
  pre: number;
  setup(): Rig[];
  /** feed the engine(s) for scene time s (negative during the pre-roll) */
  script(rigs: Rig[], s: number, prev: number): void;
  back(g: Ctx, rigs: Rig[], s: number): void;
  front?(g: Ctx, rigs: Rig[], s: number): void;
  /** skip the heartbeat input (typing scenes) */
  noHeartbeat?: boolean;
}

const HOME = { x: 1500, y: GROUND };

/* ----- 1: hook, the deadpan cat follows the cursor */
const hook: SceneDef = {
  id: 'hook',
  from: 0,
  to: 7,
  pre: 1.0,
  setup: () => [makeRig('cat', 1010, BASE_SCALE, HOME)],
  script([cat], s) {
    const h = headOf(cat);
    const p = path(
      [
        [-2, h.x - 470, h.y + 70],
        [0, h.x - 470, h.y + 70],
        [0.7, h.x - 260, h.y - 250],
        [1.4, h.x + 280, h.y - 260],
        [2.0, h.x + 360, h.y + 50],
        [2.5, h.x + 20, h.y + 250],
        [3.0, h.x - 330, h.y + 20],
      ],
      s,
    );
    Object.assign(cat!.cursor, { x: p.x, y: p.y, visible: true });
  },
  back(g, _r, s) {
    blit(g, WALL.dusk());
    logical(g);
    editor(g, 14, 88, 176, 76, 'cat.ts', 7);
    drawCode(g, ['const cat = new Cat();', 'cat.stare();', 'await cat.ignore(you);', 'cat.nap();'], 200, 30, 98);
    taskbar(g, 9 * 60 + 41);
    void s;
  },
  front(g, _r, s) {
    headline(g, ['Your code has a', 'new co-worker.'], 150, 96, 14, [C.text, C.gold]);
    const [cat] = _r;
    drawArrow(g, cat!.cursor.x, cat!.cursor.y, 3);
    void s;
  },
};

/* ----- 2: typing fast makes the cat overheat */
const CODE = [
  'const pet = new Pet();',
  "pet.on('keys', n => {",
  '  paws.knead(n);',
  '  heat += n / 8;',
  '});',
  'await pet.ready();',
  'pet.say(1337);',
];
const CODE_LEN = CODE.join('').length;
const overheat: SceneDef = {
  id: 'overheat',
  from: 7,
  to: 14,
  pre: 2.4,
  noHeartbeat: true,
  setup: () => [makeRig('cat', 3030, BASE_SCALE, HOME)],
  script([cat], s, prev) {
    if (every(0.1, s, prev)) input(cat!, { keysPerSec: 11, keyBurst: true, idleMs: 0 });
    if (s >= 0 && every(0.09, s, prev)) sfx('key');
    if (crossed(0.6, s, prev)) sfx('heat');
  },
  back(g, _r, s) {
    blit(g, WALL.teal());
    logical(g);
    editor(g, 14, 88, 176, 76, 'critter.ts', CODE.length);
    const n = Math.floor(Math.min(CODE_LEN, Math.max(0, (s + 2.4) * 24)));
    const caret = drawCode(g, CODE, n, 30, 98);
    if (Math.floor(s * 6) % 2 === 0 || n < CODE_LEN) rect(g, caret.x, caret.y, 2, 5, '#ffffff');
    taskbar(g, 9 * 60 + 41);
  },
  front(g) {
    headline(g, ['Type too fast?', 'It overheats.'], 90, 64, 9, [C.text, C.gold]);
  },
};

/* ----- 3: AI agent: thinking -> done, the dog wags and hops */
const TERM: { at: number; until?: number; text: string; color: string }[] = [
  { at: -9, text: '$ agent run', color: C.green },
  { at: -9, text: '> fix the failing test', color: C.text },
  { at: -0.8, until: 1.6, text: '* Thinking...', color: C.gold },
  { at: 0.5, text: 'Bash(npm test)', color: C.cyan },
  { at: 0.95, text: 'Edit(src/api.ts)', color: C.cyan },
  { at: 1.3, text: 'Bash(npm test)', color: C.cyan },
  { at: 1.6, text: '  14 passed', color: C.green },
];
const agent: SceneDef = {
  id: 'agent',
  from: 14,
  to: 21,
  pre: 1.2,
  setup: () => [makeRig('dog', 5050, BASE_SCALE, HOME)],
  script([dog], s, prev) {
    const ev = (type: 'thinking' | 'tool' | 'done', message?: string): void =>
      dog!.driver.handleAgent({ agent: 'generic', type, message, session: 'launch', ts: Date.now() });
    if (crossed(-0.8, s, prev)) ev('thinking');
    if (crossed(0.5, s, prev)) {
      ev('tool');
      sfx('blip', 1);
    }
    if (crossed(0.95, s, prev)) {
      ev('tool');
      sfx('blip', 2);
    }
    if (crossed(1.3, s, prev)) {
      ev('tool');
      sfx('blip', 3);
    }
    if (crossed(1.6, s, prev)) {
      ev('done', 'Fixed it. 14 tests pass');
      sfx('done');
    }
    if (crossed(1.95, s, prev)) sfx('hop');
  },
  back(g, _r, s) {
    blit(g, WALL.plum());
    logical(g);
    windowFrame(g, 14, 88, 176, 76, 'agent - ~/api', '#0b0e1c');
    let y = 98;
    for (const l of TERM) {
      if (s < l.at || (l.until !== undefined && s >= l.until)) continue;
      const text = l.text.startsWith('* ') ? `${['*', '+'][Math.floor(Math.max(0, s + 1) * 6) % 2]} ${l.text.slice(2)}` : l.text;
      drawText(g, text, 20, y, l.color);
      y += 8;
    }
    taskbar(g, 9 * 60 + 41);
  },
  front(g) {
    headline(g, ['Your AI agent', 'is done. Party.'], 90, 64, 9, [C.text, C.gold]);
  },
};

/* ----- 4: Focus Guard: the cat shrinks, walks to the tab edge and waves */
const BROWSER = { x: 40, y: 80, w: 256, h: 82 }; // logical
const TAB = { x: 168, w: 66 }; // the "YouTube" tab, logical
const EDGE_Y = BROWSER.y * K; // top edge of the browser window, screen px
const TAB_CX = (TAB.x + TAB.w / 2) * K;
const FOCUS_AT = { nudge: 0.0, go: 0.75, arrive: 1.75 };
const FOCUS_TARGET = { x: TAB_CX, y: EDGE_Y + 10 }; // stage bottom (feet sit ~2 rows above it)

function videoScene(g: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const bands = ['#101845', '#243a8a', '#5a63b8', '#e89a7a', '#ffc58a'];
  bands.forEach((c, i) => rect(g, x, y + Math.floor((i * h * 0.75) / bands.length), w, Math.ceil((h * 0.75) / bands.length) + 1, c));
  const sunX = x + Math.round(w * 0.7);
  const sunY = y + Math.round(h * 0.45);
  const r = Math.max(3, Math.round(w * 0.07));
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) rect(g, sunX + i, sunY + j, 1, 1, '#fff3d6');
  const rng = mulberry32(5);
  for (let i = 0; i < 24; i++) rect(g, x + Math.floor(rng() * w), y + Math.floor(rng() * h * 0.35), 1, 1, '#ffffff');
  const layers: [string, number, number, number][] = [
    ['#1a2158', 0.62, 12, 6],
    ['#0e1238', 0.78, 7, 14],
  ];
  for (const [c, base, amp, speed] of layers) {
    for (let i = 0; i < w; i++) {
      const hy = Math.round(y + h * base + Math.sin((i + t * speed) / (w / 9)) * (amp * w) / 160 + Math.sin((i + t * speed) / (w / 23)) * 2);
      rect(g, x + i, hy, 1, y + h - hy, c);
    }
  }
  g.restore();
}

const focus: SceneDef = {
  id: 'focus',
  from: 21,
  to: 28,
  pre: 1.0,
  setup: () => [makeRig('cat', 4040, BASE_SCALE, HOME, 1004)],
  script([cat], s, prev) {
    const brain = cat!.driver.brain;
    const fe = (e: FocusEvent): void => brain.handleFocus(e);
    if (crossed(FOCUS_AT.nudge, s, prev)) {
      fe({ kind: 'nudge', category: 'video', minutes: 30, daily: false });
      sfx('nudge');
    }
    if (crossed(FOCUS_AT.go, s, prev)) {
      fe({ kind: 'visit-start', category: 'video', closable: false });
      sfx('whoosh', 0.6);
    }
    // the shell walks the overlay window from home to the tab edge (eased, with a little arc)
    const u = clamp01((s - FOCUS_AT.go) / (FOCUS_AT.arrive - FOCUS_AT.go));
    const e = easeInOutCubic(u);
    const ax = lerp(HOME.x, FOCUS_TARGET.x, e);
    const ay = lerp(HOME.y, FOCUS_TARGET.y, e) - Math.sin(Math.PI * u) * 70;
    if (s >= FOCUS_AT.go) cat!.win = winAt(ax, ay, cat!.scale);
    if (crossed(FOCUS_AT.arrive, s, prev)) {
      fe({ kind: 'arrived' });
      // wave first, and say the line ourselves instead of the random "arrive" quip
      const d = brain.focus as unknown as { anticKind: string; anticStart: number; nextAntic: number; arriveSaid: boolean };
      d.anticKind = 'wave';
      d.anticStart = brain.t();
      d.nextAntic = brain.t() + 5;
      d.arriveSaid = true;
      sfx('blip', 4);
    }
    if (crossed(FOCUS_AT.arrive + 0.12, s, prev)) brain.say('speech', 'Back to work?', 2000);
  },
  back(g, _r, s) {
    blit(g, WALL.dusk());
    logical(g);
    const b = BROWSER;
    // browser window: tab strip + toolbar + page
    rect(g, b.x - 1, b.y - 1, b.w + 2, b.h + 2, C.ink);
    rect(g, b.x, b.y, b.w, 9, C.bar);
    const tabs: [number, number, string, boolean][] = [
      [b.x + 4, 56, 'Docs', false],
      [b.x + 62, 56, 'Mail', false],
      [TAB.x, TAB.w, 'YouTube', true],
    ];
    for (const [tx, tw, label, active] of tabs) {
      rect(g, tx, b.y + 2, tw, 7, active ? '#2a3470' : C.panel2);
      rect(g, tx + 3, b.y + 4, 3, 3, active ? C.red : C.line);
      drawText(g, label, tx + 9, b.y + 3, active ? C.text : C.dim);
    }
    if (s > FOCUS_AT.arrive && Math.floor(s * 5) % 2 === 0) {
      rect(g, TAB.x - 1, b.y + 1, TAB.w + 2, 1, C.gold);
      rect(g, TAB.x - 1, b.y + 1, 1, 8, C.gold);
      rect(g, TAB.x + TAB.w, b.y + 1, 1, 8, C.gold);
    }
    rect(g, b.x, b.y + 9, b.w, 7, C.panel);
    rect(g, b.x + 22, b.y + 10, b.w - 60, 5, C.panel2);
    rect(g, b.x + 4, b.y + 11, 3, 3, C.dim);
    rect(g, b.x + 10, b.y + 11, 3, 3, C.dim);
    rect(g, b.x, b.y + 16, b.w, b.h - 16, C.panel2);
    videoScene(g, b.x + 4, b.y + 19, 160, b.h - 25, s);
    for (let i = 0; i < 4; i++) {
      rect(g, b.x + 170, b.y + 20 + i * 15, 30, 12, C.line);
      rect(g, b.x + 203, b.y + 21 + i * 15, 40 - (i % 2) * 8, 2, C.dim);
      rect(g, b.x + 203, b.y + 26 + i * 15, 26, 2, C.line);
    }
    taskbar(g, 9 * 60 + 41);
  },
  front(g) {
    headline(g, ['Focus Guard', 'spots the drift.'], 90, 64, 9, [C.text, C.gold]);
  },
};

/* ----- 5: stretch takeover: the dog grows to the screen centre and stretches */
const STRETCH_TARGET = { x: W / 2, y: 960, scale: 10 };
const stretch: SceneDef = {
  id: 'stretch',
  from: 28,
  to: 36,
  pre: 1.0,
  setup: () => [makeRig('dog', 6060, BASE_SCALE, HOME)],
  script([dog], s, prev) {
    const brain = dog!.driver.brain;
    if (crossed(0, s, prev)) {
      dog!.driver.handleTakeover('travel');
      dog!.driver.handleReminder({ kind: 'stretch', text: 'Time to stretch! Woof!', durationMs: 6000 });
      sfx('whoosh', 1);
    }
    const TRAVEL = 1.1;
    const u = clamp01(s / TRAVEL);
    const e = easeInOutCubic(u);
    // whole-number scales only (like the shell's window tween)
    const sc = s <= 0 ? BASE_SCALE : Math.min(STRETCH_TARGET.scale, BASE_SCALE + Math.floor(e * (STRETCH_TARGET.scale - BASE_SCALE + 0.999)));
    setScale(dog!, sc);
    if (s >= 0) dog!.win = winAt(lerp(HOME.x, STRETCH_TARGET.x, e), lerp(HOME.y, STRETCH_TARGET.y, e), sc);
    if (crossed(TRAVEL, s, prev)) {
      dog!.driver.handleTakeover('arrived');
      sfx('stretch');
    }
    void brain;
  },
  back(g, _r, s) {
    blit(g, WALL.teal());
    logical(g);
    editor(g, 14, 88, 176, 76, 'critter.ts', CODE.length);
    drawCode(g, CODE, CODE_LEN, 30, 98);
    taskbar(g, 9 * 60 + 41);
    g.setTransform(1, 0, 0, 1, 0, 0);
    rect(g, 0, 0, W, H, `rgba(6,8,24,${(0.62 * smooth(s / 0.5)).toFixed(3)})`);
  },
  front(g) {
    headline(g, ['Stretch reminders', 'take over.'], 90, 48, 8, [C.text, C.gold]);
  },
};

/* ----- 6: the rest of the original cast */
const CAST: { id: CharacterId; name: string; x: number }[] = [
  { id: 'owl', name: 'Owl', x: 480 },
  { id: 'frog', name: 'Frog', x: 960 },
  { id: 'count', name: 'Count Dusk', x: 1440 },
];
const more: SceneDef = {
  id: 'more',
  from: 36,
  to: 41,
  pre: 0.8,
  setup: () => CAST.map((c, i) => makeRig(c.id, 7070 + i, 6, { x: c.x, y: GROUND }, 1001)),
  script(rigs, s, prev) {
    rigs.forEach((r, i) => {
      if (crossed(0.4 + i * 0.7, s, prev)) {
        r.driver.force('excited', 1400);
        r.driver.brain.hop(2);
        sfx('pop');
      }
    });
  },
  back(g) {
    blit(g, WALL.plum());
    taskbar(g, 9 * 60 + 41);
  },
  front(g, _r, s) {
    const y0 = Math.round(lerp(40, 0, clamp01(easeOutBack(s / 0.3))));
    pixCentered(g, 'Meet the new critters', W / 2, 130 + y0, 13, C.text, C.ink);
    CAST.forEach((c, i) => {
      if (s >= 0.4 + i * 0.7) pixCentered(g, c.name, c.x, 330, 9, C.gold, C.ink);
    });
  },
};

/* ----- 7: stats tiles */
const TILES: { label: string; value: string; px: number; x: number; y: number; w: number; h: number; at: number; accent: string }[] = [
  { label: 'installer', value: '~2 MB', px: 16, x: 80, y: 210, w: 560, h: 230, at: 0.0, accent: C.mint },
  { label: 'memory', value: '~55 MB', px: 16, x: 680, y: 210, w: 560, h: 230, at: 0.16, accent: C.cyan },
  { label: 'telemetry', value: 'None', px: 16, x: 1280, y: 210, w: 560, h: 230, at: 0.32, accent: C.pink },
  { label: 'license', value: 'MIT', px: 16, x: 80, y: 480, w: 560, h: 250, at: 0.48, accent: C.gold },
  { label: 'runs on', value: 'Windows . macOS . Linux', px: 10, x: 680, y: 480, w: 1160, h: 250, at: 0.64, accent: C.green },
];
const stats: SceneDef = {
  id: 'stats',
  from: 41,
  to: 47,
  pre: 0.8,
  setup: () => [makeRig('cat', 8080, 4, { x: 330, y: GROUND }, 1004), makeRig('dog', 8081, 4, { x: 1590, y: GROUND })],
  script([, dog], s) {
    if (s <= -0.7) dog!.driver.force('happy', 5000);
    for (const t of TILES) if (crossed(t.at, s, s - DT)) sfx('pop');
  },
  back(g) {
    blit(g, WALL.teal());
    taskbar(g, 9 * 60 + 41);
  },
  front(g, _r, s) {
    pixCentered(g, 'Tiny. Private. Free.', W / 2, 70, 11, C.text, C.ink);
    for (const t of TILES) {
      const u = (s - t.at) / 0.28;
      if (u <= 0) continue;
      const f = Math.max(0.05, easeOutBack(u));
      const w = Math.round((t.w * f) / K) * K;
      const h = Math.round((t.h * f) / K) * K;
      const x = Math.round((t.x + (t.w - w) / 2) / K) * K;
      const y = Math.round((t.y + (t.h - h) / 2) / K) * K;
      g.setTransform(1, 0, 0, 1, 0, 0);
      rect(g, x - 6, y - 6, w + 12, h + 12, C.ink);
      rect(g, x, y, w, h, C.panel);
      rect(g, x, y, w, 12, t.accent);
      if (f > 0.9) {
        pix(g, t.label, x + 36, y + 42, 7, C.dim);
        const val = t.value.replace(/ \. /g, '  ·  ');
        // the font has no middle dot: draw the separators as small squares
        const parts = t.value.split(' . ');
        let cx = x + 36;
        const vy = y + 42 + 6 * 9 + 30;
        parts.forEach((p, i) => {
          cx += pix(g, p, cx, vy, t.px, C.text, C.ink) + (i < parts.length - 1 ? 0 : 0);
          if (i < parts.length - 1) {
            rect(g, cx + 24, vy + t.px * 2, t.px, t.px, t.accent);
            cx += 24 * 2 + t.px;
          }
        });
        void val;
      }
    }
  },
};

/* ----- 8: end card (no cat logo exists in the repo yet, so the text wordmark) */
const end: SceneDef = {
  id: 'end',
  from: 47,
  to: 52,
  pre: 0.8,
  setup: () => [makeRig('cat', 9090, 4, { x: 330, y: GROUND }, 1004), makeRig('dog', 9091, 4, { x: 1590, y: GROUND })],
  script([, dog], s, prev) {
    if (s <= -0.7) dog!.driver.force('happy', 6000);
    if (crossed(0.05, s, prev)) sfx('bell');
  },
  back(g) {
    blit(g, WALL.dusk());
    taskbar(g, 9 * 60 + 41);
  },
  front(g, _r, s) {
    const u = clamp01(easeOutBack(s / 0.35));
    // cat logo lockup (mark + wordmark) on a dark plate so the rose "Critter" keeps its contrast on the dusk sky;
    // 0.75 x 1376x256 puts every logo pixel on the 6 px scene grid
    const lw = Math.round(logo.naturalWidth * 0.75);
    const lh = Math.round(logo.naturalHeight * 0.75);
    const lx = Math.round((W - lw) / 2);
    const ly = 170 + Math.round(lerp(120, 0, u));
    g.setTransform(1, 0, 0, 1, 0, 0);
    rect(g, lx - 72, ly - 42, lw + 144, lh + 84, C.ink);
    rect(g, lx - 66, ly - 36, lw + 132, lh + 72, 'rgba(26,32,72,0.97)');
    rect(g, lx - 66, ly - 36, lw + 132, 6, C.gold);
    g.imageSmoothingEnabled = false;
    g.drawImage(logo, lx, ly, lw, lh);
    if (s > 0.35) pixCentered(g, 'Free & open source', W / 2, 500, 11, C.gold, C.ink);
    if (s > 0.7) {
      pixCentered(g, 'codecritter.vercel.app', W / 2, 640, 10, C.cyan, C.ink);
      pixCentered(g, 'github.com/rsd-06/codecritter', W / 2, 740, 10, C.mint, C.ink);
    }
  },
};

const SCENES: SceneDef[] = [hook, overheat, agent, focus, stretch, more, stats, end];

/* ------------------------------------------------------------------ player ---- */

const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
document.body.append(canvas);
const out = canvas.getContext('2d')!;
out.imageSmoothingEnabled = false;
const snap = document.createElement('canvas');
snap.width = W;
snap.height = H;
const snapG = snap.getContext('2d')!;
let haveSnap = false;

const logo = new Image();
const logoReady = (async (): Promise<void> => {
  logo.src = logoUrl;
  await logo.decode();
})();

const FRAMES = Math.round(DURATION * FPS);
const startOf = (sc: SceneDef): number => sc.from * BEAT;
const endOf = (sc: SceneDef): number => sc.to * BEAT;
let frame = 0;
let curIdx = -1;
let rigs: Rig[] = [];

function enter(idx: number): void {
  const sc = SCENES[idx]!;
  curIdx = idx;
  rigs = sc.setup();
  const n = Math.round(sc.pre * FPS);
  const logged = events.length;
  for (let i = -n; i < 0; i++) {
    const s = i / FPS;
    absT = startOf(sc) + s;
    if (sc.noHeartbeat !== true) for (const r of rigs) if (every(0.5, s, s - DT)) input(r, { idleMs: 200 });
    sc.script(rigs, s, s - DT);
    // pre-roll cues must not leave sound events behind
    for (const r of rigs) advance(r);
  }
  // drop events logged during the pre-roll (negative scene time)
  events.length = logged;
  absT = startOf(sc);
  sfx('whoosh', idx === 0 ? 0 : 0.5);
}

function renderFrame(save: boolean): string {
  const t = frame / FPS;
  let idx = SCENES.findIndex((sc) => t >= startOf(sc) - 1e-9 && t < endOf(sc) - 1e-9);
  if (idx < 0) idx = SCENES.length - 1;
  if (idx !== curIdx) enter(idx);
  const sc = SCENES[idx]!;
  const s = t - startOf(sc);
  const prev = s - DT;
  absT = t;
  if (sc.noHeartbeat !== true) for (const r of rigs) if (every(0.5, s, prev)) input(r, { idleMs: 200 });
  sc.script(rigs, s, prev);
  for (const r of rigs) advance(r);

  const g = out;
  g.imageSmoothingEnabled = false;
  sc.back(g, rigs, s);
  for (const r of rigs) drawRig(g, r);
  logical(g);
  sc.front?.(g, rigs, s);
  g.setTransform(1, 0, 0, 1, 0, 0);

  // pixel dissolve from the previous scene's last frame
  const TR = 0.3;
  if (s < TR && haveSnap && idx > 0) {
    const u = s / TR;
    const B = 30;
    for (let by = 0; by < H; by += B) {
      for (let bx = 0; bx < W; bx += B) {
        const thr = 0.82 * (bx / W) + 0.18 * ((BAYER[(by / B) & 3]![(bx / B) & 3]! + 0.5) / 16);
        if (u < thr) g.drawImage(snap, bx, by, B, B, bx, by, B, B);
      }
    }
  }
  snapG.drawImage(canvas, 0, 0);
  haveSnap = true;
  frame++;
  return save ? canvas.toDataURL('image/png').slice('data:image/png;base64,'.length) : '';
}

const api = {
  meta: () => ({
    w: W,
    h: H,
    fps: FPS,
    frames: FRAMES,
    duration: DURATION,
    beat: BEAT,
    scenes: SCENES.map((sc) => ({ id: sc.id, from: startOf(sc), to: endOf(sc) })),
  }),
  ready: () => logoReady,
  next: (save = true) => renderFrame(save),
  events: () => events,
};
(window as unknown as { launch: typeof api }).launch = api;
