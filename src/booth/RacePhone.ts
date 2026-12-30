import './booth.css';
import '../flow/flow.css';
import type * as Phaser from 'phaser';
import { arcDistance, type Card } from '../card/card';
import { openCard } from '../card/showCard';
import logo from '../assets/art/logo.webp';
import { LEVELS } from '../levels';
import { PartyLink } from '../party/PartyLink';
import { cleanCode, MAX_PLAYERS, type Member, type RoomInfo, type ServerMessage } from '../party/protocol';
import { RemoteRun } from '../party/RemoteRun';
import type { PlayScene } from '../scenes/PlayScene';
import type { StoreLike } from '../sim/leaderboard';
import { cleanName, NAME_LENGTH } from '../sim/names';
import type { PartyResult } from '../sim/party';
import { SURFACES } from '../sim/surface';
import { NO_UPGRADES } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { ballLight, ballSkin } from '../theme/ballArt';
import { ballById, BALLS, type BallId } from '../theme/balls';
import { applyColors } from '../theme/colors';
import { starPic } from '../theme/pictures';
import { placeById } from '../theme/places';
import { ReadyClock } from './ReadyClock';

/** The name used in the rest of the game, if this phone has one. */
const NAME_KEY = 'ball-game.name.v1';
const LAST_LOOK_MS = 1300;
const safe = (text: string) => text.replace(/[&<>"']/g, '');

/** What someone in line sees after scanning the code: a name, a ball, their place in line, then the race. */
export class RacePhone {
  private readonly root = document.createElement('main');
  private readonly clock = new ReadyClock();
  private readonly code: string;
  private ball: BallId = BALLS[Math.floor(Math.random() * BALLS.length)].id;
  private link: PartyLink | null = null;
  private room: RoomInfo | null = null;
  private you = 0;
  private race: { run: RemoteRun; members: Member[] } | null = null;
  private last: { rows: PartyResult[]; members: Member[] } | null = null;
  private pause = 0;
  private card: Card | null = null;
  /** The big screen already picks the next level while this result shows. */
  private raced: Pick<Card, 'place' | 'level'> = { place: 'grass', level: 0 };
  private awake: WakeLockSentinel | null = null;

  constructor(private readonly game: Phaser.Game, private readonly store: StoreLike, code: string) {
    this.code = cleanCode(code);
    this.root.className = 'race-phone';
    document.body.append(this.root);
    // The game listens for keys too. Typing a name must not reach it.
    for (const type of ['keydown', 'keyup'] as const) this.root.addEventListener(type, (event) => event.stopPropagation());
    game.events.on('menu', () => this.leave());
    document.addEventListener('visibilitychange', () => void this.stayAwake());
    setInterval(() => this.showWait(), 250);
    this.showEntry();
  }

  private showEntry(problem = ''): void {
    applyColors(ballById(this.ball), placeById('grass'));
    this.root.hidden = false;
    this.root.innerHTML = `<img class="booth-logo" src="${logo}" alt="You Don't Know Ball" width="1400" height="669">
      <form><p class="race-problem" role="alert">${safe(problem)}</p>
        <label for="who">Your name on the big screen</label>
        <input id="who" maxlength="${NAME_LENGTH * 2}" autocomplete="off" spellcheck="false" required>
        <fieldset><legend>Your ball</legend><div class="race-balls">${BALLS.map((b) => `<label><input type="radio" name="ball" value="${b.id}" aria-label="${b.name}" ${b.id === this.ball ? 'checked' : ''}><span></span></label>`).join('')}</div></fieldset>
        <button type="submit" class="booth-go">Get in line</button></form>`;
    this.root.querySelectorAll('.race-balls span').forEach((span, i) => {
      span.append(...[ballSkin, ballLight].map((art) => {
        const picture = new Image();
        picture.src = art(BALLS[i].id).toDataURL();
        picture.alt = '';
        return picture;
      }));
    });
    const input = this.root.querySelector<HTMLInputElement>('#who')!;
    input.value = this.savedName();
    input.addEventListener('change', () => (input.value = cleanName(input.value)));
    this.root.querySelector('fieldset')!.addEventListener('change', (event) => {
      this.ball = (event.target as HTMLInputElement).value as BallId;
      applyColors(ballById(this.ball), placeById('grass'));
    });
    this.root.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = cleanName(input.value).trim();
      if (name) this.join(name);
      else this.root.querySelector('.race-problem')!.textContent = 'Use letters or numbers.';
    });
  }

  private savedName(): string {
    try {
      return cleanName(this.store.getItem(NAME_KEY) ?? '').trim();
    } catch {
      return '';
    }
  }

  private join(name: string): void {
    try {
      this.store.setItem(NAME_KEY, name);
    } catch {
      // The name still works for this visit.
    }
    this.root.querySelector<HTMLButtonElement>('.booth-go')!.disabled = true;
    this.link = new PartyLink(
      { t: 'join', code: this.code, line: true, name, ball: this.ball, power: 'powerball' },
      (message) => this.receive(message), () => this.leave('The connection was lost. Get in line again.'),
    );
    void this.stayAwake();
  }

  private leave(why = ''): void {
    clearTimeout(this.pause);
    this.link?.close();
    this.link = this.room = this.race = this.last = null;
    this.game.scene.stop('play');
    void this.stayAwake();
    this.showEntry(why);
  }

  /** A phone that goes dark drops out of the line. Browsers allow this only on https pages. */
  private async stayAwake(): Promise<void> {
    if (!this.link || document.hidden) {
      void this.awake?.release();
      this.awake = null;
      return;
    }
    try {
      this.awake ??= await navigator.wakeLock.request('screen');
      this.awake.addEventListener('release', () => (this.awake = null));
    } catch {
      // Not allowed here, so the phone keeps its own setting.
    }
  }

  private receive(message: ServerMessage): void {
    switch (message.t) {
      case 'room':
        this.room = message.room;
        this.you = message.you;
        this.clock.set(message.room.line?.startsIn ?? null);
        this.showWait();
        break;
      case 'begin':
        this.begin(message.room);
        break;
      case 'snap':
        this.race?.run.receive(message);
        break;
      case 'emoji':
        if (this.race) (this.game.scene.getScene('play') as PlayScene).showEmoji(message.id, message.n);
        break;
      case 'over': {
        const { race } = this;
        if (!race) return;
        this.last = { rows: message.results, members: race.members };
        this.card = this.makeCard(message.results, race.members);
        this.pause = window.setTimeout(() => {
          this.race = null;
          this.game.scene.stop('play');
          this.showWait();
        }, LAST_LOOK_MS);
        break;
      }
      case 'error':
        this.leave(message.text);
    }
  }

  private makeCard(rows: PartyResult[], members: Member[]): Card | null {
    const race = rows.findIndex((row) => row.id === this.you);
    const mine = rows[race];
    if (!mine?.won) return null;
    const { arc } = (this.game.scene.getScene('play') as PlayScene).extras;
    return {
      name: members.find((m) => m.id === this.you)?.name ?? '', ball: this.ball, ...this.raced, difficulty: 'easy', score: mine.score, coins: mine.coins,
      jumps: mine.jumps, seconds: mine.seconds, perfect: 0, combo: 0, race: rows.length > 1 ? race + 1 : 0, distance: arcDistance(arc), arc, knowledge: null,
    };
  }

  private begin(room: RoomInfo): void {
    clearTimeout(this.pause);
    this.room = room;
    this.last = null;
    this.root.hidden = true;
    const { place, level } = room;
    this.raced = { place, level };
    // The same place in two races still needs new words.
    this.root.querySelector('.race-last')?.removeAttribute('data-shown');
    const members = room.members.filter((m) => room.playing.includes(m.id));
    const run = new RemoteRun(LEVELS[place][level], this.you, SURFACES[place], this.link!.send);
    this.race = { run, members };
    sound.setPlace(place);
    sound.play('pickup', { gain: 0.6 });
    navigator.vibrate?.(200);
    this.game.scene.start('play', {
      ball: this.ball, place, difficulty: 'easy', level: LEVELS[place][level], number: level + 1, upgrades: NO_UPGRADES, owed: 0,
      power: 'powerball', ghost: null, side: 'left', demo: false, teach: true,
      party: { run, members, emoji: (n: number) => this.link?.send({ t: 'emoji', n }) },
    });
  }

  /** The last race, then this phone's place in line. */
  private showWait(): void {
    const { room, you, last } = this;
    if (!room?.line || this.race) return;
    const ahead = room.line.ids.filter((id) => !room.playing.includes(id)).indexOf(you);
    const { seconds } = this.clock;
    const next = ahead < MAX_PLAYERS;
    const status = room.playing.length ? 'A race is on now. Watch the big screen.'
      : seconds === null ? 'Someone is playing on the big screen. Your race comes next.' : '';
    this.root.hidden = false;
    if (!this.root.querySelector('.race-wait')) {
      this.root.innerHTML = '<section class="race-wait"><div class="race-last"></div><p class="race-place" aria-live="polite"></p><p class="race-count"></p><p class="race-status"></p><button type="button" class="booth-quiet">Leave the line</button></section>';
      this.root.querySelector('.race-wait > button')!.addEventListener('click', () => this.leave());
    }
    const put = (where: string, text: string) => {
      const element = this.root.querySelector(where)!;
      if (element.textContent !== text) element.textContent = text;
    };
    const result = this.root.querySelector<HTMLElement>('.race-last')!;
    const mine = last ? last.rows.findIndex((r) => r.id === you) : -1;
    if (result.dataset.shown !== String(mine)) {
      result.dataset.shown = String(mine);
      const row = last?.rows[mine];
      result.innerHTML = row ? `<h1>${row.won ? starPic() : ''}${mine === 0 && row.won ? 'You win' : `You came ${['1st', '2nd', '3rd', '4th', '5th', '6th'][mine]}`}</h1>
        <p>${row.won ? `${row.score} points, ${row.coins} coins, ${row.jumps} jumps` : 'You did not reach the star this time.'}</p>${this.card ? '<button type="button" class="booth-quiet" data-card>Player card</button>' : ''}` : '';
      result.querySelector('[data-card]')?.addEventListener('click', () => this.card && openCard(this.card));
    }
    put('.race-place', next ? 'You are in the next race' : `${ahead} people are ahead of you`);
    put('.race-count', next && seconds !== null ? String(seconds) : '');
    put('.race-status', status);
  }
}
