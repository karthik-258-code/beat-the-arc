import '@fontsource/titan-one/400.css';
import '@fontsource/baloo-2/600.css';
import './menu/menu.css';
import * as Phaser from 'phaser';
import { showBoardWindow } from './flow/boards';
import { Flow } from './flow/Flow';
import { Menu } from './menu/Menu';
import { PlayScene } from './scenes/PlayScene';
import { Leaderboard } from './sim/leaderboard';
import { sound } from './sound/Sound';

// Reaching for localStorage can itself fail when a browser blocks it, so do it on each use.
const board = new Leaderboard({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
});

if (new URLSearchParams(location.search).has('board')) showBoardWindow(board);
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
  const menu = new Menu(board, (choice) => flow.start(choice));
  const flow = new Flow(game, menu, board);
  if (import.meta.env.DEV) Object.assign(window, { game, flow, sound });
}
