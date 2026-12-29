import { DEFAULT_PALETTES } from '@shared/defaults';
import type { CursorSample } from '@shared/types';
import { beforeAll, describe, expect, it } from 'vitest';
import { computeLook, type LookGeom } from '../behavior/look';
import { EXPRESSION_NAMES } from '../engine/expression';
import { peekPlacement } from '../engine/peek';
import {
  BOX_X,
  BOX_Y,
  STAGE_H,
  STAGE_W,
  defaultPoseState,
  type Character,
  type PawPose,
  type PoseName,
  type PoseState,
} from '../engine/types';
import { CHARACTER_IDS, CHARACTER_NAMES, createCharacter } from './index';

/* Minimal DOM canvas stand-in that counts painted pixels (kit draws via fillRect/drawImage only). */
class FakeCtx {
  fills = 0;
  fillStyle = '#000000';
  globalAlpha = 1;
  globalCompositeOperation = 'source-over';
  imageSmoothingEnabled = false;
  fillRect(): void {
    this.fills++;
  }
  clearRect(): void {}
  drawImage(): void {
    this.fills++;
  }
  putImageData(): void {}
  save(): void {}
  restore(): void {}
  translate(): void {}
  scale(): void {}
}
class FakeCanvas {
  width = 300;
  height = 150;
  getContext(): FakeCtx {
    return new FakeCtx();
  }
}

beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g['document'] ??= { createElement: () => new FakeCanvas() };
  g['ImageData'] ??= class {
    constructor(
      public data: Uint8ClampedArray,
      public width: number,
      public height: number,
    ) {}
  };
});

const POSES: PoseName[] = ['sit', 'crouch', 'pounce', 'sleep', 'stretch', 'alert'];
const PAWS: PawPose[] = ['down', 'knead-L', 'knead-R', 'up', 'hold-cup', 'hold-paper', 'chin', 'wave', 'side-L', 'side-R', 'roll', 'toes'];
const pose = (o: Partial<PoseState> = {}): PoseState => ({ ...defaultPoseState(), ...o });
const make = (id: (typeof CHARACTER_IDS)[number]): Character => createCharacter(id, DEFAULT_PALETTES[id]);

describe('character registry', () => {
  it('lists every character with names and default palettes', () => {
    expect([...CHARACTER_IDS]).toEqual(['cat', 'dog', 'owl', 'frog', 'count', 'stitch', 'yoda']);
    for (const id of CHARACTER_IDS) {
      expect(CHARACTER_NAMES[id].length).toBeGreaterThan(2);
      expect(make(id).id).toBe(id);
    }
  });
});

describe.each([...CHARACTER_IDS])('%s', (id) => {
  it('has sane metrics (head top, peek depth reaches below the eyes, shadow)', () => {
    const c = make(id);
    const a = c.anchors(pose());
    expect(c.metrics.top).toBeGreaterThan(4);
    expect(c.metrics.top).toBeLessThan(a.eyes[0].y);
    expect(c.metrics.top + c.metrics.peekDepth).toBeGreaterThan(a.eyes[0].y + a.eyeR);
    expect(c.metrics.shadowW).toBeGreaterThan(6);
  });

  it('anchors stay inside the box for every pose and squash, eyes symmetric', () => {
    const c = make(id);
    for (const p of POSES)
      for (const sq of [0.9, 1, 1.1]) {
        const a = c.anchors(pose({ pose: p, squashY: sq, squashX: 2 - sq }));
        expect(a.headTop).toBeGreaterThanOrEqual(0);
        expect(a.headTop).toBeLessThan(a.eyes[0].y);
        for (const e of a.eyes) {
          expect(e.x).toBeGreaterThan(0);
          expect(e.x).toBeLessThan(64);
          expect(e.y).toBeLessThan(62);
        }
        expect(a.eyes[0].x).toBeLessThan(a.eyes[1].x);
        expect(Math.abs(a.eyes[0].x + a.eyes[1].x - 2 * a.head.x)).toBeLessThan(1.5);
        expect(a.eyeR).toBeGreaterThan(1.5);
      }
  });

  it('draws every expression, pose, paw pose and prop (with look extremes)', () => {
    const c = make(id);
    const ctx = new FakeCtx();
    const draw = (o: Partial<PoseState>, t = 0): void =>
      c.draw(ctx as unknown as CanvasRenderingContext2D, pose(o), t);
    for (const e of EXPRESSION_NAMES)
      for (const [lx, ly, conv] of [
        [0, 0, 0],
        [-1, -1, 0],
        [1, 1, 0],
        [0, 0, 1],
      ] as const)
        draw({ expression: e, eyes: { open: 1, lookX: lx, lookY: ly, conv } }, 0.3);
    for (const p of POSES) draw({ pose: p });
    for (const w of PAWS) draw({ paws: w }, 0.6);
    for (const w of ['knead-L', 'knead-R'] as const) draw({ paws: w, prop: 'keys' });
    for (const prop of ['cup', 'paper', 'laptop', 'cane', 'note'] as const) draw({ prop, propProgress: 0.7 });
    for (const edge of ['left', 'right', 'bottom'] as const) draw({ peek: 1, peekEdge: edge, expression: 'sneaky' });
    draw({ offsetY: -8, pose: 'pounce', expression: 'excited' }, 0.2);
    draw({ tint: { color: '#ff3b30', amount: 0.3 }, expression: 'stressed' });
    expect(ctx.fills).toBeGreaterThan(90); // one blit per draw, no throws
  });

  it('a full pull stays on the stage, with the feet in place and the face in shape', () => {
    const c = make(id);
    const rest = c.anchors(pose());
    const long = c.anchors(pose({ pull: 2.2 }));
    expect(BOX_Y + long.headTop).toBeGreaterThanOrEqual(0);
    expect(rest.headTop - long.headTop).toBeGreaterThan(35);
    const face = (a: typeof rest): number => a.eyes[0].y - a.headTop;
    expect(face(long) / face(rest)).toBeLessThan(1.5);
  });

  it('touch timing is a positive delay or Infinity (never 0 / NaN)', () => {
    const c = make(id);
    for (const e of EXPRESSION_NAMES)
      for (const t of [0, 0.37, 5.5, 8.9]) {
        for (const o of [{}, { offsetY: -6 }, { pose: 'sleep' as const }]) {
          const d = c.nextChange?.(pose({ expression: e, ...o }), t) ?? Infinity;
          expect(Number.isNaN(d)).toBe(false);
          expect(d).toBeGreaterThan(0);
        }
      }
  });

  it('eye tracking: cursor over the left eye centres that pupil and the right eye converges', () => {
    const a = make(id).anchors(pose());
    const L = { x: BOX_X + a.eyes[0].x, y: BOX_Y + a.eyes[0].y };
    const R = { x: BOX_X + a.eyes[1].x, y: BOX_Y + a.eyes[1].y };
    const g: LookGeom = { l: L, r: R, radius: a.eyeR, rot: 0 };
    const at = (lx: number, ly: number): CursorSample => ({
      x: 1000 + lx * 2,
      y: 600 + ly * 2,
      winX: 1000,
      winY: 600,
      winW: STAGE_W * 2,
      winH: STAGE_H * 2,
    });
    const r = computeLook(at(L.x, L.y), g);
    expect(Math.abs(r.x + r.conv)).toBeLessThan(0.25);
    expect(r.x - r.conv).toBeLessThan(-0.6);
    const far = computeLook(at(L.x + 400, L.y), g);
    expect(far.x).toBeGreaterThan(0.95);
  });

  it('peek keeps the eyes inside the visible band on every edge', () => {
    const c = make(id);
    const pl = peekPlacement('bottom', 1, { top: c.metrics.top, depth: c.metrics.peekDepth });
    const a = c.anchors(pose());
    const eyeStageY = BOX_Y + pl.y + a.eyes[0].y;
    expect(eyeStageY).toBeLessThan(Math.round(STAGE_H * 0.6));
    expect(BOX_Y + pl.y + c.metrics.top).toBeGreaterThan(0);
  });
});
