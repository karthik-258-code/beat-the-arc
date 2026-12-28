import type * as Phaser from 'phaser';
import type { RemoteRun, UsedPower } from '../party/RemoteRun';
import { EMOJIS, FLAG, type Member } from '../party/protocol';
import { BALL_RADIUS, PIXELS_PER_METER as PPM } from '../sim/constants';
import { ballById } from '../theme/balls';
import { BallView } from './BallView';
import { PowerFx } from './PowerFx';

const R = BALL_RADIUS * PPM;
const EMOJI_MS = 2600;
const FONT = '"Barlow Condensed", sans-serif';

type Shown = { view: BallView | null; fx: PowerFx | null; name: Phaser.GameObjects.Text; bubble: Phaser.GameObjects.Container | null };

/** The other players' balls, everyone's names, and the emojis they show. */
export class PartyView {
  private readonly shown = new Map<number, Shown>();

  constructor(private readonly scene: Phaser.Scene, private readonly run: RemoteRun, members: Member[]) {
    for (const { id, name, ball } of members) {
      const mine = id === run.me;
      const view = mine ? null : new BallView(scene, run.level.ground, ballById(ball));
      this.shown.set(id, {
        // This player's own ball is drawn by the game screen.
        view,
        fx: view && new PowerFx(scene, view.texture),
        name: scene.add.text(0, 0, mine ? 'You' : name, {
          fontFamily: FONT, fontStyle: '700', fontSize: '15px', color: mine ? '#ffe27a' : '#ffffff', stroke: '#14181d', strokeThickness: 3,
        }).setOrigin(0.5, 1).setResolution(3).setDepth(2),
        bubble: null,
      });
    }
  }

  /** Shows a power used by someone else. */
  power({ ball, id, at, from }: UsedPower): void {
    this.shown.get(ball)?.fx?.use(id, at, from);
  }

  update(deltaMs: number): void {
    const { balls } = this.run;
    for (const [id, { view, fx, name, bubble }] of this.shown) {
      const ball = balls.find((b) => b.id === id);
      const here = ball !== undefined && !ball.gone;
      name.setVisible(here);
      view?.setVisible(here);
      bubble?.setVisible(here);
      const flags = ball?.state.flags ?? 0;
      if (ball) fx?.update(deltaMs, ball, { x: ball.vx, y: ball.vy }, (flags & FLAG.power) !== 0, (flags & FLAG.bounce) !== 0, here);
      if (!here) continue;
      view?.show(ball, ball.r);
      name.setPosition(ball.x * PPM, -ball.y * PPM - R - 4);
      bubble?.setPosition(ball.x * PPM, -ball.y * PPM - R - 24);
    }
  }

  emoji(id: number, n: number): void {
    const shown = this.shown.get(id);
    if (!shown) return;
    shown.bubble?.destroy();
    const { scene } = this;
    const bubble = scene.add.container(shown.name.x, shown.name.y - 20, [
      scene.add.circle(0, -20, 21, 0xffffff).setStrokeStyle(2.5, 0x14181d),
      scene.add.triangle(0, 4, -6, -4, 6, -4, 0, 5, 0xffffff).setOrigin(0),
      scene.add.text(0, -20, EMOJIS[n], { fontSize: '26px', fontFamily: '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif', padding: { top: 5, bottom: 3 } }).setOrigin(0.5).setResolution(3),
    ]).setDepth(3).setScale(0);
    shown.bubble = bubble;
    scene.tweens.add({ targets: bubble, scale: 1, duration: 260, ease: 'Back.easeOut' });
    scene.tweens.add({
      targets: bubble, alpha: 0, delay: EMOJI_MS, duration: 300,
      onComplete: () => {
        bubble.destroy();
        if (shown.bubble === bubble) shown.bubble = null;
      },
    });
  }
}
