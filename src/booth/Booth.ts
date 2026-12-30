import './booth.css';
import type * as Phaser from 'phaser';
import { arcDistance, type Card } from '../card/card';
import { cardHtml, fillCard } from '../card/showCard';
import logo from '../assets/art/logo.webp';
import { levelId, LEVELS, PER_STAGE } from '../levels';
import { PartyLink } from '../party/PartyLink';
import { MAX_PLAYERS, type Member, type RoomInfo, type ServerMessage, type Setup } from '../party/protocol';
import { RemoteRun } from '../party/RemoteRun';
import type { PlayScene, RunExtras, SceneSetup } from '../scenes/PlayScene';
import { PRO, type Ghosts } from '../sim/ghosts';
import type { Leaderboard, Score } from '../sim/leaderboard';
import type { LevelRun } from '../sim/levelRun';
import type { PartyResult } from '../sim/party';
import { SURFACES } from '../sim/surface';
import { ballKnowledge, knowledgeText, type Timing } from '../sim/timing';
import { NO_UPGRADES } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { ballById, type BallId } from '../theme/balls';
import { applyColors } from '../theme/colors';
import { starPic } from '../theme/pictures';
import { placeById, PLACES, type PlaceId } from '../theme/places';
import { qrSvg } from './qr';
import { ReadyClock } from './ReadyClock';
import { EMPTY_TAG, TagPicker } from './TagPicker';

/** Someone who stops playing for this long has walked away. */
const LEFT_MS = 15_000;
const TAG_MS = 30_000;
const RESULT_MS = 14_000;
/** With a card there is a code to scan, so it stays longer. The next race waits for the first part of that. */
const CARD_MS = 30_000;
const CARD_HOLD_MS = 12_000;
const RACE_RESULT_MS = 10_000;
/** The last press of the game must not also close its result. */
const PRESS_GUARD_MS = 900;
const LAST_LOOK_MS = 1300;
const DEMO_PAUSE_MS = 1500;
const RETRY_MS = 5000;
const DEMO_BALLS: BallId[] = ['red', 'gold', 'magma', 'planet', 'disco', 'basket', 'marble'];
const SHOWN_SCORES = 5;
const FIRST = { place: 'grass' as PlaceId, level: 1 };

/** Names hold only letters, digits and spaces, on the server too. This keeps anything else out of the page. */
const safe = (text: string) => text.replace(/[&<>"']/g, '');

type State = 'idle' | 'solo' | 'tag' | 'result' | 'race' | 'raceResult';

/**
 * The big screen at an event. It plays itself until someone presses a key or touches it, gives them one run,
 * and gets ready for the next person. People in line scan its code and race on it from their phones.
 */
export class Booth {
  private state: State = 'idle';
  private readonly root = document.createElement('main');
  private readonly panel = document.createElement('section');
  private readonly line = document.createElement('aside');
  private readonly clock = new ReadyClock();
  private link: PartyLink | null = null;
  private room: RoomInfo | null = null;
  private race: { run: RemoteRun; members: Member[]; place: PlaceId; level: number } | null = null;
  private races = 0;
  /** After a run here, the people in line go first. */
  private lineFirst = false;
  private demos = 0;
  private demoTimer = 0;
  private lastTouch = performance.now();
  private since = performance.now();
  private tag: TagPicker | null = null;
  private lineShown = '';
  private hasCard = false;
  /** The next race was told to go on while the card still shows. */
  private released = false;

  constructor(
    private readonly game: Phaser.Game, private readonly board: Leaderboard, private readonly ghosts: Ghosts,
    /** The level everyone at the booth plays, so their scores can be compared. */
    private readonly solo: { place: PlaceId; level: number },
  ) {
    this.root.className = 'booth';
    this.panel.className = 'booth-panel';
    this.line.className = 'booth-line';
    this.root.append(this.panel, this.line);
    document.body.append(this.root);
    applyColors(ballById('red'), placeById(solo.place));

    for (const type of ['pointerdown', 'pointermove', 'keydown']) addEventListener(type, () => (this.lastTouch = performance.now()), true);
    // Not click: the game stops touches from becoming clicks.
    addEventListener('pointerup', () => this.press());
    addEventListener('keydown', (event) => this.key(event));
    game.events.on('level-done', (run: LevelRun, timings: Timing[], extras: RunExtras) => this.levelDone(run, timings, extras));
    game.events.on('menu', () => this.idle());
    setInterval(() => this.tick(), 250);
    this.connect();
    this.idle();
  }

  private get id(): number {
    return levelId(this.solo.place, this.solo.level);
  }

  /** People waiting for a race, not counting those in one now. */
  private get waiting(): Member[] {
    const { room } = this;
    if (!room?.line) return [];
    return room.line.ids.filter((id) => !room.playing.includes(id)).flatMap((id) => room.members.find((m) => m.id === id) ?? []);
  }

  private get mayPlay(): boolean {
    return !this.lineFirst || !this.waiting.length;
  }

  private to(state: State, card = false): void {
    this.state = state;
    this.since = performance.now();
    this.root.dataset.state = state;
    this.hasCard = card;
    this.released = false;
    this.root.toggleAttribute('data-card', card);
    this.tag = null;
    this.lineShown = '';
    this.link?.send({ t: 'hold', on: this.holding });
  }

  /** The next race waits while someone plays here or scans their card. */
  private get holding(): boolean {
    return this.state === 'solo' || this.state === 'tag' || (this.hasCard && performance.now() - this.since < CARD_HOLD_MS);
  }

  /** Any key or touch means "go on" while no game is running. */
  private press(): void {
    if (performance.now() - this.since < PRESS_GUARD_MS) return;
    if (this.state === 'idle' || this.state === 'result' || this.state === 'raceResult') this.play();
  }

  private key(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    if (this.state === 'tag') {
      if (this.tag!.key(event.key)) event.preventDefault();
      return;
    }
    if (this.state === 'solo' || this.state === 'race') return;
    if (event.code === 'KeyF') {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => {});
    } else if (!['KeyM', 'Escape', 'F5', 'F11', 'F12', 'Tab'].includes(event.code)) this.press();
  }

  private tick(): void {
    const now = performance.now();
    const quiet = now - Math.max(this.lastTouch, this.since);
    if (this.state === 'solo' && quiet > LEFT_MS) this.idle();
    else if (this.state === 'tag' && quiet > TAG_MS) this.idle();
    else if (this.state === 'result' && quiet > (this.hasCard ? CARD_MS : RESULT_MS)) this.idle();
    else if (this.state === 'raceResult' && now - this.since > RACE_RESULT_MS) this.idle();
    if (this.hasCard && !this.released && !this.holding) {
      this.released = true;
      this.link?.send({ t: 'hold', on: false });
    }
    this.showLine();
  }

  /** The game plays itself behind the title. */
  private idle(): void {
    this.race = null;
    this.to('idle');
    this.showIdle();
    this.showDemo();
  }

  private showIdle(): void {
    this.board.reload();
    this.panel.innerHTML = `<img class="booth-logo" src="${logo}" alt="You Don't Know Ball" width="1400" height="669">
      <p class="booth-call" aria-live="polite"></p>
      <p class="booth-about">You have ${LEVELS[this.solo.place][this.solo.level].seconds} seconds to jump to the star. Pick up coins, and use few jumps.</p>
      ${this.scores()}`;
  }

  /** Today's best on the booth level. */
  private scores(mine?: Score): string {
    const top = this.board.top(this.id, 'easy');
    const at = mine ? top.findIndex((s) => s.name === mine.name && s.score === mine.score && s.jumps === mine.jumps && s.seconds === mine.seconds) : -1;
    if (!top.length) return '';
    return `<ol class="booth-scores" aria-label="Best scores">${top.slice(0, Math.max(SHOWN_SCORES, at + 1))
      .map((s, i) => `<li${i === at ? ' data-mine' : ''}><span>${i + 1}</span><b>${s.name}</b><strong>${s.score}</strong></li>`).join('')}</ol>`;
  }

  private showDemo(): void {
    clearTimeout(this.demoTimer);
    const n = this.demos++;
    const { id: place } = PLACES[n % PLACES.length];
    this.start(place, n % PER_STAGE, { ball: DEMO_BALLS[n % DEMO_BALLS.length], demo: true });
  }

  private start(place: PlaceId, level: number, more: Partial<SceneSetup>): void {
    clearTimeout(this.demoTimer);
    sound.setPlace(place);
    const setup: SceneSetup = {
      ball: 'red', place, difficulty: 'easy', level: LEVELS[place][level], number: level + 1, upgrades: NO_UPGRADES, owed: 0,
      power: 'powerball', ghost: null, side: 'left', demo: false, ...more,
    };
    this.game.scene.start('play', setup);
  }

  private play(): void {
    if (!this.mayPlay) return;
    const { place, level } = this.solo;
    this.to('solo');
    (document.activeElement as HTMLElement | null)?.blur();
    this.start(place, level, { ghost: this.ghosts.best(this.id, 'easy'), teach: true });
  }

  private levelDone(run: LevelRun, timings: Timing[], { combo, arc }: RunExtras): void {
    if (this.state === 'idle') {
      this.demoTimer = window.setTimeout(() => this.showDemo(), DEMO_PAUSE_MS);
      return;
    }
    if (this.state !== 'solo') return;
    this.lineFirst = true;
    const won = run.status === 'won';
    const score: Score = { name: EMPTY_TAG, score: won ? run.score : 0, jumps: run.world.jumps, seconds: run.level.seconds - run.secondsLeft };
    const knowledge = ballKnowledge(timings);
    const knowledgeLine = knowledge === null ? '' : `<p>${knowledgeText(knowledge)}</p>`;
    this.board.reload();
    const rank = won ? this.board.rank(this.id, 'easy', score) : null;
    if (rank === null) {
      this.showResult(won ? `You reached the star` : 'Time is up', won ? score : null, knowledgeLine);
      return;
    }
    this.to('tag');
    this.panel.innerHTML = `<h1>${starPic()}${rank === 1 ? 'Best score yet' : `You are number ${rank}`}</h1>
      <p class="booth-points">${score.score}</p><p>${run.coins} coins, ${score.jumps} jumps. Put in three letters for the board.</p>${knowledgeLine}`;
    this.tag = new TagPicker((name) => {
      const named = { ...score, name };
      this.board.add(this.id, 'easy', named);
      this.ghosts.offer(this.id, 'easy', { ...named, track: run.track });
      this.showResult(rank === 1 ? `${name} leads` : `${name} is number ${rank}`, named, '', {
        ...named, ...this.solo, ball: 'red', difficulty: 'easy', coins: run.coins, perfect: combo.perfect, combo: combo.best, race: 0,
        distance: arcDistance(arc), arc, knowledge,
      });
    });
    this.panel.append(this.tag.root);
  }

  private showResult(title: string, score: Score | null, knowledgeLine: string, card?: Card): void {
    this.to('result', !!card);
    if (card) {
      this.panel.innerHTML = `<h1>${starPic()}${title}</h1>${cardHtml(card, this.room?.address ?? location.origin)}${this.scores(score!)}<p class="booth-call" aria-live="polite"></p>`;
      void fillCard(this.panel, card);
      return;
    }
    const best = this.ghosts.best(this.id, 'easy');
    this.panel.innerHTML = `<h1>${score ? starPic() : ''}${title}</h1>
      ${score ? `<p class="booth-points">${score.score}</p>` : '<p>The star was still waiting. Fewer, longer jumps get there faster.</p>'}
      ${knowledgeLine}
      ${this.scores(score ?? undefined) || `<p>${best.name === PRO ? 'The pro' : safe(best.name)} has ${best.score}.</p>`}
      <p class="booth-call" aria-live="polite"></p>`;
  }

  private connect(): void {
    this.room = null;
    this.clock.set(null);
    const lost = () => {
      this.link?.close();
      this.link = null;
      if (this.race) this.idle();
      this.room = null;
      setTimeout(() => this.connect(), RETRY_MS);
    };
    this.link = new PartyLink({ t: 'host', ...this.nextRace() }, (message) => (message.t === 'error' ? lost() : this.receive(message)), lost);
  }

  /** Each race is on another stage. */
  private nextRace(): Setup {
    return { mode: 'together', place: PLACES[this.races % PLACES.length].id, level: 1 + (Math.floor(this.races / PLACES.length) % 3) };
  }

  private receive(message: ServerMessage): void {
    switch (message.t) {
      case 'room': {
        const first = !this.room;
        this.room = message.room;
        this.clock.set(message.room.line?.startsIn ?? null);
        // The connection came back while someone was playing here.
        if (first && this.holding) this.link?.send({ t: 'hold', on: true });
        break;
      }
      case 'begin':
        this.beginRace(message.room);
        break;
      case 'snap':
        this.race?.run.receive(message);
        break;
      case 'emoji':
        if (this.race) (this.game.scene.getScene('play') as PlayScene).showEmoji(message.id, message.n);
        break;
      case 'over':
        this.races++;
        this.link?.send({ t: 'setup', ...this.nextRace() });
        this.endRace(message.results);
    }
  }

  private beginRace(room: RoomInfo): void {
    this.room = room;
    this.clock.set(null);
    this.lineFirst = false;
    this.to('race');
    this.panel.innerHTML = '';
    const { place, level } = room;
    const run = new RemoteRun(LEVELS[place][level], 0, SURFACES[place], () => {});
    const members = room.members.filter((m) => room.playing.includes(m.id));
    this.race = { run, members, place, level };
    this.start(place, level, { party: { run, members, emoji: () => {}, watch: true } });
  }

  private endRace(results: PartyResult[]): void {
    const { race } = this;
    if (!race) return;
    if (!results.length) {
      this.idle();
      return;
    }
    const name = (id: number) => safe(race.members.find((m) => m.id === id)?.name ?? '');
    this.board.reload();
    for (const { id, won, score, jumps, seconds } of results) {
      if (won && score > 0) this.board.add(levelId(race.place, race.level), 'easy', { name: name(id), score, jumps, seconds });
    }
    setTimeout(() => {
      if (this.race !== race) return;
      this.race = null;
      this.to('raceResult');
      this.panel.innerHTML = `<h1>${results[0].won ? `${starPic()}${name(results[0].id)} wins` : 'Nobody reached the star'}</h1>
        <ol class="booth-scores" aria-label="Race result">${results.map((r, i) => `<li><span>${i + 1}</span><i style="background:${ballById(race.members.find((m) => m.id === r.id)?.ball ?? 'red').main}"></i><b>${name(r.id)}</b><small>${r.won ? `${r.coins} coins, ${r.jumps} jumps` : 'no star'}</small><strong>${r.score}</strong></li>`).join('')}</ol>
        <p class="booth-call" aria-live="polite"></p>`;
    }, LAST_LOOK_MS);
  }

  /** The code to scan, who is in line, and when they race. */
  private showLine(): void {
    const call = this.panel.querySelector('.booth-call');
    const seconds = this.clock.seconds;
    const text = this.mayPlay
      ? matchMedia('(pointer: coarse)').matches ? 'Touch to play' : 'Press any key to play'
      : seconds === null ? 'The people in line race next' : `Next race in ${seconds}`;
    if (call && call.textContent !== text) call.textContent = text;

    const { room, waiting } = this;
    const next = waiting.slice(0, MAX_PLAYERS);
    const key = JSON.stringify([room?.code, waiting, seconds, this.state]);
    if (key === this.lineShown) return;
    this.lineShown = key;
    this.line.hidden = !room;
    if (!room) return;
    const link = `${room.address ?? location.origin}/?play=${room.code}`;
    if (this.line.dataset.link !== link) {
      this.line.dataset.link = link;
      this.line.innerHTML = `${qrSvg(link)}<h2></h2><p class="booth-link">${safe(link.replace(/^https?:\/\//, ''))}</p><ol class="booth-next"></ol><p class="booth-more"></p>`;
    }
    this.line.querySelector('h2')!.textContent = this.state === 'race' ? 'Scan to race next' : !waiting.length ? 'Scan to race on this screen' : seconds === null ? 'In line for the next race' : `Race starts in ${seconds}`;
    this.line.querySelector('.booth-next')!.innerHTML = next.map((m) => `<li><i style="background:${ballById(m.ball).main}"></i>${safe(m.name)}</li>`).join('');
    this.line.querySelector('.booth-more')!.textContent = waiting.length > next.length ? `and ${waiting.length - next.length} more in line` : '';
  }
}

/** Reads a level such as `canyon-3` from the address, so staff can choose what everyone plays. */
export function boothLevel(text: string): { place: PlaceId; level: number } {
  const [, id, number] = /^([a-z]+)-(\d+)$/.exec(text) ?? [];
  const place = PLACES.find((p) => p.id === id)?.id;
  const level = Number(number) - 1;
  return place && level >= 0 && level < PER_STAGE ? { place, level } : FIRST;
}
