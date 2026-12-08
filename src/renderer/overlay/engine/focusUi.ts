// Focus Guard's on-stage widgets, drawn with the pixel font above the critter's head:
//  - two buttons ("Back to work" / "5 more minutes"), shown after the critter is clicked or petted,
//  - the close-tab countdown panel ("Closing tab in 7" + a bar + "click me to stop").
// Pure drawing + hit regions (stage px); no DOM. The Stage asks `draw` / `hit`, main.ts asks `press` / `hover`.
import type { FocusAction } from '@shared/focus';
import { drawText, textWidth } from './font';
import { STAGE_W } from './types';

const INK = '#2a2540';
const PAPER = '#fffdf4';
const BTN_H = 11;
const PAD = 3;

export type FocusUiView =
  | { kind: 'buttons'; back: string; snooze: string }
  | { kind: 'countdown'; title: string; hint: string; progress: number };

/** What a Stage may host on top of the character. */
export interface StageOverlay {
  /** (ax, ay) = bottom-centre anchor just above the character's head, like a bubble tail. */
  draw(ctx: CanvasRenderingContext2D, ax: number, ay: number): void;
  hit(x: number, y: number): boolean;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const inside = (b: Box, x: number, y: number): boolean => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

export class FocusUi implements StageOverlay {
  view: FocusUiView | null = null;
  private panel: Box | null = null;
  private buttons: { id: FocusAction; box: Box; label: string; tint: string }[] = [];
  private hovered: FocusAction | null = null;

  get visible(): boolean {
    return this.view !== null;
  }

  draw(ctx: CanvasRenderingContext2D, ax: number, ay: number): void {
    const v = this.view;
    if (!v) {
      this.panel = null;
      this.buttons = [];
      return;
    }
    if (v.kind === 'buttons') this.drawButtons(ctx, v, ax, ay);
    else this.drawCountdown(ctx, v, ax, ay);
  }

  private frame(ctx: CanvasRenderingContext2D, b: Box): void {
    ctx.fillStyle = INK;
    ctx.fillRect(b.x + 1, b.y, b.w - 2, 1);
    ctx.fillRect(b.x + 1, b.y + b.h - 1, b.w - 2, 1);
    ctx.fillRect(b.x, b.y + 1, 1, b.h - 2);
    ctx.fillRect(b.x + b.w - 1, b.y + 1, 1, b.h - 2);
    ctx.fillStyle = PAPER;
    ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  }

  private place(w: number, h: number, ax: number, ay: number): Box {
    const x = Math.max(2, Math.min(STAGE_W - 2 - w, Math.round(ax - w / 2)));
    const y = Math.max(1, Math.round(ay - h - 2));
    return { x, y, w, h };
  }

  private drawButtons(ctx: CanvasRenderingContext2D, v: Extract<FocusUiView, { kind: 'buttons' }>, ax: number, ay: number): void {
    const bw = Math.max(textWidth(v.back), textWidth(v.snooze)) + 8;
    const w = bw + PAD * 2;
    const h = BTN_H * 2 + 2 + PAD * 2;
    const p = this.place(w, h, ax, ay);
    this.panel = p;
    this.frame(ctx, p);
    const rows: { id: FocusAction; label: string; tint: string; hot: string }[] = [
      { id: 'back', label: v.back, tint: '#cfeec4', hot: '#9fdc8c' },
      { id: 'snooze', label: v.snooze, tint: '#ffe2a8', hot: '#ffc96a' },
    ];
    this.buttons = rows.map((r, i) => {
      const box = { x: p.x + PAD, y: p.y + PAD + i * (BTN_H + 2), w: bw, h: BTN_H };
      ctx.fillStyle = INK;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = this.hovered === r.id ? r.hot : r.tint;
      ctx.fillRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2);
      drawText(ctx, r.label, box.x + Math.round((box.w - textWidth(r.label)) / 2), box.y + 3, INK);
      return { id: r.id, box, label: r.label, tint: r.tint };
    });
  }

  private drawCountdown(ctx: CanvasRenderingContext2D, v: Extract<FocusUiView, { kind: 'countdown' }>, ax: number, ay: number): void {
    this.buttons = [];
    const w = Math.max(textWidth(v.title), textWidth(v.hint)) + 10;
    const h = 8 + 2 + 3 + 3 + 7 + 2;
    const p = this.place(w, h, ax, ay);
    this.panel = p;
    this.frame(ctx, p);
    drawText(ctx, v.title, p.x + Math.round((w - textWidth(v.title)) / 2), p.y + 3, '#b3261e');
    const bx = p.x + 4;
    const bwid = w - 8;
    ctx.fillStyle = '#e6dfc8';
    ctx.fillRect(bx, p.y + 12, bwid, 3);
    ctx.fillStyle = '#e0485c';
    ctx.fillRect(bx, p.y + 12, Math.round(bwid * Math.max(0, Math.min(1, v.progress))), 3);
    drawText(ctx, v.hint, p.x + Math.round((w - textWidth(v.hint)) / 2), p.y + 17, INK);
  }

  /** Over the panel (so the click-through window stays interactive and the click lands on it). */
  hit(x: number, y: number): boolean {
    return this.view !== null && this.panel !== null && inside(this.panel, x, y);
  }

  /** Button under (x, y) in stage px, if any. */
  buttonAt(x: number, y: number): FocusAction | null {
    if (this.view?.kind !== 'buttons') return null;
    return this.buttons.find((b) => inside(b.box, x, y))?.id ?? null;
  }

  /** Pointer moved: returns true when the highlighted button changed (a redraw is due). */
  hover(x: number, y: number): boolean {
    const id = this.buttonAt(x, y);
    if (id === this.hovered) return false;
    this.hovered = id;
    return true;
  }

  /** Click: the button pressed, or 'cancel' when the countdown panel was clicked, else null. */
  press(x: number, y: number): FocusAction | null {
    if (this.view?.kind === 'countdown') return this.hit(x, y) ? 'cancel' : null;
    return this.buttonAt(x, y);
  }
}
