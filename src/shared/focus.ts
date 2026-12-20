// Focus Guard: shared contract between the Rust shell (src-tauri/src/focus), the overlay and Settings.
//
// PRIVACY: window titles and app names are read ONLY inside the Rust shell, in memory, to match the
// rules below. They never cross this boundary: events carry a category and counters, nothing else.

export type FocusCategory = 'shortVideo' | 'video' | 'games';
export const FOCUS_CATEGORIES: readonly FocusCategory[] = ['shortVideo', 'video', 'games'];

export const FOCUS_LABEL: Record<FocusCategory, { label: string; hint: string }> = {
  shortVideo: { label: 'Short video & social', hint: 'Shorts, Reels, TikTok, Facebook, X, Reddit, Snapchat' },
  video: { label: 'Video', hint: 'YouTube, Netflix, Prime Video, Twitch' },
  games: { label: 'Games', hint: 'chess.com, Lichess, Steam and game launchers' },
};

/**
 * One matching rule. `app` matches the process / app name (Windows: image name without .exe, macOS:
 * bundle id + app name, Linux: WM_CLASS), `title` matches the window title (browsers put the site name
 * in the tab title), `url` matches the address shown in the browser's address bar (Windows only for now; read
 * in memory like the title, never stored). A rule's page part matches when its title OR its url pattern
 * matches. Patterns are case-insensitive substrings; `a|b` = either, a leading `^` anchors the
 * start, a trailing `$` anchors the end. A rule with only a `title` / `url` applies to browsers only (so an
 * editor window called "tiktok-clone" does not count). Rules are tried top to bottom, first match wins.
 */
export interface FocusRule {
  id: string;
  category: FocusCategory;
  app: string;
  title: string;
  /** Address-bar pattern (e.g. `youtube.com/shorts`); optional for older saved rules. */
  url?: string;
  enabled: boolean;
}

export interface FocusSettings {
  /** Off by default: nothing is read until the user turns this on. */
  enabled: boolean;
  /** Allowed continuous minutes per category before the critter steps in. */
  budgets: Record<FocusCategory, number>;
  /** Optional cap on all distracting minutes per day (0 = off). */
  dailyTotalMin: number;
  /** Let the critter close the distracting browser tab (Ctrl+W / Cmd+W). Off by default. */
  closeTab: boolean;
  rules: FocusRule[];
}

export const FOCUS_BUDGET_RANGE = { min: 1, max: 480 } as const;
export const FOCUS_DAILY_RANGE = { min: 0, max: 1440 } as const;

const r = (id: string, category: FocusCategory, app: string, title: string, url = ''): FocusRule => ({
  id,
  category,
  app,
  title,
  url,
  enabled: true,
});

/** Sensible defaults. Order matters: Shorts / social rules come before the general YouTube rule. */
export const DEFAULT_FOCUS_RULES: FocusRule[] = [
  r('sv-yt-shorts', 'shortVideo', '', 'youtube shorts|#shorts', 'youtube.com/shorts'),
  r('sv-tiktok', 'shortVideo', '', 'tiktok', 'tiktok.com'),
  r('sv-instagram', 'shortVideo', '', 'instagram|reels', 'instagram.com/reel'),
  r('sv-facebook', 'shortVideo', '', 'facebook', 'facebook.com/reel'),
  r('sv-x', 'shortVideo', '', 'twitter|/ x$|on x:'),
  r('sv-reddit', 'shortVideo', '', 'reddit'),
  r('sv-snapchat', 'shortVideo', '', 'snapchat'),
  r('sv-apps', 'shortVideo', 'tiktok|instagram|snapchat|twitter', ''),
  r('v-youtube', 'video', '', 'youtube'),
  r('v-netflix', 'video', '', 'netflix'),
  r('v-prime', 'video', '', 'prime video'),
  r('v-twitch', 'video', '', 'twitch'),
  r('v-apps', 'video', 'netflix|primevideo|twitch', ''),
  r('g-chess', 'games', '', 'chess.com|lichess'),
  r(
    'g-apps',
    'games',
    'steam|epicgameslauncher|valorant|leagueclient|leagueoflegends|riotclient|battle.net|battlenet|minecraft|roblox|fortnite|genshin|csgo|cs2|dota2|eldenring|gta5|overwatch|r5apex|rocketleague|hearthstone',
    '',
  ),
];

export const DEFAULT_FOCUS: FocusSettings = {
  enabled: false,
  budgets: { shortVideo: 10, video: 30, games: 20 },
  dailyTotalMin: 0,
  closeTab: false,
  rules: DEFAULT_FOCUS_RULES,
};

/** Overlay <- shell (`critter:focus`). Category and counters only, never a title or app name. */
export type FocusEvent =
  | { kind: 'nudge'; category: FocusCategory; minutes: number; daily: boolean }
  /** `canSnooze`: "5 more min" is still on offer (once per stretch). */
  | { kind: 'visit-start'; category: FocusCategory; closable: boolean; canSnooze?: boolean }
  | { kind: 'arrived' }
  /** Patrolling the window's top edge: a walk leg of `ms` started in this direction (-1 left, 1 right). */
  | { kind: 'patrol'; dir: -1 | 1; ms: number }
  | { kind: 'close-countdown'; seconds: number }
  | { kind: 'close-cancelled' }
  | { kind: 'closed' }
  | { kind: 'visit-end'; reason: FocusEndReason }
  | { kind: 'home' }
  /** how far the current stretch in a watched category is through its budget (0..1, 5% steps); null = none */
  | { kind: 'streak'; category: FocusCategory | null; fraction: number };

export type FocusEndReason = 'back' | 'stop' | 'snooze' | 'left' | 'closed' | 'peek' | 'dragged' | 'off';

/** Overlay -> shell (`focus_action`). */
/** `stop` = "Stop nudging": leave me alone on this until I have been away from it for a while. */
export type FocusAction = 'back' | 'stop' | 'snooze' | 'cancel';

/** What the "Today" panel shows (minutes are rounded to 0.1). Local only. */
export interface FocusToday {
  day: string;
  minutes: Record<FocusCategory, number>;
  nudges: number;
  visits: number;
  closes: number;
  /** Epoch ms until which Focus Guard is paused from the tray, or null. */
  pausedUntil: number | null;
  /** Category of the foreground window right now (null when none / not distracting). */
  active: FocusCategory | null;
}

export const EMPTY_FOCUS_TODAY: FocusToday = {
  day: '',
  minutes: { shortVideo: 0, video: 0, games: 0 },
  nudges: 0,
  visits: 0,
  closes: 0,
  pausedUntil: null,
  active: null,
};

/* ---- rule list helpers (Settings editor) ---- */

export const RULE_PATTERN_MAX = 120;
export const RULES_MAX = 60;

export function newRule(id: string): FocusRule {
  return { id, category: 'shortVideo', app: '', title: '', url: '', enabled: true };
}

export function updateRule(list: FocusRule[], id: string, change: Partial<FocusRule>): FocusRule[] {
  return list.map((r) => (r.id === id ? { ...r, ...change } : r));
}

export function removeRule(list: FocusRule[], id: string): FocusRule[] {
  return list.filter((r) => r.id !== id);
}

/** A rule needs at least one pattern to ever match. */
export const ruleIsUsable = (r: FocusRule): boolean =>
  r.app.trim() !== '' || r.title.trim() !== '' || (r.url ?? '').trim() !== '';

/** How a rule applies: title-only rules are for browsers (sites), app rules match the program itself. */
export function ruleScope(r: FocusRule): 'browser' | 'app' | 'both' | 'none' {
  const a = r.app.trim() !== '';
  const t = r.title.trim() !== '' || (r.url ?? '').trim() !== '';
  return a && t ? 'both' : a ? 'app' : t ? 'browser' : 'none';
}
