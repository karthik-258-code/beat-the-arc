import { BASE_JUMP_SPEED } from './constants';
import type { Surface } from './surface';

export type UpgradeId = 'power' | 'weight' | 'bounce' | 'grip';
export type UpgradeLevels = Record<UpgradeId, number>;

/** What the ball itself can do, before the place acts on it. */
export type BallStats = {
  jumpSpeed: number;
  /** A block hit at least this fast breaks. */
  smashSpeed: number;
  /** Share of its speed the ball keeps for each block it breaks. */
  smashKeep: number;
};

export const NO_UPGRADES: UpgradeLevels = { power: 0, weight: 0, bounce: 0, grip: 0 };
export const BASE_BALL: BallStats = { jumpSpeed: BASE_JUMP_SPEED, smashSpeed: 4, smashKeep: 0.85 };
/** Coins for the first, second and third step of any upgrade. */
export const UPGRADE_PRICES = [2, 3, 4];

export function applyUpgrades(up: UpgradeLevels, surface: Surface): { surface: Surface; ball: BallStats } {
  return {
    surface: {
      ...surface,
      bounce: Math.min(0.85, surface.bounce + 0.07 * up.bounce),
      friction: Math.min(1, surface.friction + 0.1 * up.grip),
      holdSlopeDeg: surface.holdSlopeDeg + 8 * up.grip,
    },
    ball: {
      jumpSpeed: BASE_BALL.jumpSpeed * (1 + 0.05 * up.power) * (1 - 0.015 * up.weight),
      smashSpeed: BASE_BALL.smashSpeed - 0.7 * up.weight,
      smashKeep: BASE_BALL.smashKeep + 0.04 * up.weight,
    },
  };
}
