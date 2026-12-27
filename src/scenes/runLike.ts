import type { LevelRun } from '../sim/levelRun';
import type { BallWorld } from '../sim/world';

/** What the game screen needs from a ball's world, whether it is on this device or on the server. */
export type WorldLike = Pick<BallWorld,
  'jumps' | 'powerArmed' | 'bounceArmed' | 'blocks' | 'takeSmashed' | 'takeImpact' | 'drawPosition' | 'velocity' | 'rotation'
  | 'touching' | 'settled' | 'canJump' | 'jump' | 'predict' | 'advance'>;

export type RunLike = Pick<LevelRun,
  'level' | 'taken' | 'takenPowerups' | 'status' | 'coins' | 'secondsLeft' | 'advance' | 'count' | 'use' | 'doubleJump'> & { world: WorldLike };
