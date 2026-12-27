export type TutorialStep = 'hold' | 'release' | 'cancel' | 'done';
export type TutorialEvent = 'aim' | 'jump' | 'cancel';

const NEXT: Record<TutorialStep, Partial<Record<TutorialEvent, TutorialStep>>> = {
  hold: { aim: 'release' },
  release: { jump: 'cancel', cancel: 'hold' },
  cancel: { cancel: 'done' },
  done: {},
};

/** Moves on only when the player has actually done the thing being taught. */
export class Tutorial {
  step: TutorialStep = 'hold';

  on(event: TutorialEvent): void {
    this.step = NEXT[this.step][event] ?? this.step;
  }
}
