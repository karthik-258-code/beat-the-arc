import type { PlaceId } from '../theme/places';

/** How a place acts on the ball. */
export type Surface = {
  /** Share of landing speed the ball keeps when it bounces. */
  bounce: number;
  /** Grip between ball and ground. Low grip slides instead of rolling. */
  friction: number;
  /** Speed a rolling ball loses each second on flat ground, in m/s. */
  rollDrag: number;
  /** Steepest slope the ball can stop on, in degrees. The grip upgrade will raise this. */
  holdSlopeDeg: number;
  /** Push on a flying ball, in m/s each second. Positive blows right. */
  wind: number;
};

export const SURFACES: Record<PlaceId, Surface> = {
  grass: { bounce: 0.5, friction: 0.8, rollDrag: 4, holdSlopeDeg: 20, wind: 0 },
  canyon: { bounce: 0.55, friction: 0.7, rollDrag: 2.5, holdSlopeDeg: 18, wind: 3 },
  ice: { bounce: 0.4, friction: 0.06, rollDrag: 1.2, holdSlopeDeg: 6, wind: 0 },
};
