import './flow.css';
import type { Leaderboard, Score } from '../sim/leaderboard';
import { SCORES_KEY } from '../sim/leaderboard';
import type { Difficulty } from '../sim/preview';

const NAMES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const RESET_HOLD_MS = 3000;

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function table(difficulty: Difficulty, scores: Score[], highlight?: Score): string {
  const rows = scores
    .map((s, i) => `<tr${s === highlight ? ' class="mine"' : ''}><td>${i + 1}</td><th scope="row">${s.initials}</th><td>${s.score}</td><td>${s.jumps}</td><td>${time(s.seconds)}</td></tr>`)
    .join('');
  return `<section class="one-board"><h3>${NAMES[difficulty]}</h3>${
    rows
      ? `<table><thead><tr><th scope="col">Rank</th><th scope="col">Name</th><th scope="col">Score</th><th scope="col">Jumps</th><th scope="col">Time</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p>No scores yet. Finish all three levels to be the first.</p>'
  }</section>`;
}

/** Initials are checked when saved and when loaded, so they are safe to place in the page. */
export function boardsHtml(board: Leaderboard, only?: Difficulty, highlight?: Score): string {
  const shown = only ? [only] : (['easy', 'medium', 'hard'] as const);
  return `<div class="boards">${shown.map((d) => table(d, board.top(d), highlight)).join('')}</div>`;
}

/** A full window of scores for another monitor. It follows the game window as scores arrive. */
export function showBoardWindow(board: Leaderboard): void {
  document.title = 'Leaderboard';
  const page = document.createElement('main');
  page.className = 'board-window';
  document.body.append(page);
  const draw = () => {
    page.innerHTML = `<h1>Leaderboard</h1>${boardsHtml(board)}`;
  };
  draw();
  addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== SCORES_KEY) return;
    board.reload();
    draw();
  });

  // For booth staff: hold R for three seconds to clear the day's scores.
  let timer = 0;
  addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'r' || event.repeat || event.ctrlKey || event.metaKey) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!confirm('Clear every score on every board? This cannot be undone.')) return;
      board.reset();
      draw();
    }, RESET_HOLD_MS);
  });
  addEventListener('keyup', () => clearTimeout(timer));
  addEventListener('blur', () => clearTimeout(timer));
}
