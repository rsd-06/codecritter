import { AGENT_PORT } from './constants';
import { DEFAULT_FOCUS } from './focus';
import type { CharacterId, Palette, Settings } from './types';

export const DEFAULT_PALETTES: Record<CharacterId, Palette> = {
  cat: {
    outline: '#6a4434', // warm brown line art
    body: '#17161c', // black coat
    bodyShade: '#0c0b10',
    belly: '#211f28', // chest / muzzle
    earInner: '#f08ca8',
    eye: '#16121a', // pupils
    pupil: '#ffffff',
    accent: '#1d1b23', // tabby stripes (barely there on the black coat)
  },
  dog: {
    outline: '#4a2c14',
    body: '#e3aa5c', // golden
    bodyShade: '#c58a3e',
    belly: '#f8e6c4', // muzzle, chest, paws
    earInner: '#f19aa6',
    eye: '#1a120c',
    pupil: '#ffffff',
    accent: '#b5743a', // floppy ears
  },
  stitch: {
    outline: '#1b2a5c',
    body: '#3f7fd9',
    bodyShade: '#2f62b0',
    belly: '#a9d3f5',
    earInner: '#b0468f',
    eye: '#151521', // dark eye patches
    pupil: '#ffffff',
    accent: '#6a3fa0',
  },
  yoda: {
    outline: '#2b3a17',
    body: '#8db85a',
    bodyShade: '#6d9640',
    belly: '#c8dc9a',
    earInner: '#c9a07a',
    eye: '#2a1d10',
    pupil: '#ffffff',
    accent: '#8a5a2b', // robe
  },
  owl: {
    outline: '#3a2a20',
    body: '#9a7352',
    bodyShade: '#785639',
    belly: '#f2e3c6',
    earInner: '#5f422c',
    eye: '#d98a1e', // amber irises
    pupil: '#fffaf0',
    accent: '#e0b23c', // spectacles
  },
  frog: {
    outline: '#1f3d22',
    body: '#6fb457',
    bodyShade: '#4f913f',
    belly: '#eef2c0',
    earInner: '#4f913f',
    eye: '#4a2f14',
    pupil: '#fff8dc',
    accent: '#2f7d5b', // lily pad
  },
  count: {
    outline: '#1c1426',
    body: '#d3cbe4', // skin
    bodyShade: '#aea3c9',
    belly: '#f7f1f5', // shirt
    earInner: '#43294f', // cape and hair
    eye: '#b5527a',
    pupil: '#fff6e4',
    accent: '#e39a35', // cape lining
  },
};

export const DEFAULT_SETTINGS: Settings = {
  version: 2,
  character: 'cat',
  userName: '',
  palettes: DEFAULT_PALETTES,
  scale: 2,
  opacity: 1,
  position: null,
  sound: { enabled: true, volume: 0.5, categories: { typing: true, agents: true, reminders: true, pomodoro: true, other: true } },
  reactions: {
    eyeFollow: true,
    hunt: true,
    purr: true,
    knead: true,
    overheat: true,
    paper: true,
    drag: true,
    sleep: true,
  },
  overheatKps: 8,
  reminders: {
    stretch: { enabled: true, everyMin: 50 },
    water: { enabled: true, everyMin: 40 },
  },
  pomodoro: { focusMin: 25, breakMin: 5, longBreakMin: 15, cyclesBeforeLong: 4 },
  messages: [],
  pinnedNote: '',
  dnd: { enabled: false, from: '22:00', to: '08:00' },
  peek: { auto: true, edge: 'bottom' },
  agents: { enabled: true, port: AGENT_PORT, token: '' },
  autostart: true,
  reducedMotion: false,
  updates: { auto: true },
  syncFolder: null,
  focus: DEFAULT_FOCUS,
  language: 'system',
};

/**
 * Settings from disk or the shell may name a character that no longer ships (e.g. a removed one).
 * Fall back to the default character and drop palettes of unknown characters. Pure; returns `s` unchanged when it is fine.
 */
export function normalizeSettings(s: Settings): Settings {
  const known = (id: string): id is CharacterId => Object.hasOwn(DEFAULT_PALETTES, id);
  const palettesOk = Object.keys(s.palettes).every(known);
  if (known(s.character) && palettesOk) return s;
  const palettes = Object.fromEntries(Object.entries(s.palettes).filter(([id]) => known(id))) as Settings['palettes'];
  return { ...s, character: known(s.character) ? s.character : DEFAULT_SETTINGS.character, palettes };
}
