import { controls } from '../controls/Controls';
import { COMBO_GOAL, STEPS, type Tutorial, type TutorialStep } from '../sim/tutorial';
import { POWERUPS } from '../theme/icons';

type Lesson = { title: string; keys: string; touch: string };

const key = (action: Parameters<typeof controls.label>[0]) => `<kbd>${controls.label(action)}</kbd>`;

/** What the tutorial says at each step, for keys or mouse and for touch. Key names come from a fixed list, so they are safe in the page. */
const lessons = (): Record<TutorialStep, Lesson> => ({
  hold: { title: 'Aim', keys: `Hold ${key('right')}, or hold the mouse to the right of the ball`, touch: 'Hold your finger to the right of the ball' },
  release: { title: 'Jump', keys: 'The line shows your angle. Let go to jump', touch: 'The line shows your angle. Lift your finger to jump' },
  cancel: { title: 'Change your mind', keys: `Hold again, then press ${key('cancel')} to cancel`, touch: 'Hold again, then slide your finger to a cross at the top' },
  combo: {
    title: 'Perfect jumps and combos', keys: `Let go when the dashed path touches a coin. That is a perfect jump. Make ${COMBO_GOAL} in a row for a combo`,
    touch: `Lift your finger when the dashed path touches a coin. That is a perfect jump. Make ${COMBO_GOAL} in a row for a combo`,
  },
  keys: { title: '', keys: '', touch: '' },
  powerball: { title: POWERUPS.powerball.name, keys: `Press ${key('powerball')}, then jump. That jump goes much farther`, touch: 'Tap the fire button, then jump. That jump goes much farther' },
  double: { title: POWERUPS.double.name, keys: `Jump, then press ${key('double')} in the air to jump again`, touch: 'Jump, then tap the screen while the ball is in the air' },
  superBounce: { title: POWERUPS.superBounce.name, keys: `Press ${key('superBounce')}, then jump. The landing throws you back up`, touch: 'Tap the spring button, then jump. The landing throws you back up' },
  superSpeed: { title: POWERUPS.superSpeed.name, keys: `Jump, then press ${key('superSpeed')} while the ball moves`, touch: 'Jump, then tap the speed button while the ball moves' },
  rewind: { title: POWERUPS.rewind.name, keys: `Jump somewhere, then press ${key('rewind')} to go back`, touch: 'Jump somewhere, then tap the clock button to go back' },
  done: {
    title: 'You are ready', keys: 'Use two powers together, such as Powerball and Double jump, to go farthest. More powers float in the levels',
    touch: 'Use two powers together, such as Powerball and Double jump, to go farthest. More powers float in the levels',
  },
});

/** Page code for the lesson box. `praise` is shown for a moment after a step is done. */
export function lessonHtml(tutorial: Tutorial, touch: boolean, praise: boolean): string {
  if (praise) return '<b class="lesson-done">Well done</b>';
  if (tutorial.step === 'keys') return '';
  const { title, ...text } = lessons()[tutorial.step];
  const last = tutorial.step === 'done';
  return `<b>${title}</b><p>${text[touch ? 'touch' : 'keys']}</p>
    ${last ? '<button type="button" class="lesson-go" data-levels>Choose a level</button>' : `<div><small>${tutorial.number} of ${STEPS.length - 1}</small><button type="button" data-skip>Skip</button></div>`}`;
}
