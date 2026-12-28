import { controls } from '../controls/Controls';
import { speakerPic } from '../theme/pictures';
import type { PlaceId } from '../theme/places';

const FILES = import.meta.glob<string>('../assets/sound/*.mp3', { eager: true, query: '?url', import: 'default' });
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]));

/** Seconds until a song starts again. The file is longer: its last chord rings over the new start. */
const SONG_SECONDS: Record<PlaceId, number> = { grass: 36.2264, sand: 34.2857, canyon: 32.7273, clouds: 34.2857, ice: 31.3043, lava: 32.5424, moon: 26.6667 };
/** How bright rolling sounds, how loud it is, and how loud and high the moving air is. */
const AIR: Record<PlaceId, { bright: number; roll: number; wind: number; pitch: number }> = {
  grass: { bright: 900, roll: 0.2, wind: 0.045, pitch: 380 },
  sand: { bright: 700, roll: 0.24, wind: 0.08, pitch: 520 },
  canyon: { bright: 520, roll: 0.2, wind: 0.17, pitch: 380 },
  clouds: { bright: 600, roll: 0.08, wind: 0.13, pitch: 560 },
  ice: { bright: 1500, roll: 0.1, wind: 0.09, pitch: 620 },
  lava: { bright: 420, roll: 0.22, wind: 0.12, pitch: 180 },
  moon: { bright: 650, roll: 0.12, wind: 0, pitch: 300 },
};
const MUTE_KEY = 'ball-game.muted.v1';
const MUSIC_LEVEL = 0.32;
/** Half steps above the first note, along a cheerful scale. */
const COMBO_NOTES = [0, 2, 4, 7, 9, 12];

type Options = { gain?: number; rate?: number; delay?: number };

/**
 * All sound in the game. Sounds with several takes, such as `coin-1` to `coin-4`, are played by
 * their shared name. A different take, pitch and loudness each time keeps them from sounding canned.
 */
class Sound {
  muted = false;
  private context: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  /** Lifts the high notes of the music during a combo. */
  private shine!: BiquadFilterNode;
  private readonly buffers = new Map<string, Promise<AudioBuffer>>();
  private readonly lastTake = new Map<string, number>();
  private readonly buttons = new Set<HTMLButtonElement>();
  private place: PlaceId | null = null;
  private song: { place: PlaceId; bus: GainNode; next: number; buffer: AudioBuffer | null } | null = null;
  private roll: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private breeze: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private nextBird = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      // Storage is blocked: start with sound on.
    }
  }

  /** Browsers allow sound only after the player touches the page, so wait for that. */
  listen(): void {
    const wake = () => {
      this.open();
      if (this.context!.state !== 'running' && !document.hidden) void this.context!.resume();
    };
    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, wake, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.context?.suspend();
      else void this.context?.resume();
    });
    addEventListener('keydown', (event) => {
      const typing = event.target instanceof HTMLInputElement && event.target.type !== 'radio';
      if (controls.actionFor(event.code) === 'sound' && !typing && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) this.toggle();
    });
    document.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest?.('button');
      if (button && !button.dataset.buy) this.play('click', { gain: 0.5 });
    });
    setInterval(() => this.tick(), 400);
  }

  toggle(): void {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // The choice still works for this visit.
    }
    if (this.context) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.context.currentTime, 0.03);
    this.buttons.forEach((button) => this.label(button));
  }

  /** Makes any button a sound switch. */
  bind(button: HTMLButtonElement): void {
    for (const old of this.buttons) if (!old.isConnected) this.buttons.delete(old);
    this.buttons.add(button);
    this.label(button);
    button.addEventListener('click', () => this.toggle());
  }

  play(name: string, { gain = 1, rate = 1, delay = 0 }: Options = {}): void {
    const { context } = this;
    if (!context || context.state !== 'running' || this.muted) return;
    const asked = context.currentTime;
    void this.load(this.pick(name)).then((buffer) => {
      // Loading took too long: a late bounce is worse than none.
      if (context.currentTime - asked > 0.15) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
      const level = context.createGain();
      level.gain.value = gain * (0.88 + Math.random() * 0.12);
      source.connect(level).connect(this.master);
      source.start(context.currentTime + delay);
    }).catch(() => {});
  }

  /** Perfect jumps in a row: each plays a higher note, and the music gets louder and brighter. */
  setCombo(row: number): void {
    if (row) this.play('pickup', { gain: 0.32, rate: 2 ** (COMBO_NOTES[Math.min(row, COMBO_NOTES.length) - 1] / 12) });
    if (!this.context) return;
    const now = this.context.currentTime;
    const lift = Math.max(0, Math.min(6, row) - 1);
    this.musicBus.gain.setTargetAtTime(MUSIC_LEVEL * (1 + lift * 0.12), now, 0.25);
    this.shine.gain.setTargetAtTime(lift * 1.6, now, 0.25);
  }

  /** The song and air of a place. */
  setPlace(place: PlaceId): void {
    this.place = place;
    if (this.context) this.changeSong();
  }

  /** Rolling, from the ball's speed on the ground. Zero is silent. */
  setRoll(speed: number): void {
    if (!this.roll || !this.context) return;
    const now = this.context.currentTime;
    const amount = Math.min(1, speed / 12);
    const { bright, roll } = AIR[this.place ?? 'grass'];
    this.roll.gain.gain.setTargetAtTime(amount ** 1.3 * roll, now, 0.05);
    this.roll.filter.frequency.setTargetAtTime(bright * (0.4 + amount), now, 0.05);
  }

  private open(): void {
    if (this.context) return;
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    // Keeps a pile of smashing blocks from crackling.
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -8;
    limit.ratio.value = 8;
    limit.attack.value = 0.002;
    this.master.connect(limit).connect(context.destination);
    this.musicBus = context.createGain();
    this.musicBus.gain.value = MUSIC_LEVEL;
    this.shine = context.createBiquadFilter();
    this.shine.type = 'highshelf';
    this.shine.frequency.value = 2200;
    this.musicBus.connect(this.shine).connect(this.master);
    this.roll = this.noise(0.9);
    this.breeze = this.noise(0.5);
    for (const name of URLS.keys()) if (!name.startsWith('music-')) void this.load(name).catch(() => {});
    if (this.place) this.changeSong();
  }

  /** Endless soft noise for rolling and wind. */
  private noise(q: number): { gain: GainNode; filter: BiquadFilterNode } {
    const context = this.context!;
    const buffer = context.createBuffer(1, context.sampleRate * 7, context.sampleRate);
    const data = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      low = low * 0.96 + (Math.random() * 2 - 1) * 0.12;
      data[i] = low;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return { gain, filter };
  }

  private changeSong(): void {
    const context = this.context!;
    const place = this.place!;
    if (this.song?.place === place) return;
    this.song?.bus.gain.setTargetAtTime(0, context.currentTime, 0.4);
    const old = this.song;
    if (old) setTimeout(() => old.bus.disconnect(), 4000);
    const bus = context.createGain();
    bus.connect(this.musicBus);
    const song = { place, bus, next: 0, buffer: null as AudioBuffer | null };
    this.song = song;
    void this.load(`music-${place}`).then((buffer) => {
      song.buffer = buffer;
      song.next = context.currentTime + 0.1;
      this.tick();
    }).catch(() => {});
  }

  /** Queues the next pass of the song, and lets the air of the place rise and fall. */
  private tick(): void {
    const { context, song, breeze } = this;
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    if (song?.buffer && song.next - now < 2) {
      const source = context.createBufferSource();
      source.buffer = song.buffer;
      source.connect(song.bus);
      source.start(Math.max(now, song.next));
      song.next = Math.max(now, song.next) + SONG_SECONDS[song.place];
    }
    if (breeze && this.place) {
      const { wind, pitch } = AIR[this.place];
      const gust = 0.6 + 0.4 * Math.sin(now * 0.41) * Math.sin(now * 0.17 + 1);
      breeze.gain.gain.setTargetAtTime(wind * gust, now, 0.8);
      breeze.filter.frequency.setTargetAtTime(pitch * (0.7 + gust * 0.6), now, 0.8);
    }
    if (this.place === 'grass' && now > this.nextBird) {
      if (this.nextBird > 0) this.play('bird', { gain: 0.05 + Math.random() * 0.1, rate: 0.9 + Math.random() * 0.2 });
      this.nextBird = now + 5 + Math.random() * 12;
    }
  }

  /** Any take but the last one. */
  private pick(name: string): string {
    if (URLS.has(name)) return name;
    let takes = 0;
    while (URLS.has(`${name}-${takes + 1}`)) takes++;
    const last = this.lastTake.get(name) ?? 0;
    const take = ((last + Math.floor(Math.random() * Math.max(1, takes - 1))) % Math.max(1, takes)) + 1;
    this.lastTake.set(name, take);
    return `${name}-${take}`;
  }

  private load(name: string): Promise<AudioBuffer> {
    let buffer = this.buffers.get(name);
    if (!buffer) {
      buffer = fetch(URLS.get(name)!).then((r) => r.arrayBuffer()).then((data) => this.context!.decodeAudioData(data));
      buffer.catch(() => this.buffers.delete(name));
      this.buffers.set(name, buffer);
    }
    return buffer;
  }

  private label(button: HTMLButtonElement): void {
    button.innerHTML = `${speakerPic(!this.muted)}<span>Sound</span>`;
    button.setAttribute('aria-label', this.muted ? 'Turn sound on' : 'Turn sound off');
  }
}

export const sound = new Sound();
