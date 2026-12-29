import type { FocusAction, FocusEvent, FocusSettings, FocusToday } from './focus';

export type CharacterId = 'stitch' | 'yoda' | 'cat' | 'dog' | 'owl' | 'frog' | 'count';
export type AgentId =
  | 'claude-code'
  | 'codex'
  | 'cursor'
  | 'gemini'
  | 'antigravity'
  | 'kiro'
  | 'copilot'
  | 'opencode'
  | 'devin'
  | 'generic';
export type AgentEventType = 'thinking' | 'tool' | 'done' | 'error' | 'attention' | 'idle';
export interface AgentEvent {
  agent: AgentId;
  type: AgentEventType;
  session?: string;
  message?: string;
  cwd?: string;
  ts: number;
}

/** Sound groups with their own toggle in Settings > General. */
export type SoundCategory = 'typing' | 'agents' | 'reminders' | 'pomodoro' | 'other';

export interface InputSample {
  // emitted ~10 Hz by main, aggregated
  keysPerSec: number;
  keyBurst: boolean; // keyBurst=true if any key in last 150ms
  scrollDelta: number; // sum of wheel rotation since last sample (+down)
  mouseSpeed: number; // px/s, global
  clicksPerSec: number; // mouse button presses in the last second (a count; never which button)
  idleMs: number; // ms since last any input
}
export interface CursorSample {
  x: number;
  y: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
} // screen coords + overlay bounds

/**
 * Window motion while the shell moves the overlay (drag follow, release settle). Velocities are in
 * logical stage px/s. `moving` false = the window has stopped; `land` (0..1 impact) = it just came
 * to rest after a drag. `pull` (only while held) = how long the critter is pulled, 1 = not at all.
 */
export interface MotionSample {
  vx: number;
  vy: number;
  moving: boolean;
  land?: number;
  pull?: number;
}

/**
 * Stretch-reminder takeover, driven by the shell: `travel` (window moving to the screen centre and
 * growing), `arrived`, `return` (shrinking back after `takeoverEnd()`), `home` (back in its spot).
 */
export type TakeoverPhase = 'travel' | 'arrived' | 'return' | 'home';

export type ReminderKind =
  'stretch' | 'water' | 'message' | 'pomodoro-focus' | 'pomodoro-break' | 'pomodoro-done' | 'updated';
export interface ReminderEvent {
  kind: ReminderKind;
  text: string;
  durationMs: number;
}

export interface Palette {
  outline: string;
  body: string;
  bodyShade: string;
  belly: string;
  earInner: string;
  eye: string;
  pupil: string;
  accent: string;
}
export interface CustomMessage {
  id: string;
  time: string /*HH:MM*/;
  text: string;
  repeat: 'once' | 'daily' | 'weekdays';
  enabled: boolean;
}

export interface Settings {
  version: 2;
  character: CharacterId;
  userName: string;
  palettes: Record<CharacterId, Palette>;
  scale: 1 | 2 | 3 | 4;
  opacity: number;
  position: { displayId: number; x: number; y: number } | null;
  sound: { enabled: boolean; volume: number; categories: Record<SoundCategory, boolean> };
  reactions: {
    eyeFollow: boolean;
    hunt: boolean;
    purr: boolean;
    knead: boolean;
    overheat: boolean;
    paper: boolean;
    drag: boolean;
    sleep: boolean;
  };
  overheatKps: number; // default 8 keys/sec sustained 3 s
  reminders: {
    stretch: { enabled: boolean; everyMin: number };
    water: { enabled: boolean; everyMin: number };
  };
  pomodoro: {
    focusMin: number;
    breakMin: number;
    longBreakMin: number;
    cyclesBeforeLong: number;
  };
  messages: CustomMessage[];
  pinnedNote: string;
  dnd: { enabled: boolean; from: string; to: string };
  peek: { auto: boolean; edge: 'left' | 'right' | 'bottom' };
  agents: { enabled: boolean; port: number; token: string };
  autostart: boolean;
  /** No window travel (stretch takeover plays in place, window moves are instant). */
  reducedMotion: boolean;
  updates: { auto: boolean };
  syncFolder: string | null;
  /** Focus Guard (opt-in; the one feature that reads window titles, in memory only). See shared/focus.ts. */
  focus: FocusSettings;
  /** UI language: "system" (follow the OS) or a locale code from src/renderer/i18n/locales (e.g. "de", "pt-BR"). */
  language: string;
}
export interface PomodoroState {
  phase: 'idle' | 'focus' | 'break' | 'longBreak';
  endsAt: number | null;
  cycle: number;
  paused: boolean;
  remainingMs: number;
}

// Overlay bridge (TauriBridge / MockBridge)
export interface OverlayBridge {
  onInput(cb: (s: InputSample) => void): () => void;
  onCursor(cb: (s: CursorSample) => void): () => void;
  onAgent(cb: (e: AgentEvent) => void): () => void;
  onReminder(cb: (e: ReminderEvent) => void): () => void;
  onPomodoro(cb: (s: PomodoroState) => void): () => void;
  onSettings(cb: (s: Settings) => void): () => void;
  onPeek(cb: (peeking: boolean) => void): () => void;
  onMotion(cb: (m: MotionSample) => void): () => void;
  onTakeover(cb: (phase: TakeoverPhase) => void): () => void;
  /** The stretch routine is over (acknowledged or timed out): shrink and go home. */
  takeoverEnd(): void;
  /** The peeking critter was clicked: slide back to its usual spot. */
  peekEnd(): void;
  /** Focus Guard events from the shell (category + counters only). Absent in older mocks. */
  onFocus?(cb: (e: FocusEvent) => void): () => void;
  /** The user pressed a Focus Guard button on the critter. */
  focusAction?(a: FocusAction): void;
  getSettings(): Promise<Settings>;
  setInteractive(on: boolean): void;
  dragStart(): void;
  dragMove(dx: number, dy: number): void;
  dragEnd(): void;
  openSettings(): void;
  showContextMenu(): void;
}
export interface UpdateInfo {
  available: boolean;
  version?: string;
  notes?: string;
}
export interface UpdateStatus {
  currentVersion: string;
  /** Epoch ms of the last completed check, null if none yet this session. */
  lastCheckedAt: number | null;
  available: boolean;
  version?: string;
  /** The update is downloaded and waits for a quiet moment (or quit) to install. */
  downloaded: boolean;
  /**
   * This install cannot replace itself in place (Linux .deb / .rpm / distro packages are owned by the
   * package manager). `install_update` then only opens the releases page, so the UI must not promise an
   * in-app install. Optional: absent means the platform self-updates (Windows, macOS, Linux AppImage).
   */
  manualInstall?: boolean;
  /** Installing needs an OS permission prompt (Windows per-machine install), so it waits for quit or the button. */
  needsPermission?: boolean;
  /**
   * Releases page this build consumes (single source of truth: `updater::RELEASES_PAGE`, which must
   * match `plugins.updater.endpoints`). A build made from a fork consumes the *upstream* project's
   * releases, so applying an update replaces the running binary with that project's build. The UI
   * states this rather than implying the update is a rebuild of this copy.
   */
  source?: string;
  /** Last check failed (offline, no release, ...). */
  error?: string;
}
// Settings bridge (TauriBridge / mock)
export interface SettingsBridge {
  get(): Promise<Settings>;
  set(patch: Partial<Settings>): Promise<Settings>;
  /** Settings changed elsewhere (tray, sync folder, import, a 'once' message disabling itself). Optional: the mock has none. */
  onSettings?(cb: (s: Settings) => void): () => void;
  pomodoro(cmd: 'start' | 'pause' | 'resume' | 'skip' | 'stop'): Promise<PomodoroState>;
  /** Current pomodoro state (for tray-started sessions). */
  pomodoroState(): Promise<PomodoroState>;
  /** Subscribe to pomodoro state pushes; returns an unsubscribe function. */
  onPomodoro(cb: (s: PomodoroState) => void): () => void;
  agentStatus(): Promise<Record<string, { installed: boolean; path: string }>>;
  installAgent(id: AgentId): Promise<{ ok: boolean; message: string }>;
  uninstallAgent(id: AgentId): Promise<{ ok: boolean; message: string }>;
  testEvent(type: AgentEventType): Promise<void>;
  testReminder(kind: ReminderKind): Promise<void>;
  exportSettings(): Promise<string | null>;
  importSettings(): Promise<boolean>;
  checkUpdate(): Promise<UpdateInfo>;
  /** Download (if needed), install and relaunch. */
  installUpdate(): Promise<void>;
  updateStatus(): Promise<UpdateStatus>;
  /** Whether the OS lets us observe global input (macOS Input Monitoring). Absent in the mock/playground. */
  inputAccess?(): Promise<InputAccess>;
  /** Open the OS pane where that access is granted. */
  openInputAccess?(): Promise<void>;
  onInputAccess?(cb: (s: InputAccess) => void): () => void;
  /** Focus Guard: today's per-category minutes and counters (local only). */
  focusToday?(): Promise<FocusToday>;
  /** Pause (true, one hour) or resume (false) Focus Guard; returns the epoch ms it stays paused until, or null. */
  focusPause?(on: boolean): Promise<number | null>;
  /** What the shell can see on this OS (macOS: whether window titles are readable). */
  focusCaps?(): Promise<FocusCaps>;
}

export interface FocusCaps {
  /** Window titles can be read (always true on Windows / Linux X11; macOS needs Accessibility). */
  titles: boolean;
  /** Sending the close-tab shortcut is possible. */
  canClose: boolean;
  platform: 'windows' | 'macos' | 'linux' | 'other';
}

export type InputAccess = 'granted' | 'denied' | 'not-needed';
