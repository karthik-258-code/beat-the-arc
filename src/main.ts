import * as Phaser from 'phaser';
import { PlayScene } from './scenes/PlayScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#101a2b',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  input: { activePointers: 3 },
  scene: PlayScene,
});

if (import.meta.env.DEV) Object.assign(window, { game });
