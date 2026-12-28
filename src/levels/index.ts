import type { GoalLevel } from '../sim/levelRun';
import type { PlaceId } from '../theme/places';
import { level1 } from './level1';
import { level2 } from './level2';
import { level3 } from './level3';
import { level4 } from './level4';
import { level5 } from './level5';
import { level6 } from './level6';
import { level7 } from './level7';
import { level8 } from './level8';
import { level9 } from './level9';
import { level10 } from './level10';
import { BUILT } from './stages';

/** Levels on each stage. */
export const PER_STAGE = 10;

/** Every stage has levels of its own. */
export const LEVELS: Record<PlaceId, GoalLevel[]> = {
  grass: [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10],
  ...BUILT,
};

/** Scores and stars are kept under a level's place in this order, so never change it. Add new stages at the end. */
const ORDER: PlaceId[] = ['grass', 'sand', 'canyon', 'clouds', 'ice', 'lava', 'moon'];

/** One number for a level of a stage, counting from 0 over all stages. `level` counts from 0 on its stage. */
export const levelId = (place: PlaceId, level: number): number => ORDER.indexOf(place) * PER_STAGE + level;

/** The stage and level behind a number from `levelId`. */
export const fromId = (id: number): { place: PlaceId; level: number } => ({ place: ORDER[Math.floor(id / PER_STAGE)], level: id % PER_STAGE });

/** All levels in the order of their numbers. */
export const ALL_LEVELS: { place: PlaceId; number: number; level: GoalLevel }[] =
  ORDER.flatMap((place) => LEVELS[place].map((level, i) => ({ place, number: i + 1, level })));
