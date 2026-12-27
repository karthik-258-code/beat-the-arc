import type { PowerupId } from '../sim/powerups';
import type { UpgradeId } from '../sim/upgrades';

/** Line icons on a 24 by 24 grid, used both on the page and drawn into the level. */
export const icon = (path: string, size = 26) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

const BOLT = 'M13 2 5 14h6l-1 8 9-13h-6z';

export const UPGRADES: { id: UpgradeId; name: string; effect: string; path: string }[] = [
  { id: 'power', name: 'Power', effect: 'Jump farther', path: BOLT },
  { id: 'weight', name: 'Weight', effect: 'Smash buildings', path: 'M6 9h12l3 12H3zM9 9a3 3 0 1 1 6 0' },
  { id: 'bounce', name: 'Bounce', effect: 'Rebound higher', path: 'M3 5l5 14 4-10 3 10 3-7 3 7' },
  { id: 'grip', name: 'Grip', effect: 'Hold steep slopes', path: 'M3 20 21 8M8 11a4 4 0 1 1 6-4' },
];

export const POWERUPS: Record<PowerupId, { name: string; effect: string; color: string; path: string; whyNot: string }> = {
  powerball: { name: 'Powerball', effect: 'Next jump goes farther', color: '#c2261d', path: BOLT, whyNot: 'Powerball is already on' },
  double: { name: 'Double jump', effect: 'Jump again in the air', color: '#1467c0', path: 'M6 12l6-6 6 6M6 19l6-6 6 6', whyNot: 'Double jump works in the air' },
  rewind: { name: 'Rewind', effect: 'Back to your last jump', color: '#6a35c9', path: 'M4 5v6h6M4.5 11a8 8 0 1 1 1.5 6', whyNot: 'Rewind works after your first jump' },
  superBounce: { name: 'Super bounce', effect: 'Next landing springs up', color: '#117a4b', path: 'M5 21h14M12 17V4M7 9l5-5 5 5', whyNot: 'Super bounce is already on' },
  superSpeed: { name: 'Super speed', effect: 'Sudden burst of speed', color: '#a34a00', path: 'M4 5l7 7-7 7M12 5l7 7-7 7', whyNot: 'Super speed works while the ball moves' },
};

/** Fixed order, so each power always has the same number key: 1 to 5. */
export const POWER_ORDER = Object.keys(POWERUPS) as PowerupId[];
