import type { Vec } from './constants';

export type PowerupId = 'powerball' | 'double' | 'rewind' | 'superBounce' | 'superSpeed';
/** A powerup floating in a level, waiting to be collected. */
export type PowerupSpot = Vec & { id: PowerupId };

export const POWERUP_RADIUS = 0.4;
/** Launch speed of a Powerball jump. 20% more speed carries the ball about 40% farther. */
export const POWERBALL_BOOST = 1.2;
export const SUPER_BOUNCE = 0.95;
/** Speed added by Super speed, in m/s, and the most it can reach. */
export const SPEED_BURST = 8;
export const MAX_BURST_SPEED = 24;
/** Angle of the second jump of a double jump. */
export const DOUBLE_JUMP_ANGLE = 60;
