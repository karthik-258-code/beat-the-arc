import type { Score, StoreLike } from '../sim/leaderboard';
import { cleanName } from '../sim/names';
import type { Difficulty } from '../sim/preview';

const URL = 'https://zfoeyoaeykzhqyzsfnid.supabase.co/rest/v1/rpc/';
/** Made to be public. It can only call the functions in supabase/migrations. */
const KEY = 'sb_publishable_i06dJn3LxgWHFX_9-drcXg_Y-USNgxa';
const SECRET_KEY = 'ball-game.device.v1';
const WAITING_KEY = 'ball-game.waiting.v1';
const MAX_WAITING = 200;
const PATIENCE_MS = 6000;
const SIGN_INS = ['new', 'ok', 'wrong', 'locked', 'taken'] as const;

export type ScoreLists = Record<Difficulty, Score[]>;
type Run = Score & { level: number; difficulty: Difficulty };
/** A place counting from 1, or why there is none. */
export type Saved = number | 'taken' | 'refused' | 'offline';

/** 'new' means the name was free and now belongs to this player. */
export type SignIn = 'new' | 'ok' | 'wrong' | 'locked' | 'taken' | 'offline';

/** The server answered, but not with yes. */
class Refused extends Error {}

/**
 * The leaderboard shared by everyone. A name belongs to whoever knows its code, on any device.
 * Runs finished without internet wait on this device and are sent later.
 */
export class OnlineScores {
  private secret = '';
  private waiting: Run[];
  private sending: Promise<void> | null = null;
  private readonly answers = new WeakMap<Run, Saved>();

  constructor(private readonly store: StoreLike, private readonly request: typeof fetch = (...args) => fetch(...args)) {
    this.waiting = this.loadWaiting();
  }

  /** Signs in with the name's four-digit code, or takes the name when it is free. */
  async signIn(name: string, code: string): Promise<SignIn> {
    try {
      const answer = await this.call('sign_in', { p_name: name, p_code: code, p_secret: this.deviceSecret() });
      return SIGN_INS.find((known) => known === answer) ?? 'offline';
    } catch {
      return 'offline';
    }
  }

  /** Sends a finished run, or keeps it for later. `level` counts from 0. */
  async save(level: number, difficulty: Difficulty, score: Score): Promise<Saved> {
    const run: Run = { ...score, level, difficulty };
    this.waiting = [...this.waiting, run].slice(-MAX_WAITING);
    this.storeWaiting();
    // A round that is already on may take this run along, or may be failing.
    await this.sending;
    if (this.waiting.includes(run)) await this.send();
    const answer = this.answers.get(run) ?? 'offline';
    this.answers.delete(run);
    return answer;
  }

  /** Sends the runs that are waiting, oldest first. Stops when there is no internet. */
  send(): Promise<void> {
    this.sending ??= this.sendAll().finally(() => (this.sending = null));
    return this.sending;
  }

  /** The best players on a level, or null without internet. */
  async top(level: number): Promise<ScoreLists | null> {
    try {
      const rows = (await this.call('top_scores', { p_level: level + 1 })) as (Score & { difficulty: Difficulty })[];
      const lists: ScoreLists = { easy: [], medium: [], hard: [] };
      for (const { difficulty, name, score, jumps, seconds } of rows) {
        lists[difficulty]?.push({ name: cleanName(String(name)), score: Number(score), jumps: Number(jumps), seconds: Number(seconds) });
      }
      return lists;
    } catch {
      return null;
    }
  }

  private async sendAll(): Promise<void> {
    while (this.waiting.length) {
      const run = this.waiting[0];
      let answer: Saved;
      try {
        const place = Number(await this.call('save_score', {
          p_name: run.name, p_secret: this.deviceSecret(), p_level: run.level + 1, p_difficulty: run.difficulty,
          p_score: run.score, p_jumps: run.jumps, p_seconds: Number(run.seconds.toFixed(2)),
        }));
        answer = place || 'taken';
      } catch (error) {
        if (!(error instanceof Refused)) return;
        // It would be refused every time, so it must not hold up the others.
        answer = 'refused';
      }
      this.waiting = this.waiting.filter((other) => other !== run);
      this.storeWaiting();
      this.answers.set(run, answer);
    }
  }

  private async call(name: string, body: object): Promise<unknown> {
    const response = await this.request(URL + name, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    if (response.ok) return response.json();
    // 400 means the database's own rules said no. Anything else may work later.
    throw response.status === 400 ? new Refused() : new Error(`status ${response.status}`);
  }

  /** Proves that later runs under a name come from a device that signed in to it. */
  private deviceSecret(): string {
    if (this.secret) return this.secret;
    try {
      this.secret = this.store.getItem(SECRET_KEY) ?? '';
    } catch {
      // Storage is blocked: the secret lasts for this visit.
    }
    if (!/^[0-9a-f]{32}$/.test(this.secret)) {
      this.secret = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
      this.write(SECRET_KEY, this.secret);
    }
    return this.secret;
  }

  private loadWaiting(): Run[] {
    try {
      const saved: unknown = JSON.parse(this.store.getItem(WAITING_KEY) ?? '[]');
      return Array.isArray(saved) ? saved.filter(isRun) : [];
    } catch {
      return [];
    }
  }

  private storeWaiting(): void {
    this.write(WAITING_KEY, JSON.stringify(this.waiting));
  }

  private write(key: string, value: string): void {
    try {
      this.store.setItem(key, value);
    } catch {
      // It still works for this visit.
    }
  }
}

function isRun(value: unknown): value is Run {
  const run = value as Run | null;
  return typeof run === 'object' && run !== null && typeof run.name === 'string' && typeof run.difficulty === 'string' &&
    [run.level, run.score, run.jumps, run.seconds].every((n) => Number.isFinite(n));
}
