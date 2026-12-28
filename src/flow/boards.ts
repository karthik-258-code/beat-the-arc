import './flow.css';
import { ALL_LEVELS } from '../levels';
import { placeById } from '../theme/places';
import type { Ghosts } from '../sim/ghosts';
import type { ScoreLists } from '../online/OnlineScores';
import type { Leaderboard, Score } from '../sim/leaderboard';
import { SCORES_KEY } from '../sim/leaderboard';
import type { Difficulty } from '../sim/preview';

const NAMES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const RESET_HOLD_MS = 3000;
/** How long the second screen stays on each level. */
const TURN_MS = 8000;

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function table(difficulty: Difficulty, scores: Score[], highlight?: Score): string {
  const rows = scores
    .map((s, i) => `<tr${s === highlight ? ' class="mine"' : ''}><td>${i + 1}</td><th scope="row">${s.name}</th><td>${s.score}</td><td>${s.jumps}</td><td>${time(s.seconds)}</td></tr>`)
    .join('');
  return `<section class="one-board"><h3>${NAMES[difficulty]}</h3>${
    rows
      ? `<table><thead><tr><th scope="col">Rank</th><th scope="col">Name</th><th scope="col">Score</th><th scope="col">Jumps</th><th scope="col">Time</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p>No scores yet.</p>'
  }</section>`;
}

/** The scores kept on this device. */
export function localLists(board: Leaderboard, level: number): ScoreLists {
  return { easy: board.top(level, 'easy'), medium: board.top(level, 'medium'), hard: board.top(level, 'hard') };
}

/** Names are cleaned when saved and when loaded, so they are safe to place in the page. */
export function boardsHtml(lists: ScoreLists, only?: Difficulty, highlight?: Score): string {
  const shown = only ? [only] : (['easy', 'medium', 'hard'] as const);
  return `<div class="boards">${shown.map((d) => table(d, lists[d], highlight)).join('')}</div>`;
}

/** A full window of scores for another monitor. It follows the game window as scores arrive. */
export function showBoardWindow(board: Leaderboard, ghosts: Ghosts): void {
  document.title = 'Leaderboard';
  const page = document.createElement('main');
  page.className = 'board-window';
  document.body.append(page);
  let level = 0;
  let turn = 0;
  /** Seventy boards are too many to wait for, so empty ones are skipped. */
  const nextWithScores = (from: number) => {
    const order = ALL_LEVELS.map((_, i) => (from + 1 + i) % ALL_LEVELS.length);
    return order.find((i) => Object.values(localLists(board, i)).some((list) => list.length)) ?? (from + 1) % ALL_LEVELS.length;
  };
  const draw = () => {
    const { place, number } = ALL_LEVELS[level];
    page.innerHTML = `<h1>${placeById(place).name}, level ${number}</h1>${boardsHtml(localLists(board, level))}`;
    clearTimeout(turn);
    turn = window.setTimeout(() => {
      level = nextWithScores(level);
      draw();
    }, TURN_MS);
  };
  draw();
  addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== SCORES_KEY) return;
    const before = ALL_LEVELS.map((_, i) => boardsHtml(localLists(board, i)));
    board.reload();
    // Show the level that just got a new score.
    const changed = before.findIndex((html, i) => html !== boardsHtml(localLists(board, i)));
    if (changed >= 0) level = changed;
    draw();
  });

  // For booth staff: hold R for three seconds to clear the day's scores.
  let timer = 0;
  addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'r' || event.repeat || event.ctrlKey || event.metaKey) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!confirm('Clear every score on every board, and the runs to beat? This cannot be undone.')) return;
      board.reset();
      ghosts.clear();
      draw();
    }, RESET_HOLD_MS);
  });
  addEventListener('keyup', () => clearTimeout(timer));
  addEventListener('blur', () => clearTimeout(timer));
}
