import type { CharacterId, Palette } from '@shared/types';
import type { Character } from '../engine/types';
import { createCat } from './cat';
import { createDog } from './dog';
import { createStitch } from './stitch';
import { createYoda } from './yoda';

const FACTORIES: Record<CharacterId, (p: Palette) => Character> = {
  stitch: createStitch,
  yoda: createYoda,
  cat: createCat,
  dog: createDog,
};

/** Every character id, in picker / tray order. */
export const CHARACTER_IDS: readonly CharacterId[] = ['stitch', 'yoda', 'cat', 'dog'];

/** Display names (picker, gallery, docs). */
export const CHARACTER_NAMES: Record<CharacterId, string> = {
  stitch: 'Stitch',
  yoda: 'Yoda',
  cat: 'Cat',
  dog: 'Dog',
};

export function createCharacter(id: CharacterId, palette: Palette): Character {
  return (FACTORIES[id] ?? createStitch)(palette);
}

export { createCatRig } from './cat';
export { createDogRig } from './dog';
export { createStitchRig } from './stitch';
export { createYodaRig } from './yoda';
