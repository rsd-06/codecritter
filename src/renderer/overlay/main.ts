// Overlay app entry. All Electron access goes through bridge.ts so this runs in a plain browser too.
import { DEFAULT_SETTINGS } from '@shared/defaults';
import type { CursorSample, OverlayBridge, Settings } from '@shared/types';
import { getBridge } from './bridge';
import { isTauriRuntime } from '../tauri-bridge';
import { createCharacter } from './characters';
import { OverlayDriver } from './behavior/driver';
import { HoverGate } from './behavior/hover';
import { FocusUi } from './engine/focusUi';
import { Scheduler } from './engine/scheduler';
import { SoundEngine } from './engine/sound';
import { pullFor } from './engine/pull';
import type { SoundName } from './engine/soundPlan';
import { Stage } from './engine/stage';
import { STAGE_W } from './engine/types';

export interface OverlayHandle {
  stage: Stage;
  driver: OverlayDriver;
  scheduler: Scheduler;
  sound: SoundEngine;
  /** Re-apply settings (also called for bridge settings events). */
  applySettings(s: Settings): void;
  destroy(): void;
}

export function startOverlay(
  bridge: OverlayBridge = getBridge(),
  opts: { canvas?: HTMLCanvasElement; settings?: Settings } = {},
): OverlayHandle {
  const canvas =
    opts.canvas ??
    (document.getElementById('stage') instanceof HTMLCanvasElement
      ? (document.getElementById('stage') as HTMLCanvasElement)
      : document.body.appendChild(document.createElement('canvas')));

  const initial = opts.settings ?? DEFAULT_SETTINGS;
  const stage = new Stage(canvas, createCharacter(initial.character, initial.palettes[initial.character]), initial.scale);
  const sound = new SoundEngine();
  const driver = new OverlayDriver(stage, sound);
  const scheduler = new Scheduler(driver);
  driver.setWake(() => scheduler.wake());
  // Focus Guard: buttons / countdown panel on the stage, actions go back to the shell
  const focusUi = new FocusUi();
  stage.overlay = focusUi;
  driver.brain.focus.attach(focusUi, (a) => bridge.focusAction?.(a));

  const tauriHitTest = isTauriRuntime();
  let current: Settings = initial;
  const paletteKey = (s: Settings): string => `${s.character}|${JSON.stringify(s.palettes[s.character])}`;
  let lastKey = paletteKey(initial);

  const applySettings = (s: Settings): void => {
    const prev = current;
    current = s;
    const key = paletteKey(s);
    if (s.character !== prev.character) {
      stage.setCharacter(createCharacter(s.character, s.palettes[s.character]));
    } else if (key !== lastKey) {
      stage.char.setPalette(s.palettes[s.character]); // recompiles cached sprites
    }
    lastKey = key;
    // in the app the window size is the truth (it animates through whole scales); see onResize
    if (!tauriHitTest && s.scale !== prev.scale) stage.setScale(s.scale);
    canvas.style.opacity = String(s.opacity);
    sound.configure({
      enabled: s.sound.enabled,
      volume: s.sound.volume,
      character: s.character,
      categories: s.sound.categories,
      dnd: s.dnd,
    });
    driver.applySettings(s);
  };
  applySettings(initial);

  let peeking = false; // peeking: a click brings it back, and it must not be dragged off its edge
  const offs = [
    bridge.onSettings(applySettings),
    bridge.onCursor((c) => {
      driver.handleCursor(c);
      if (tauriHitTest) hitTestFromCursor(c);
    }),
    bridge.onInput((i) => driver.handleInput(i)),
    bridge.onFocus?.((e) => driver.brain.handleFocus(e)) ?? ((): void => undefined),
    bridge.onAgent((e) => driver.handleAgent(e)),
    bridge.onReminder((r) => driver.handleReminder(r)),
    bridge.onPomodoro((p) => driver.handlePomodoro(p)),
    bridge.onMotion((m) => driver.handleMotion(m)),
    bridge.onTakeover((phase) => {
      gate.invalidate();
      driver.handleTakeover(phase);
    }),
    bridge.onPeek((p) => {
      gate.invalidate();
      peeking = p;
      sound.configure({ peeking: p });
      driver.handlePeek(p);
    }),
  ];
  void bridge.getSettings().then((s) => applySettings(s)).catch(() => undefined);

  // ---- hit-test driven click-through + drag with mochi squash
  let dragging = false;
  let lowest = 0; // playground only: the shell works the pull out itself
  const gate = new HoverGate();
  let last = { x: 0, y: 0 };

  // Tauri: set_ignore_cursor_events(true) swallows pointer moves, so hover is derived from
  // CursorSample (physical screen px + overlay bounds) instead of DOM events. DOM events still
  // work while the window is interactive (drag, right-click, petting).
  const hitTestFromCursor = (c: CursorSample): void => {
    if (dragging || c.winW <= 0 || c.winH <= 0) return;
    const cx = ((c.x - c.winX) * window.innerWidth) / c.winW;
    const cy = ((c.y - c.winY) * window.innerHeight) / c.winH;
    setOver(stage.hitTest(cx, cy));
    hoverFocus(cx, cy);
  };
  const hoverFocus = (clientX: number, clientY: number): void => {
    const p = stage.stagePoint(clientX, clientY);
    if (focusUi.hover(p.x, p.y)) scheduler.wake();
  };

  // the gate re-asserts the state now and then: the shell can reset click-through on its own
  const setOver = (v: boolean): void => {
    const send = gate.update(v, performance.now() / 1000);
    if (send !== null) bridge.setInteractive(send);
  };
  const onMove = (e: PointerEvent): void => {
    if (dragging) {
      const dx = e.screenX - last.x;
      const dy = e.screenY - last.y;
      last = { x: e.screenX, y: e.screenY };
      if (dx || dy) {
        driver.dragMove(dx, dy); // shake detection only: the shell moves the window itself
        if (!tauriHitTest) {
          bridge.dragMove(dx, dy);
          lowest = Math.max(lowest, e.screenY);
          driver.handleMotion({ vx: 0, vy: 0, moving: true, pull: pullFor((lowest - e.screenY) / stage.scale) });
        }
      }
      return;
    }
    setOver(stage.hitTest(e.clientX, e.clientY));
    hoverFocus(e.clientX, e.clientY);
  };
  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !stage.hitTest(e.clientX, e.clientY)) return;
    const sp = stage.stagePoint(e.clientX, e.clientY);
    const pressed = focusUi.press(sp.x, sp.y);
    if (pressed) {
      driver.brain.focus.press(pressed); // a Focus Guard button: never starts a drag
      return;
    }
    driver.acknowledge(); // clicking the critter (or its bubble) acknowledges a repeating reminder
    if (peeking) {
      bridge.peekEnd();
      return;
    }
    if (!current.reactions.drag || driver.brain.takeover !== null) return;
    dragging = true;
    last = { x: e.screenX, y: e.screenY };
    lowest = e.screenY;
    canvas.setPointerCapture(e.pointerId);
    bridge.dragStart();
    driver.dragStart();
  };
  const onUp = (e: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    bridge.dragEnd();
    driver.dragEnd();
    if (!tauriHitTest) driver.handleMotion({ vx: 0, vy: 0, moving: false, land: 0.6 }); // playground: no shell
    setOver(stage.hitTest(e.clientX, e.clientY));
  };
  const onLeave = (): void => {
    if (!dragging) setOver(false);
  };
  const onContext = (e: MouseEvent): void => {
    e.preventDefault();
    if (stage.hitTest(e.clientX, e.clientY)) {
      driver.acknowledge();
      bridge.showContextMenu();
    }
  };
  // Window resized by the shell (scale change, stretch takeover): re-lay the canvas out at the new whole
  // scale and redraw in the same task, so no frame shows a cleared or mis-sized canvas.
  const onResize = (): void => {
    if (!tauriHitTest) return;
    const s = Math.max(1, Math.round(window.innerWidth / STAGE_W));
    if (s !== stage.scale) {
      stage.setScale(s);
      scheduler.renderNow();
    }
  };
  const onVisibility = (): void => gate.invalidate();
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  driver.brain.onTakeoverEnd = () => bridge.takeoverEnd();
  document.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  document.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('contextmenu', onContext);

  scheduler.start();

  // Diagnostics for live verification (CDP): AudioContext state and sound counters. Counts only.
  (globalThis as { __critter?: unknown }).__critter = {
    audioState: (): string => sound.audioState,
    peak: (): number => sound.peak(),
    stats: (): unknown => ({ ...sound.stats }),
    play: (name: SoundName, force = true): boolean => sound.play(name, { force }),
    state: (): unknown => driver.debug(),
  };

  return {
    stage,
    driver,
    scheduler,
    sound,
    applySettings,
    destroy() {
      scheduler.stop();
      sound.dispose();
      offs.forEach((off) => off());
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      document.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('contextmenu', onContext);
    },
  };
}

// Only auto-start inside the real overlay window (the playground calls startOverlay itself).
if (typeof window !== 'undefined' && isTauriRuntime()) {
  startOverlay(getBridge());
}
