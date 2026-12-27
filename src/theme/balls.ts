export type BallId = 'red' | 'beach' | 'tennis' | 'basket' | 'marble' | 'bowling';

export type BallStyle = {
  id: BallId;
  name: string;
  /** Lit side, body and shaded edge of the ball. The body color also colors every button. */
  light: string;
  main: string;
  dark: string;
  /** Text color that stays readable on `main`. */
  ink: string;
};

export const BALLS: BallStyle[] = [
  { id: 'red', name: 'Red rubber', light: '#ff5a4a', main: '#d9241b', dark: '#6d0808', ink: '#ffffff' },
  { id: 'beach', name: 'Beach ball', light: '#5cb8ff', main: '#1268c4', dark: '#08305f', ink: '#ffffff' },
  { id: 'tennis', name: 'Tennis ball', light: '#efff7a', main: '#c9e02b', dark: '#6d7d08', ink: '#2a3000' },
  { id: 'basket', name: 'Basketball', light: '#ffa04d', main: '#ee7a1c', dark: '#7a3305', ink: '#2e1200' },
  { id: 'marble', name: 'Green marble', light: '#5fe0a0', main: '#117a4b', dark: '#043d24', ink: '#ffffff' },
  { id: 'bowling', name: 'Bowling ball', light: '#a47bf0', main: '#6a35c9', dark: '#270c5c', ink: '#ffffff' },
];

export const ballById = (id: BallId): BallStyle => BALLS.find((b) => b.id === id)!;
