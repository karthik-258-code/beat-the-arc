import type { PowerupId } from './powerups';

/** What is taught, in order. Each power has its own lesson. */
export const STEPS = ['hold', 'release', 'cancel', 'combo', 'keys', 'powerball', 'double', 'superBounce', 'superSpeed', 'rewind', 'done'] as const;
export type TutorialStep = (typeof STEPS)[number];
/** What the player did. A power counts once its effect was seen. */
export type TutorialEvent = 'aim' | 'jump' | 'cancel' | 'combo' | 'keys' | PowerupId;

const NEXT: Partial<Record<TutorialStep, Partial<Record<TutorialEvent, TutorialStep>>>> = {
  hold: { aim: 'release' },
  release: { jump: 'cancel', cancel: 'hold' },
  cancel: { cancel: 'combo' },
};

/** Perfect jumps in a row that finish the combo lesson. */
export const COMBO_GOAL = 2;

/** Moves on only when the player has actually done the thing being taught, or skips it. */
export class Tutorial {
  step: TutorialStep = 'hold';

  on(event: TutorialEvent): void {
    const next = NEXT[this.step];
    if (next) this.step = next[event] ?? this.step;
    else if (event === this.step) this.skip();
  }

  skip(): void {
    this.step = STEPS[Math.min(STEPS.length - 1, this.number)];
  }

  /** The power being taught now. */
  get power(): PowerupId | null {
    const { step } = this;
    return step === 'powerball' || step === 'double' || step === 'superBounce' || step === 'superSpeed' || step === 'rewind' ? step : null;
  }

  /** Counted from one. */
  get number(): number {
    return STEPS.indexOf(this.step) + 1;
  }
}
