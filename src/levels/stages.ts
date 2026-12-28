import type { GoalLevel } from '../sim/levelRun';
import type { PowerupId } from '../sim/powerups';
import type { PlaceId } from '../theme/places';
import { Land } from './build';

const land = (lip?: number) => new Land(lip);
const fast: PowerupId = 'superSpeed';
const power: PowerupId = 'powerball';
const bounce: PowerupId = 'superBounce';
const back: PowerupId = 'rewind';
const twice: PowerupId = 'double';

/** Soft sand stops the ball at once: short hops over dunes, pools and sandcastles. */
const sand: GoalLevel[] = [
  land().hill(9, 1.3).flat(5).castle(2).hill(10, 1.6).flat(4).hill(8, -1).end([twice, power, fast]),
  land().castle(3).hill(10, 1.8).gap(3.4).flat(7).castle(2).end([power, bounce, fast]),
  land().hill(8, 1.2).hill(9, 1.8).hill(10, 2.3).flat(5).gap(3.6).flat(6).end([twice, fast, power]),
  land().gap(3.2).flat(7).gap(3.6).flat(7).castle(3).gap(3.8).flat(5).end([power, twice, back]),
  land().hill(11, -2).flat(4).hill(11, 2.4).castle(3).hill(9, -1.5).flat(4).end([bounce, twice, fast]),
  land().steps(2, 7, 1.5).castle(3).steps(1, 7, -1.5).gap(4).flat(6).end([twice, power, fast, back]),
  land().hill(9, 2.2).gap(3.8).hill(9, 2.2).gap(3.8).flat(5).castle(2).end([power, twice, fast, back]),
  land().castle(4).hill(10, -2).castle(3).hill(10, 2.4).castle(2).end([power, power, bounce, fast]),
  land().islands(3, 7, 3.8).hill(10, 2.4).castle(3).end([twice, back, power, fast]),
  land().hill(10, 2.4).castle(4).gap(4.2).steps(2, 6, 1.6).castle(3).end([power, twice, back, bounce]),
];

/** Wind from behind over red rock: deep drops, tables and long flights. */
const canyon: GoalLevel[] = [
  land(1.7).table(7, 1.6).flat(6).gap(5).flat(9).table(7, 1.8).flat(4).end([twice, power, fast]),
  land(1.7).steps(2, 7, 1.7).flat(4).gap(4.6).flat(9).steps(2, 7, -1.7).flat(5).end([fast, bounce, twice]),
  land(1.7).gap(4.6).flat(11).gap(5).flat(11).town(2, 3).end([power, twice, back]),
  land(1.7).table(8, 2.3).gap(4.8).table(8, 2.3).flat(5).peak(1.9).flat(5).end([twice, fast, bounce]),
  land(1.7).steps(3, 6, -2).flat(5).town(2, 3).steps(2, 7, 1.8).gap(4.8).flat(5).end([fast, power, twice]),
  land(1.7).islands(3, 12, 4.6).table(8, 2).flat(4).end([twice, back, fast, bounce]),
  land(1.7).steps(3, 7, 1.9).gap(5).flat(8).steps(2, 6, -2.4).town(2, 2).end([twice, fast, back, power]),
  land(1.7).peak(2.1).flat(6).table(8, 2.6).gap(5).flat(9).peak(2).flat(4).end([bounce, twice, fast, back]),
  land(1.7).gap(5, -1.2).flat(12).gap(5, -1.2).flat(12).steps(2, 7, 2).town(2, 3).end([back, twice, power, fast]),
  land(1.7).steps(2, 8, 1.8).flat(4).gap(4.6).table(8, 2.4).gap(5.2).flat(9).steps(2, 6, 2).flat(3).end([twice, fast, back, bounce, power]),
];

/** A springy floor on small clouds, with sky between them. */
const clouds: GoalLevel[] = [
  land().islands(2, 11, 4).hill(10, 1.4).flat(9).end([twice, bounce, fast]),
  land().gap(4.4).hill(11, 1.6).flat(3).gap(4.4).hill(11, 1.6).flat(8).end([twice, fast, back]),
  land().steps(2, 9, 1.6).gap(4.8).flat(11).hill(9, -1.4).flat(5).end([bounce, twice, fast]),
  land().islands(4, 10, 4.6).end([twice, back, fast]),
  land().hill(10, 2).gap(5).hill(11, -1.8).gap(5).flat(11).flat(4).end([bounce, back, twice]),
  land().islands(3, 10, 4.6, 1.2).town(3, 2).end([twice, fast, back, power]),
  land().steps(2, 8, -2).gap(5.4).flat(10).hill(10, 2.2).gap(5).flat(8).end([fast, twice, bounce, back]),
  land().islands(2, 9, 5.2, 1.4).hill(11, -2).islands(2, 9, 5.2, -1).end([twice, back, bounce, fast]),
  land().hill(9, 2.2).hill(9, 2.6).gap(5.6).flat(10).steps(2, 8, 1.8).flat(4).end([bounce, twice, fast, back]),
  land().islands(5, 9, 5.2, 0.9).flat(4).end([twice, back, fast, bounce, twice]),
];

/** Almost no grip: long slides, bowls and kicks at the bottom. */
const ice: GoalLevel[] = [
  land().slide(16, 2.4).flat(6).hill(12, -1.6).flat(6).hill(10, 1.2).end([twice, power, bounce]),
  land().slide(14, 2).gap(4).flat(10).slide(16, 2.6).flat(4).end([twice, back, power]),
  land().hill(13, -2.2).hill(13, -2.6).town(3, 2).slide(14, 2).end([power, fast, twice]),
  land().slide(18, 3.4).town(2, 4).flat(4).hill(12, 1.8).flat(6).end([power, twice, bounce]),
  land().steps(2, 7, 1.4).slide(18, 3.6).gap(4.6).flat(10).end([twice, back, fast]),
  land().hill(14, -3).flat(3).peak(1.5).flat(6).slide(16, 3).flat(5).end([fast, bounce, twice, back]),
  land().slide(13, 2.2).slide(13, 2.4).gap(4.8).flat(9).town(3, 3).end([twice, power, back, bounce]),
  land().islands(2, 10, 4.4).hill(14, -2.8).slide(15, 2.6).end([back, twice, fast, power]),
  land().hill(12, 2).slide(18, 4).gap(5).hill(13, -2.4).town(2, 3).end([twice, power, back, fast]),
  land().steps(2, 7, 1.6).slide(20, 4.4).gap(5).flat(8).peak(1.6).flat(5).end([fast, twice, back, bounce, power]),
];

/** Broken ground with the wind in your face: teeth, points and cracks. */
const lava: GoalLevel[] = [
  land(1.3).teeth(3, 0.9).flat(6).gap(3.4).flat(7).peak(1.6).flat(4).end([twice, power, fast]),
  land(1.3).peak(1.8).flat(4).town(2, 3).teeth(3, 1.1).flat(5).gap(3.6).flat(4).end([bounce, power, twice]),
  land(1.3).islands(3, 8, 3.2).teeth(4, 1).flat(4).end([twice, back, fast]),
  land(1.3).steps(2, 5, 1.6).teeth(3, 1.2).flat(4).steps(2, 5, -1.6).town(3, 2).end([twice, fast, power]),
  land(1.3).peak(1.9).gap(3.8).flat(7).peak(2).flat(4).gap(3.6).flat(4).end([bounce, back, twice]),
  land(1.3).teeth(4, 1.3).gap(3.8).teeth(4, 1.3).flat(5).town(2, 4).end([fast, back, power, twice]),
  land(1.3).steps(3, 5, 1.7).gap(4).flat(7).peak(1.9).flat(5).end([twice, fast, back, bounce]),
  land(1.3).crater(13, 1.4).flat(4).teeth(3, 1.2).flat(4).crater(13, 1.6).flat(4).end([bounce, twice, fast, power]),
  land(1.3).islands(3, 8, 3.4, 0.9).peak(2).flat(4).teeth(3, 1.2).end([twice, back, bounce, fast]),
  land(1.3).peak(1.9).flat(5).town(2, 3).gap(3.4).flat(4).steps(2, 6, 1.6).teeth(3, 1.2).flat(3).gap(3.4).flat(5).end([power, twice, back, fast, bounce]),
];

/** Low gravity: craters, high walls and very wide holes. */
const moon: GoalLevel[] = [
  land().crater(14, 2).flat(9).gap(7).flat(13).crater(14, 2).flat(6).end([twice, bounce, fast]),
  land().steps(2, 10, 2.8).flat(4).gap(8).flat(14).crater(13, 2.4).end([twice, fast, power]),
  land().crater(16, 3.4).town(3, 4).flat(5).crater(16, 3.4).flat(8).end([bounce, power, twice]),
  land().gap(8).flat(13).gap(9).flat(13).peak(3).flat(6).end([twice, back, fast]),
  land().steps(3, 9, 3).gap(8).flat(13).steps(2, 8, -3.4).flat(4).end([fast, twice, bounce]),
  land().crater(15, 3).crater(15, 3.6).gap(8.4).flat(14).town(3, 3).end([bounce, back, power, twice]),
  land().islands(3, 13, 8.6).peak(3.2).flat(7).end([twice, back, fast, bounce]),
  land().table(10, 3.6).crater(16, 3.4).table(10, 3.6).gap(8).flat(9).end([bounce, twice, fast, back]),
  land().steps(2, 9, 3.4).gap(9, -2).flat(13).crater(16, 4).town(2, 5).end([twice, back, bounce, power]),
  land().crater(15, 3.4).steps(3, 9, 3.4).gap(9.4).flat(14).peak(3.4).flat(7).end([bounce, twice, back, fast, power]),
];

export const BUILT: Record<Exclude<PlaceId, 'grass'>, GoalLevel[]> = { sand, canyon, clouds, ice, lava, moon };
