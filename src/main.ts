import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './menu/menu.css';
import * as Phaser from 'phaser';
import { showBoardWindow } from './flow/boards';
import { Flow } from './flow/Flow';
import proRuns from './levels/proRuns.json';
import { Menu } from './menu/Menu';
import { PlayScene } from './scenes/PlayScene';
import { Ghosts } from './sim/ghosts';
import { Leaderboard, type StoreLike } from './sim/leaderboard';
import { Owned } from './sim/owned';
import { Progress } from './sim/progress';
import { LEVELS } from './levels';
import { sound } from './sound/Sound';

// Reaching for localStorage can itself fail when a browser blocks it, so do it on each use.
const storage: StoreLike = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};
const board = new Leaderboard(storage);
const ghosts = new Ghosts(storage, proRuns);

if (new URLSearchParams(location.search).has('board')) showBoardWindow(board, ghosts);
else startGame();

function startGame(): void {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    // The painted scenery shows through from behind.
    transparent: true,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    input: { activePointers: 3 },
    scene: [],
  });
  game.scene.add('play', PlayScene, false);

  sound.listen();
  const progress = new Progress(storage, LEVELS.length);
  const menu = new Menu(board, new Owned(storage), progress, (choice) => flow.start(choice), (choice) => flow.party.open(choice));
  const flow = new Flow(game, menu, board, ghosts, progress);
  // A link from another player leads straight to their room.
  const code = new URLSearchParams(location.search).get('room');
  if (code) {
    history.replaceState(null, '', location.pathname);
    flow.party.open({ ...menu.chosen, mode: 'together' }, code);
  }
  if (import.meta.env.DEV) Object.assign(window, { game, flow, sound });
}
