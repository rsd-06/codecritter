// The coach panel of the stretch break: the move's name, the seconds left, and one bar per move.
// Pure drawing in stage px, pinned to the top of the stage so the critter has room to reach up.
import { drawText, textWidth } from './font';
import { STAGE_W } from './types';

export interface StretchView {
  label: string;
  /** seconds left in this move */
  left: number;
  /** current move and how far through it (0..1) */
  index: number;
  u: number;
  count: number;
}

const INK = '#2a2540';
const PAPER = '#fffdf4';
const DONE = '#4fbf7a';
const TODO = '#e0d9c4';
const W = 104;
const H = 19;

export function drawStretch(g: CanvasRenderingContext2D, v: StretchView): void {
  const x = Math.round((STAGE_W - W) / 2);
  const y = 1;
  g.fillStyle = INK;
  g.fillRect(x + 1, y, W - 2, H);
  g.fillRect(x, y + 1, W, H - 2);
  g.fillStyle = PAPER;
  g.fillRect(x + 1, y + 1, W - 2, H - 2);
  drawText(g, v.label, x + 5, y + 4, INK);
  const n = String(v.left);
  const nw = Math.max(9, textWidth(n) + 4);
  g.fillStyle = INK;
  g.fillRect(x + W - 4 - nw, y + 3, nw, 8);
  drawText(g, n, x + W - 4 - nw + Math.round((nw - textWidth(n)) / 2), y + 4, PAPER);
  const inner = W - 10;
  const seg = Math.floor((inner - (v.count - 1) * 2) / v.count);
  for (let k = 0; k < v.count; k++) {
    const sx = x + 5 + k * (seg + 2);
    g.fillStyle = TODO;
    g.fillRect(sx, y + 14, seg, 2);
    const f = k < v.index ? 1 : k === v.index ? v.u : 0;
    g.fillStyle = DONE;
    if (f > 0) g.fillRect(sx, y + 14, Math.max(1, Math.round(seg * f)), 2);
  }
}
