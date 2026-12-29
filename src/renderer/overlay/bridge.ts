// Real bridge (Tauri) or a MockBridge for the browser playground.
import { DEFAULT_SETTINGS } from '@shared/defaults';
import type { FocusAction, FocusEvent } from '@shared/focus';
import type {
  AgentEvent,
  CursorSample,
  InputSample,
  MotionSample,
  OverlayBridge,
  PomodoroState,
  ReminderEvent,
  Settings,
  TakeoverPhase,
} from '@shared/types';
import { TauriBridge, isTauriRuntime } from '../tauri-bridge';

type Handler<T> = (v: T) => void;

export interface MockLog {
  interactive: boolean[];
  dragStart: number;
  dragMoves: [number, number][];
  dragEnd: number;
  openSettings: number;
  contextMenu: number;
  takeoverEnd: number;
  peekEnd: number;
  focusActions: FocusAction[];
}

/** EventTarget-based fake of the Tauri bridge with emit helpers for the playground / tests. */
export class MockBridge implements OverlayBridge {
  private bus = new EventTarget();
  settings: Settings = structuredClone(DEFAULT_SETTINGS);
  readonly log: MockLog = {
    interactive: [],
    dragStart: 0,
    dragMoves: [],
    dragEnd: 0,
    openSettings: 0,
    contextMenu: 0,
    takeoverEnd: 0,
    peekEnd: 0,
    focusActions: [],
  };
  /** hooks so the playground can move its fake overlay window */
  onDragMove: ((dx: number, dy: number) => void) | null = null;
  onInteractive: ((on: boolean) => void) | null = null;

  private on<T>(type: string, cb: Handler<T>): () => void {
    const h = (e: Event) => cb((e as CustomEvent<T>).detail);
    this.bus.addEventListener(type, h);
    return () => this.bus.removeEventListener(type, h);
  }
  private emit<T>(type: string, detail: T): void {
    this.bus.dispatchEvent(new CustomEvent(type, { detail }));
  }

  onInput = (cb: Handler<InputSample>) => this.on('input', cb);
  onCursor = (cb: Handler<CursorSample>) => this.on('cursor', cb);
  onAgent = (cb: Handler<AgentEvent>) => this.on('agent', cb);
  onReminder = (cb: Handler<ReminderEvent>) => this.on('reminder', cb);
  onPomodoro = (cb: Handler<PomodoroState>) => this.on('pomodoro', cb);
  onSettings = (cb: Handler<Settings>) => this.on('settings', cb);
  onPeek = (cb: Handler<boolean>) => this.on('peek', cb);
  onMotion = (cb: Handler<MotionSample>) => this.on('motion', cb);
  onTakeover = (cb: Handler<TakeoverPhase>) => this.on('takeover', cb);
  onFocus = (cb: Handler<FocusEvent>) => this.on('focus', cb);
  /** playground / tests: what to do when a Focus Guard button is pressed (stands in for the shell) */
  onFocusAction: ((a: FocusAction) => void) | null = null;
  focusAction = (a: FocusAction): void => {
    this.log.focusActions.push(a);
    this.onFocusAction?.(a);
  };

  getSettings = (): Promise<Settings> => Promise.resolve(structuredClone(this.settings));
  setInteractive = (on: boolean): void => {
    this.log.interactive.push(on);
    if (this.log.interactive.length > 50) this.log.interactive.shift();
    this.onInteractive?.(on);
  };
  dragStart = (): void => {
    this.log.dragStart++;
    this.log.dragMoves = [];
  };
  dragMove = (dx: number, dy: number): void => {
    this.log.dragMoves.push([dx, dy]);
    if (this.log.dragMoves.length > 200) this.log.dragMoves.shift();
    this.onDragMove?.(dx, dy);
  };
  dragEnd = (): void => {
    this.log.dragEnd++;
  };
  openSettings = (): void => {
    this.log.openSettings++;
  };
  showContextMenu = (): void => {
    this.log.contextMenu++;
  };
  peekEnd = (): void => {
    this.log.peekEnd++;
    this.emitPeek(false);
  };
  takeoverEnd = (): void => {
    this.log.takeoverEnd++;
    this.emitTakeover('return');
    setTimeout(() => this.emitTakeover('home'), 400);
  };

  // ---- emit helpers
  emitInput(s: Partial<InputSample> = {}): void {
    this.emit<InputSample>('input', {
      keysPerSec: 0,
      keyBurst: false,
      scrollDelta: 0,
      mouseSpeed: 0,
      clicksPerSec: 0,
      idleMs: 0,
      ...s,
    });
  }
  emitCursor(s: Partial<CursorSample> & { x: number; y: number }): void {
    this.emit<CursorSample>('cursor', { winX: 0, winY: 0, winW: 256, winH: 224, ...s });
  }
  emitAgent(e: Partial<AgentEvent> & { type: AgentEvent['type'] }): void {
    this.emit<AgentEvent>('agent', { agent: 'claude-code', ts: Date.now(), ...e });
  }
  emitReminder(e: Partial<ReminderEvent> & { kind: ReminderEvent['kind'] }): void {
    this.emit<ReminderEvent>('reminder', { text: '', durationMs: 6000, ...e });
  }
  emitPomodoro(s: Partial<PomodoroState>): void {
    this.emit<PomodoroState>('pomodoro', {
      phase: 'idle',
      endsAt: null,
      cycle: 0,
      paused: false,
      remainingMs: 0,
      ...s,
    });
  }
  emitFocus(e: FocusEvent): void {
    this.emit<FocusEvent>('focus', e);
  }
  emitPeek(on: boolean): void {
    this.emit('peek', on);
  }
  emitMotion(m: MotionSample): void {
    this.emit('motion', m);
  }
  emitTakeover(phase: TakeoverPhase): void {
    this.emit('takeover', phase);
  }
  /** Merge a patch into the mock settings and broadcast. */
  emitSettings(patch: Partial<Settings> = {}): Settings {
    this.settings = { ...this.settings, ...patch };
    this.emit<Settings>('settings', structuredClone(this.settings));
    return this.settings;
  }
}

export type AnyBridge = OverlayBridge & { mock?: MockBridge };

export function getBridge(): AnyBridge {
  if (isTauriRuntime()) return new TauriBridge();
  const m = new MockBridge();
  return Object.assign(m, { mock: m });
}
