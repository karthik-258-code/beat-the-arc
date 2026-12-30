import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './menu/menu.css';
import * as Phaser from 'phaser';
import { Booth, boothLevel } from './booth/Booth';
import { RacePhone } from './booth/RacePhone';
import { showCardPage } from './card/CardPage';
import { showBoardWindow } from './flow/boards';
import { Flow } from './flow/Flow';
import { NameDialog } from './flow/NameDialog';
import proRuns from './levels/proRuns.json';
import { Menu } from './menu/Menu';
import { OnlineScores } from './online/OnlineScores';
import { PlayScene } from './scenes/PlayScene';
import { Ghosts } from './sim/ghosts';
import { Leaderboard, type StoreLike } from './sim/leaderboard';
import { Owned } from './sim/owned';
import { Progress } from './sim/progress';
import { PER_STAGE } from './levels';
import { Wallets } from './sim/wallets';
import { sound } from './sound/Sound';

// Reaching for localStorage can itself fail when a browser blocks it, so do it on each use.
const storage: StoreLike = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};
const board = new Leaderboard(storage);
const ghosts = new Ghosts(storage, proRuns);

const address = new URLSearchParams(location.search);
if (address.has('board')) showBoardWindow(board, ghosts);
else if (address.has('card') || address.has('c')) showCardPage(location.hash.slice(1));
else if (address.has('booth')) new Booth(openGame(), board, ghosts, boothLevel(address.get('booth')!));
else if (address.has('play')) new RacePhone(openGame(), storage, address.get('play')!);
else startGame();

/** The game canvas and its sound, with nothing playing yet. */
function openGame(): Phaser.Game {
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
  if (import.meta.env.DEV) Object.assign(window, { game, sound });
  return game;
}

function startGame(): void {
  const game = openGame();
  const progress = new Progress(storage, PER_STAGE);
  const online = new OnlineScores(storage);
  const who = new NameDialog(storage, online, (name) => {
    menu.setName(name);
    flow.playAs(name);
  });
  const menu = new Menu(
    board, online, new Owned(storage), progress,
    (choice) => flow.start(choice), (choice) => flow.party.open(choice), () => who.open(),
  );
  const flow = new Flow(game, menu, board, ghosts, progress, online, who, new Wallets(storage));
  // Runs from a visit without internet.
  void online.send();
  addEventListener('online', () => void online.send());
  // A link from another player leads straight to their room.
  const code = address.get('room');
  if (code) {
    history.replaceState(null, '', location.pathname);
  }
  const join = () => {
    if (code) flow.party.open({ ...menu.chosen, mode: 'together' }, code);
  };
  who.open(join);
  if (import.meta.env.DEV) Object.assign(window, { flow });
}
