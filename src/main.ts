import * as Phaser from 'phaser';
import { Menu } from './menu/Menu';
import { PlayScene } from './scenes/PlayScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#101a2b',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  input: { activePointers: 3 },
  scene: [],
});
game.scene.add('play', PlayScene, false);

const menu = new Menu((choice) => {
  (document.activeElement as HTMLElement | null)?.blur();
  game.scene.start('play', choice);
});
game.events.on('coins', (coins: number) => menu.setCoins(coins));
game.events.on('menu', (open?: string) => {
  game.scene.stop('play');
  menu.show();
  if (open === 'levels') menu.chooseLevel();
});

if (import.meta.env.DEV) Object.assign(window, { game });
