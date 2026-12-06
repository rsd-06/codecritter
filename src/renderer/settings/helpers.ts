// Pure helpers for the settings UI: validation, presets, patch builders. No DOM.
import { DEFAULT_PALETTES } from '@shared/defaults';
import type { MessageKey } from '../i18n';
import type { AgentId, CharacterId, CustomMessage, Palette, Settings } from '@shared/types';

export const NOTE_MAX = 80;
export const MESSAGE_MAX = 120;
export const PALETTE_KEYS: readonly (keyof Palette)[] = [
  'outline',
  'body',
  'bodyShade',
  'belly',
  'earInner',
  'eye',
  'pupil',
  'accent',
];
/** Message key of each palette swatch label. */
export const PALETTE_LABEL_KEYS = {
  outline: 'palette.outline',
  body: 'palette.body',
  bodyShade: 'palette.bodyShade',
  belly: 'palette.belly',
  earInner: 'palette.earInner',
  eye: 'palette.eye',
  pupil: 'palette.pupil',
  accent: 'palette.accent',
} as const satisfies Record<keyof Palette, MessageKey>;

export interface PalettePreset {
  /** Stable English name; also the identity matchPreset() returns. Display text comes from `labelKey`. */
  name: string;
  labelKey: MessageKey;
  palette: Palette;
}

export const PRESETS: Record<CharacterId, PalettePreset[]> = {
  stitch: [
    { name: 'Classic', labelKey: 'preset.classic', palette: DEFAULT_PALETTES.stitch },
    {
      name: 'Angel pink',
      labelKey: 'preset.angelPink',
      palette: {
        outline: '#5c1b45',
        body: '#f08bc4',
        bodyShade: '#d063a3',
        belly: '#ffd6ee',
        earInner: '#a02e78',
        eye: '#2a1022',
        pupil: '#ffffff',
        accent: '#c04a95',
      },
    },
    {
      name: 'Experiment 625',
      labelKey: 'preset.experiment625',
      palette: {
        outline: '#5a4308',
        body: '#f2c53a',
        bodyShade: '#cf9f1c',
        belly: '#fff0a8',
        earInner: '#c9742a',
        eye: '#231a08',
        pupil: '#ffffff',
        accent: '#b8791a',
      },
    },
  ],
  yoda: [
    { name: 'Classic', labelKey: 'preset.classic', palette: DEFAULT_PALETTES.yoda },
    {
      name: 'Grogu',
      labelKey: 'preset.grogu',
      palette: {
        outline: '#3b2f1c',
        body: '#b7c47a',
        bodyShade: '#98a85c',
        belly: '#e2e6b4',
        earInner: '#d2ab86',
        eye: '#2a1d10',
        pupil: '#ffffff',
        accent: '#b08a5a',
      },
    },
    {
      name: 'Force ghost',
      labelKey: 'preset.forceGhost',
      palette: {
        outline: '#1c3a66',
        body: '#7fb6ff',
        bodyShade: '#5b94e0',
        belly: '#cfe6ff',
        earInner: '#a9c8f0',
        eye: '#10203a',
        pupil: '#ffffff',
        accent: '#4a7ac8',
      },
    },
  ],
  cat: [
    { name: 'Black', labelKey: 'preset.black', palette: DEFAULT_PALETTES.cat },
    {
      name: 'Tabby',
      labelKey: 'preset.tabby',
      palette: {
        outline: '#3a2618',
        body: '#9c7c5a',
        bodyShade: '#7e6044',
        belly: '#eadfcb',
        earInner: '#f08ca8',
        eye: '#16121a',
        pupil: '#ffffff',
        accent: '#5a4130',
      },
    },
    {
      name: 'Orange',
      labelKey: 'preset.orange',
      palette: {
        outline: '#6a3414',
        body: '#f0a24e',
        bodyShade: '#d27f32',
        belly: '#fff0dc',
        earInner: '#f58aa5',
        eye: '#1c120c',
        pupil: '#ffffff',
        accent: '#c8642a',
      },
    },
    {
      name: 'Calico',
      labelKey: 'preset.calico',
      palette: {
        outline: '#4a2e1e',
        body: '#e8954a',
        bodyShade: '#c97a34',
        belly: '#fbf6ee',
        earInner: '#f58aa5',
        eye: '#1c120c',
        pupil: '#ffffff',
        accent: '#2a2228',
      },
    },
  ],
  dog: [
    { name: 'Golden', labelKey: 'preset.golden', palette: DEFAULT_PALETTES.dog },
    {
      name: 'Black & white',
      labelKey: 'preset.blackWhite',
      palette: {
        outline: '#141218',
        body: '#2e2c34',
        bodyShade: '#1f1d24',
        belly: '#f6f4ee',
        earInner: '#f19aa6',
        eye: '#0e0c10',
        pupil: '#ffffff',
        accent: '#1c1a20',
      },
    },
    {
      name: 'Brown',
      labelKey: 'preset.brown',
      palette: {
        outline: '#341c0e',
        body: '#8c5a34',
        bodyShade: '#6e4426',
        belly: '#e2c39c',
        earInner: '#f19aa6',
        eye: '#140c08',
        pupil: '#ffffff',
        accent: '#5e381e',
      },
    },
  ],
  mavis: [
    { name: 'Classic', labelKey: 'preset.classic', palette: DEFAULT_PALETTES.mavis },
    {
      name: 'Midnight purple',
      labelKey: 'preset.midnightPurple',
      palette: {
        outline: '#1e1430',
        body: '#ece4f6',
        bodyShade: '#c9bce0',
        belly: '#8a3cc8',
        earInner: '#251a3a',
        eye: '#8a5cf0',
        pupil: '#ffffff',
        accent: '#2a1a44',
      },
    },
    {
      name: 'Daywalker',
      labelKey: 'preset.daywalker',
      palette: {
        outline: '#1a1a2a',
        body: '#f4e2d4',
        bodyShade: '#dcc0ac',
        belly: '#2f6fd6',
        earInner: '#2a2230',
        eye: '#2f9a6a',
        pupil: '#ffffff',
        accent: '#22305a',
      },
    },
  ],
};

/** Per-character names for the palette fields (Mavis's "Inner ear" is her hair, etc.), as message keys. */
export function paletteLabelKey(id: CharacterId, key: keyof Palette): MessageKey {
  const over: Partial<Record<CharacterId, Partial<Record<keyof Palette, MessageKey>>>> = {
    yoda: { accent: 'palette.robe' },
    cat: { belly: 'palette.muzzleChest', accent: 'palette.stripes', eye: 'palette.pupils' },
    dog: { belly: 'palette.muzzlePaws', accent: 'palette.ears', earInner: 'palette.tongue' },
    mavis: {
      body: 'palette.skin',
      bodyShade: 'palette.skinShade',
      belly: 'palette.stockings',
      earInner: 'palette.hair',
      accent: 'palette.dress',
    },
  };
  return over[id]?.[key] ?? PALETTE_LABEL_KEYS[key];
}

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export const isHex = (s: string): boolean => HEX_RE.test(s);
export const isHHMM = (s: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Parse an integer text field; null when blank, non-integer or out of range. */
export function parseIntIn(text: string, min: number, max: number): number | null {
  const t = text.trim();
  if (!/^-?\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

export const PORT_MIN = 1024;
export const PORT_MAX = 65535;
export const validPort = (n: number): boolean =>
  Number.isInteger(n) && n >= PORT_MIN && n <= PORT_MAX;

export type MessageError = 'time' | 'text-empty' | 'text-long';
/** Message key of each validation error. */
export const MESSAGE_ERROR_KEYS = {
  time: 'messages.err.time',
  'text-empty': 'messages.err.textEmpty',
  'text-long': 'messages.err.textLong',
} as const satisfies Record<MessageError, MessageKey>;
export function validateMessage(m: Pick<CustomMessage, 'time' | 'text'>): MessageError | null {
  if (!isHHMM(m.time)) return 'time';
  if (m.text.trim().length === 0) return 'text-empty';
  if (m.text.length > MESSAGE_MAX) return 'text-long';
  return null;
}

export function newMessage(id: string): CustomMessage {
  return { id, time: '12:00', text: '', repeat: 'daily', enabled: true };
}
export function makeId(now = Date.now(), rnd = Math.random()): string {
  return `m${now.toString(36)}${Math.floor(rnd * 1e6).toString(36)}`;
}

export function trimNote(s: string): string {
  return s.slice(0, NOTE_MAX);
}

// ---- patch builders (always send complete top-level values; never rely on deep merge) ----
export type Patch = Partial<Settings>;

export function paletteEdit(
  s: Settings,
  id: CharacterId,
  key: keyof Palette,
  value: string,
): Patch {
  return { palettes: { ...s.palettes, [id]: { ...s.palettes[id], [key]: value } } };
}
export function paletteSet(s: Settings, id: CharacterId, palette: Palette): Patch {
  return { palettes: { ...s.palettes, [id]: { ...palette } } };
}
export function paletteReset(s: Settings, id: CharacterId): Patch {
  return paletteSet(s, id, DEFAULT_PALETTES[id]);
}
export function matchPreset(id: CharacterId, p: Palette): string | null {
  const hit = PRESETS[id].find((pr) =>
    PALETTE_KEYS.every((k) => pr.palette[k].toLowerCase() === p[k].toLowerCase()),
  );
  return hit ? hit.name : null;
}
export function reactionPatch(s: Settings, key: keyof Settings['reactions'], on: boolean): Patch {
  return { reactions: { ...s.reactions, [key]: on } };
}
export function reminderPatch(
  s: Settings,
  kind: 'stretch' | 'water',
  change: Partial<Settings['reminders']['stretch']>,
): Patch {
  return { reminders: { ...s.reminders, [kind]: { ...s.reminders[kind], ...change } } };
}
export function pomodoroPatch(s: Settings, change: Partial<Settings['pomodoro']>): Patch {
  return { pomodoro: { ...s.pomodoro, ...change } };
}
export function upsertMessage(list: CustomMessage[], m: CustomMessage): CustomMessage[] {
  return list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m];
}
export function removeMessage(list: CustomMessage[], id: string): CustomMessage[] {
  return list.filter((x) => x.id !== id);
}
/** Only persist messages that validate; invalid drafts stay local. */
export function savableMessages(list: CustomMessage[]): CustomMessage[] {
  return list.filter((m) => validateMessage(m) === null);
}

// ---- formatting / agents ----
export function fmtClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** `file` is a real path, or (with `fileKey`) an English description of where the hooks live. */
export const AGENTS: { id: AgentId; name: string; file: string; fileKey?: MessageKey }[] = [
  { id: 'claude-code', name: 'Claude Code', file: '~/.claude/settings.json' },
  { id: 'codex', name: 'Codex', file: '~/.codex/config.toml' },
  { id: 'cursor', name: 'Cursor', file: '~/.cursor/hooks.json' },
  { id: 'gemini', name: 'Gemini CLI', file: '~/.gemini/settings.json' },
  {
    id: 'antigravity',
    name: 'Antigravity',
    file: '~/.gemini/settings.json (shared with Gemini CLI)',
  },
  { id: 'kiro', name: 'Kiro', file: '~/.kiro/hooks/codecritter-*.kiro.hook' },
  { id: 'copilot', name: 'Copilot', file: '~/.copilot/hooks/codecritter.json' },
  {
    id: 'opencode',
    name: 'OpenCode',
    file: 'the OpenCode plugin folder (a codecritter plugin file)',
    fileKey: 'agents.file.opencode',
  },
  {
    id: 'devin',
    name: 'Devin',
    file: 'the Devin hook config in your home folder',
    fileKey: 'agents.file.devin',
  },
  {
    id: 'generic',
    name: 'Generic',
    file: '(nothing to install: use the manual snippet below)',
    fileKey: 'agents.file.generic',
  },
];

export function curlSnippet(port: number): string {
  return [
    `curl -X POST http://127.0.0.1:${port}/v1/event \\`,
    '  -H "Content-Type: application/json" \\',
    '  -H "X-Critter-Token: $(cat ~/.codecritter/token)" \\',
    `  -d '{"agent":"generic","type":"done"}'`,
  ].join('\n');
}
export function powershellSnippet(port: number): string {
  return [
    '$t = (Get-Content "$HOME\\.codecritter\\token" -Raw).Trim()',
    `Invoke-RestMethod -Method Post -Uri http://127.0.0.1:${port}/v1/event \``,
    '  -Headers @{ "X-Critter-Token" = $t } -ContentType "application/json" `',
    `  -Body '{"agent":"generic","type":"done"}'`,
  ].join('\n');
}
