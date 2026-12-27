export type Vec = { x: number; y: number };
export type Dir = 1 | -1;

/** Physics runs at this fixed step, in seconds. */
export const STEP = 1 / 60;
export const GRAVITY = -20;
export const BALL_RADIUS = 0.4;
export const BASE_JUMP_SPEED = 14;
/** Time for the aim to swing from flat to straight up. */
export const SWING_MS = 1600;
/** A contact this recent still counts as touching the ground. */
export const CONTACT_GRACE_MS = 120;
export const PIXELS_PER_METER = 40;
