import type { CharacterId, Palette } from '@shared/types';
import type { Character } from '../engine/types';
import { createCat } from './cat';
import { createCount } from './count';
import { createDog } from './dog';
import { createFrog } from './frog';
import { createOwl } from './owl';
import { createStitch } from './stitch';
import { createYoda } from './yoda';

const FACTORIES: Record<CharacterId, (p: Palette) => Character> = {
  stitch: createStitch,
  yoda: createYoda,
  cat: createCat,
  dog: createDog,
  owl: createOwl,
  frog: createFrog,
  count: createCount,
};

/** Every character id, in picker / tray order. */
export const CHARACTER_IDS: readonly CharacterId[] = ['cat', 'dog', 'owl', 'frog', 'count', 'stitch', 'yoda'];

/** Display names (picker, gallery, docs). */
export const CHARACTER_NAMES: Record<CharacterId, string> = {
  stitch: 'Stitch',
  yoda: 'Yoda',
  cat: 'Cat',
  dog: 'Dog',
  owl: 'Owl',
  frog: 'Frog',
  count: 'Count Dusk',
};

export function createCharacter(id: CharacterId, palette: Palette): Character {
  return (FACTORIES[id] ?? createCat)(palette);
}

export { createCatRig } from './cat';
export { createCountRig } from './count';
export { createDogRig } from './dog';
export { createFrogRig } from './frog';
export { createOwlRig } from './owl';
export { createStitchRig } from './stitch';
export { createYodaRig } from './yoda';
