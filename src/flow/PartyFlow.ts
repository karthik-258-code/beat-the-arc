import type * as Phaser from 'phaser';
import { arcDistance, type Card } from '../card/card';
import { openCard } from '../card/showCard';
import { LEVELS, PER_STAGE } from '../levels';
import type { GameChoice } from '../menu/Menu';
import {
  cleanCode, CODE_LENGTH, MAX_PLAYERS,
  type Look, type Member, type RoomInfo, type ServerMessage,
} from '../party/protocol';
import { PartyLink } from '../party/PartyLink';
import { RemoteRun } from '../party/RemoteRun';
import type { PlayScene, SceneSetup } from '../scenes/PlayScene';
import type { PartyMode, PartyResult } from '../sim/party';
import { SURFACES } from '../sim/surface';
import { NO_UPGRADES } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { ballById } from '../theme/balls';
import { MODES, modeById } from '../theme/modes';
import { starPic } from '../theme/pictures';
import { placeById, type PlaceId } from '../theme/places';

/** Time to see the last star or the clock run out. */
const RESULT_PAUSE_MS = 1300;
const places = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
/** Names hold only letters, digits and spaces, on the server too. This also keeps typed text safe in the page. */
const safe = (text: string) => text.replace(/[&<>"']/g, '');

/** Meeting other players: make or join a room, wait together, play, and see who won. */
export class PartyFlow {
  private readonly dialog = document.createElement('dialog');
  private link: PartyLink | null = null;
  private room: RoomInfo | null = null;
  private you = 0;
  private run: RemoteRun | null = null;
  private results: { rows: PartyResult[]; members: Member[]; places: string } | null = null;
  /** The level on the screen. The host may already have picked another. */
  private level = 0;
  private place: PlaceId = 'grass';
  private choice!: GameChoice;
  /** A level is on the screen, so the lobby stays out of the way. */
  private inLevel = false;
  private pause = 0;

  constructor(private readonly game: Phaser.Game, private readonly events: {
    name: () => string; onLevel: () => void; onLeave: () => void;
    /** Puts a finished level on the leaderboards. Answers with what to tell the player. */
    save: (place: PlaceId, level: number, result: PartyResult) => Promise<string>;
  }) {
    this.dialog.className = 'flow-panel party';
    this.dialog.setAttribute('aria-label', 'Play with others');
    document.body.append(this.dialog);
    // The start page and the game listen for keys too. Typing a name must not reach them.
    for (const type of ['keydown', 'keyup'] as const) this.dialog.addEventListener(type, (event) => event.stopPropagation());
    this.dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.leave();
    });
    this.dialog.addEventListener('click', (event) => this.press((event.target as HTMLElement).closest('button')));
  }

  /** From opening the room window until going back to the start page. */
  get active(): boolean {
    return this.dialog.open || this.link !== null;
  }

  open(choice: GameChoice, code = ''): void {
    this.choice = choice;
    this.showEntry('', code);
  }

  leave(): void {
    clearTimeout(this.pause);
    this.link?.close();
    this.link = this.room = this.run = this.results = null;
    const wasInLevel = this.inLevel;
    this.inLevel = false;
    if (this.dialog.open) this.dialog.close();
    if (wasInLevel || this.game.scene.isActive('play')) this.events.onLeave();
  }

  private press(button: HTMLButtonElement | null): void {
    if (!button || !this.dialog.contains(button)) return;
    const { do: act, mode, level } = button.dataset;
    if (act === 'leave') this.leave();
    else if (act === 'create') this.connect(null);
    else if (act === 'start') this.link?.send({ t: 'start' });
    else if (act === 'copy') void this.copy(button);
    else if (act === 'card' && this.card) openCard(this.card, this.room?.address);
    else if (this.room && (mode || level)) {
      const { room } = this;
      this.link?.send({ t: 'setup', mode: (mode as PartyMode) ?? room.mode, level: level ? Number(level) : room.level, place: room.place });
    }
  }

  private showEntry(problem = '', code = ''): void {
    const mode = this.choice.mode === 'story' ? 'together' : this.choice.mode;
    this.dialog.innerHTML = `<h2>${modeById(mode).pic}${modeById(mode).name}</h2>
      <p class="problem" role="alert">${safe(problem)}</p>
      <div class="ways">
        <button type="button" class="go" data-do="create">Make a room</button>
        <form><label class="field">Or join with a code
          <input name="code" maxlength="${CODE_LENGTH}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
          <button type="submit" class="go" disabled>Join</button></form>
      </div>
      <div class="panel-actions"><button type="button" class="quiet" data-do="leave">Back</button></div>`;
    const codeInput = this.dialog.querySelector<HTMLInputElement>('[name=code]')!;
    const form = this.dialog.querySelector('form')!;
    codeInput.value = code;
    const check = () => {
      codeInput.value = cleanCode(codeInput.value);
      form.querySelector('button')!.disabled = codeInput.value.length !== CODE_LENGTH;
    };
    codeInput.addEventListener('input', check);
    check();
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (codeInput.value.length === CODE_LENGTH) this.connect(codeInput.value);
    });
    this.show();
    (code ? form.querySelector('button')! : this.dialog.querySelector<HTMLElement>('[data-do=create]')!).focus();
  }

  private connect(code: string | null): void {
    const { choice } = this;
    const look: Look = { name: this.events.name(), ball: choice.ball, power: choice.power };
    for (const button of this.dialog.querySelectorAll('button')) if (button.dataset.do !== 'leave') button.disabled = true;
    this.link?.close();
    this.link = new PartyLink(
      code ? { t: 'join', code, ...look }
        : { t: 'create', mode: choice.mode === 'turns' ? 'turns' : 'together', level: choice.level, place: choice.place, ...look },
      (message) => this.receive(message),
      () => this.lost(this.room ? 'The connection was lost.' : 'The game server cannot be reached.', code ?? ''),
    );
  }

  /** Back to the first window, saying why. */
  private lost(why: string, code = ''): void {
    const again = this.room?.code ?? code;
    this.leave();
    this.showEntry(why, again);
  }

  private receive(message: ServerMessage): void {
    switch (message.t) {
      case 'room':
        this.room = message.room;
        this.you = message.you;
        if (!this.inLevel) this.showLobby();
        break;
      case 'begin':
        this.room = message.room;
        this.begin(message.room);
        break;
      case 'snap':
        this.run?.receive(message);
        break;
      case 'emoji':
        if (this.inLevel) (this.game.scene.getScene('play') as PlayScene).showEmoji(message.id, message.n);
        break;
      case 'over':
        if (!this.inLevel) return;
        this.results = { rows: message.results, members: this.playersNow, places: '' };
        this.card = this.makeCard(message.results);
        void this.save(this.results);
        this.pause = window.setTimeout(() => {
          this.inLevel = false;
          this.showLobby();
        }, RESULT_PAUSE_MS);
        break;
      case 'error':
        this.lost(message.text);
    }
  }

  private playersNow: Member[] = [];
  /** The card of the level that just ended. */
  private card: Card | null = null;

  private makeCard(rows: PartyResult[]): Card | null {
    const race = rows.findIndex((row) => row.id === this.you);
    const mine = rows[race];
    if (!mine?.won) return null;
    const { arc } = (this.game.scene.getScene('play') as PlayScene).extras;
    return {
      name: this.playersNow.find((m) => m.id === this.you)?.name ?? '', ball: this.playersNow.find((m) => m.id === this.you)?.ball ?? 'red',
      place: this.place, level: this.level, difficulty: 'easy', score: mine.score, coins: mine.coins, jumps: mine.jumps, seconds: mine.seconds,
      perfect: 0, combo: 0, race: rows.length > 1 ? race + 1 : 0, distance: arcDistance(arc), arc, knowledge: null,
    };
  }

  private begin(room: RoomInfo): void {
    clearTimeout(this.pause);
    if (this.dialog.open) this.dialog.close();
    this.results = null;
    this.inLevel = true;
    this.playersNow = room.members;
    this.events.onLevel();
    sound.setPlace(room.place);
    this.level = room.level;
    this.place = room.place;
    const level = LEVELS[room.place][room.level];
    this.run = new RemoteRun(level, this.you, SURFACES[room.place], this.link!.send);
    const setup: SceneSetup = {
      ball: room.members.find((m) => m.id === this.you)!.ball, place: room.place, difficulty: 'easy', level, number: room.level + 1,
      upgrades: NO_UPGRADES, owed: 0, power: this.choice.power, ghost: null, side: this.choice.side, demo: false,
      party: { run: this.run, members: room.members, emoji: (n) => this.link?.send({ t: 'emoji', n }) },
    };
    this.game.scene.start('play', setup);
  }

  private async save(results: NonNullable<PartyFlow['results']>): Promise<void> {
    const mine = results.rows.find((row) => row.id === this.you);
    if (!mine?.won || mine.score <= 0) return;
    results.places = await this.events.save(this.place, this.level, mine);
    const line = this.results === results && this.dialog.querySelector('.places');
    if (line) line.innerHTML = results.places;
  }

  /** The waiting room. After a level it starts with who won. */
  private showLobby(): void {
    const { room, you, results } = this;
    if (!room) return;
    const host = room.host === you;
    const hostName = safe(room.members.find((m) => m.id === room.host)?.name ?? '');
    const link = `${room.address ?? location.origin}/?room=${room.code}`;
    const dot = (m?: Member) => `<i style="background:${ballById(m?.ball ?? 'red').main}"></i>`;
    const playing = room.playing.length > 0;
    const next = results && host && room.level + 1 < PER_STAGE;
    const focused = this.dialog.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : {};
    this.dialog.innerHTML = `${results ? this.resultsHtml(results) : `<h2>Room ${room.code}</h2>`}
      <div class="invite">${results ? `<b>Room ${room.code}</b>` : ''}<span>Join on another device: <b class="link">${safe(link)}</b></span>
        <button type="button" class="quiet" data-do="copy">Copy</button></div>
      <ul class="members">${room.members.map((m) => `<li>${dot(m)}<span>${safe(m.name)}${m.id === you ? ' (you)' : ''}</span>${m.id === room.host ? '<small>host</small>' : ''}</li>`).join('')}
        ${room.members.length < MAX_PLAYERS ? `<li class="open">${room.members.length === 1 ? 'Waiting for others' : 'Room for more'}</li>` : ''}</ul>
      <div class="choices" role="group" aria-label="Mode">${MODES.filter((m) => m.id !== 'story').map((m) => `<button type="button" class="quiet" data-mode="${m.id}" aria-pressed="${m.id === room.mode}" ${host ? '' : 'disabled'}>${m.name}</button>`).join('')}</div>
      <div class="choices numbers" role="group" aria-label="Level"><span aria-hidden="true">Level</span>${Array.from({ length: PER_STAGE }, (_, i) => `<button type="button" class="quiet" data-level="${i}" aria-label="Level ${i + 1}" aria-pressed="${i === room.level}" ${host ? '' : 'disabled'}>${i + 1}</button>`).join('')}</div>
      <p class="about">${placeById(room.place).name}. ${room.mode === 'turns' ? 'One jump each, in order.' : 'Everyone jumps whenever they like.'}${next && !playing ? ` Pick level ${room.level + 2} to move on.` : ''}</p>
      <div class="panel-actions"><button type="button" class="quiet" data-do="leave">Leave</button>
        ${playing ? '<p class="wait">A level is on. You join the next one.</p>'
          : host ? `<button type="button" class="go" data-do="start">${results ? 'Play' : 'Start'}</button>` : `<p class="wait">${hostName} starts the level.</p>`}</div>`;
    this.show();
    const again = Object.entries(focused).map(([k, v]) => this.dialog.querySelector<HTMLElement>(`[data-${k}="${v}"]`))[0];
    (again ?? this.dialog.querySelector<HTMLElement>('[data-do=start]') ?? this.dialog.querySelector<HTMLElement>('button'))?.focus();
  }

  private resultsHtml({ rows, members, places: saved }: NonNullable<PartyFlow['results']>): string {
    const name = (id: number) => safe(members.find((m) => m.id === id)?.name ?? 'Gone');
    const best = rows[0];
    const title = !best?.won ? 'Nobody reached the star' : best.id === this.you ? 'You win' : `${name(best.id)} wins`;
    return `<h2>${best?.won ? starPic() : ''}${title}</h2>
      <ol class="results">${rows.map((r, i) => `<li${r.id === this.you ? ' class="mine"' : ''}><span>${places[i]}</span><b>${name(r.id)}</b>
        <small>${r.won ? `${r.coins} coins, ${r.jumps} jumps` : 'no star'}</small><strong>${r.score}</strong></li>`).join('')}</ol>
      <p class="places" aria-live="polite">${saved}</p>
      ${this.card ? '<button type="button" class="quiet card-button" data-do="card">Player card</button>' : ''}`;
  }

  private async copy(button: HTMLButtonElement): Promise<void> {
    const text = this.dialog.querySelector('.link')!;
    try {
      await navigator.clipboard.writeText(text.textContent!);
      button.textContent = 'Copied';
    } catch {
      // Browsers block copying on pages without https, so select it for the player instead.
      getSelection()?.selectAllChildren(text);
    }
  }

  private show(): void {
    if (!this.dialog.open) this.dialog.showModal();
  }
}
