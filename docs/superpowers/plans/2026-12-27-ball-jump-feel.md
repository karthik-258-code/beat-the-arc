# Ball Jump Feel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser build with one ball, one test hill, hold-to-aim jumping and the dashed path, so the owner can judge whether jumping feels good.

**Architecture:** All game rules live in `src/sim/` with no Phaser imports, so they can be tested without a browser. Planck runs the physics at a fixed step. One Phaser scene draws the state and passes input to the simulation.

**Tech Stack:** TypeScript 7.1.2, Phaser 4.3.0, Planck 1.5.1, Vite 8.4.6, Vitest 5.1.2, Node 22.

**Spec:** `docs/superpowers/specs/2026-12-27-ball-game-design.md`

**Scope:** This is build step 1 of the spec. The spec requires the owner to approve the feel before anything else is built, so later steps get their own plans: (2) buildings, coins, star, score; (3) upgrades, shop, three levels; (4) session flow, leaderboard, second screen; (5) art, sound, idle play; (6) long-run test, hosting, submission material.

## Global Constraints

- Power is the same on every jump; only the angle changes.
- The aim swings from flat (0 degrees) to straight up (90) and back, repeating until release.
- The ball can jump only while touching a surface.
- Easy shows the full path to first contact, Medium the first quarter, Hard none.
- Physics uses a fixed step of 1/60 s. The preview uses the same calculation as the real flight.
- Units are meters with y pointing up. Drawing uses 40 pixels per meter.
- All art and names are original. No Riot content.
- The game must run with no internet connection.

## Decisions made here

- A jump replaces the ball's current velocity. This keeps the dashed path honest while the ball is rolling.
- A contact within the last 120 ms counts as touching, so a slightly bouncing ball still responds.
- If the ball leaves the ground for longer than that while aiming, the aim is cancelled without a jump.

## Review Focus

- The window loses focus while aiming: the aim is cancelled and no jump fires. (Task 4)
- The tab stalls and returns with a long frame: the ball does not leap ahead or pass through ground. (Task 3)
- The ball leaves the level: it returns to its last resting place and the jump still counts. (Task 3)
- Mouse and keyboard are pressed together: the first one owns the aim and only one jump fires. (Task 4)
- The player holds for a very long time: the angle stays between 0 and 90. (Task 1)

## Files

| File | Responsibility |
|---|---|
| `src/sim/constants.ts` | Shared numbers |
| `src/sim/aim.ts` | Hold time to angle, angle to velocity |
| `src/sim/preview.ts` | Predicted path and difficulty trimming |
| `src/sim/world.ts` | Planck world, ball, contact, rest, respawn |
| `src/sim/aimInput.ts` | Which input owns the aim; cancel rules |
| `src/levels/testHill.ts` | Test terrain as data |
| `src/scenes/PlayScene.ts` | Drawing and input wiring |
| `src/main.ts`, `index.html` | Startup |

---

### Task 1: Project setup and aiming

**Files:** Create `package.json`, `tsconfig.json`, `index.html`, `.gitignore`, `LICENSE` (MIT), `src/sim/constants.ts`, `src/sim/aim.ts`. Test: `tests/aim.test.ts`.

**Interfaces:**
- Produces: `type Vec = { x: number; y: number }`, `type Dir = 1 | -1`
- Produces: `STEP = 1/60`, `GRAVITY = -20`, `BALL_RADIUS = 0.4`, `BASE_JUMP_SPEED = 14`, `SWING_MS = 900`, `CONTACT_GRACE_MS = 120`, `PIXELS_PER_METER = 40`
- Produces: `aimAngle(heldMs: number): number` in degrees; `jumpVelocity(angleDeg: number, dir: Dir, speed: number): Vec`

- [ ] **Step 1:** Run `git init -b main`, then install exact versions: `npm i -E phaser@4.3.0 planck@1.5.1` and `npm i -D -E vite@8.4.6 vitest@5.1.2 typescript@7.1.2`. Add scripts `dev` (`vite`), `build` (`tsc --noEmit && vite build`) and `test` (`vitest run`). Set `strict: true`.
- [ ] **Step 2: Write the failing test**

```ts
test('aim swings flat, up, and back', () => {
  expect(aimAngle(0)).toBe(0);
  expect(aimAngle(450)).toBeCloseTo(45);
  expect(aimAngle(900)).toBeCloseTo(90);
  expect(aimAngle(1350)).toBeCloseTo(45);
  expect(aimAngle(1800)).toBeCloseTo(0);
});
test('a very long hold stays in range', () => {
  for (const ms of [1e5, 1e7 + 333, 1e9 + 7]) {
    expect(aimAngle(ms)).toBeGreaterThanOrEqual(0);
    expect(aimAngle(ms)).toBeLessThanOrEqual(90);
  }
});
test('power is the same at every angle', () => {
  for (const a of [0, 30, 60, 90]) {
    const v = jumpVelocity(a, 1, 14);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(14);
  }
  expect(jumpVelocity(30, -1, 14).x).toBeCloseTo(-jumpVelocity(30, 1, 14).x);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `aim` module not found.
- [ ] **Step 4:** Implement both functions and the constants.
- [ ] **Step 5:** Run `npm test`. Expected: 3 passed.
- [ ] **Step 6:** Commit: `Set up project and add aiming`

### Task 2: Path preview

**Files:** Create `src/sim/preview.ts`, `src/levels/testHill.ts`. Test: `tests/preview.test.ts`.

**Interfaces:**
- Consumes: Task 1 constants and types
- Produces: `type Level = { ground: Vec[]; spawn: Vec; killY: number }`, `testHill: Level`
- Produces: `predictPath(start: Vec, velocity: Vec, ground: Vec[], maxSteps?: number): Vec[]`, one point per physics step, stopping at first contact; `maxSteps` defaults to 600
- Produces: `type Difficulty = 'easy' | 'medium' | 'hard'`, `visiblePath(path: Vec[], difficulty: Difficulty): Vec[]`

- [ ] **Step 1: Write the failing test**

```ts
const flat = [{ x: -100, y: 0 }, { x: 100, y: 0 }];
const start = { x: 0, y: BALL_RADIUS };
test('45 degrees goes farther than 30 or 70', () => {
  const range = (a: number) =>
    predictPath(start, jumpVelocity(a, 1, 14), flat).at(-1)!.x;
  expect(range(45)).toBeGreaterThan(range(30));
  expect(range(45)).toBeGreaterThan(range(70));
});
test('a steep jump clears a peak that a 45 degree jump hits', () => {
  const peak = [{ x: -100, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 3.5 }, { x: 3, y: 0 }, { x: 100, y: 0 }];
  const end = (a: number) => predictPath(start, jumpVelocity(a, 1, 14), peak).at(-1)!.x;
  expect(end(45)).toBeLessThan(2);
  expect(end(75)).toBeGreaterThan(3);
});
test('difficulty trims the path', () => {
  const p = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0 }));
  expect(visiblePath(p, 'easy')).toHaveLength(40);
  expect(visiblePath(p, 'medium')).toHaveLength(10);
  expect(visiblePath(p, 'hard')).toHaveLength(0);
});
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, `preview` module not found.
- [ ] **Step 3:** Implement. Each step matches Planck's order: `v.y += GRAVITY * STEP`, then `p += v * STEP`. Contact is when the distance from the ball's center to any ground segment is at most `BALL_RADIUS` while moving toward it, so a ball starting on the ground is not stopped at once.
- [ ] **Step 4:** Write `testHill`: flat start, gentle slope, plateau, a sharp upside-down V needing a steep jump, a gap, a flat end, and `killY` 10 m below the lowest ground.
- [ ] **Step 5:** Run `npm test`. Expected: 6 passed.
- [ ] **Step 6:** Commit: `Add path preview and test hill`

### Task 3: Physics world

**Files:** Create `src/sim/world.ts`. Test: `tests/world.test.ts`.

**Interfaces:**
- Consumes: `Level`, `predictPath`, `jumpVelocity`, constants
- Produces: `class BallWorld` with `constructor(level: Level)`, `advance(frameMs: number): void`, `canJump(): boolean`, `jump(angleDeg: number, dir: Dir): boolean`, and read-only `position: Vec`, `velocity: Vec`, `rotation: number`, `jumps: number`, `resting: boolean`

- [ ] **Step 1: Write the failing tests**
  - `preview matches the real flight`: for angles 10 to 85 in steps of 5, let the ball rest, predict, jump, and compare each step before first contact. Every point is within 0.02 m.
  - `cannot jump in the air`: after a jump and 300 ms, `jump(45, 1)` returns `false` and `jumps` stays 1.
  - `a long frame is capped`: `advance(5000)` moves the simulation by at most 5 steps, and the ball stays above the ground.
  - `falling off returns the ball`: jump off the edge and advance until respawn. `position` is within 0.05 m of the last resting place and `jumps` is unchanged by the respawn.
  - `ball comes to rest`: after landing on flat ground, `resting` is true within 4 s.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, `world` module not found.
- [ ] **Step 3:** Implement. Ground is a Planck chain; the ball is a circle with `bullet: true`, no linear damping, angular damping 2, restitution 0.35 and friction 0.8. `advance` uses an accumulator capped at 5 steps. The ball rests when it has been touching ground no steeper than 20 degrees at under 0.25 m/s for 10 steps: zero its velocities and turn off its gravity until the next jump. `jump` sets the velocity, restores gravity and adds 1 to `jumps`.
- [ ] **Step 4:** Run `npm test`. Expected: 11 passed.
- [ ] **Step 5:** Commit: `Add ball physics`

### Task 4: Playable scene

**Files:** Create `src/sim/aimInput.ts`, `src/scenes/PlayScene.ts`, `src/main.ts`. Test: `tests/aimInput.test.ts`.

**Interfaces:**
- Consumes: everything above
- Produces: `class AimInput` with `press(source: 'pointer' | 'key', dir: Dir, now: number, canJump: boolean): void`, `release(source: 'pointer' | 'key', now: number): { angleDeg: number; dir: Dir } | null`, `cancel(): void`, `current(now: number): { angleDeg: number; dir: Dir } | null`

- [ ] **Step 1: Write the failing tests**
  - `press then release gives one jump`: press at 0, release at 450, angle is 45; a second release returns `null`.
  - `first input owns the aim`: pointer press, key press, key release returns `null`, pointer release returns a jump.
  - `cancel fires nothing`: press, cancel, release returns `null`.
  - `cannot start in the air`: press with `canJump` false, release returns `null`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, `aimInput` module not found.
- [ ] **Step 3:** Implement `AimInput`. Run `npm test`. Expected: 15 passed.
- [ ] **Step 4:** Build the scene: ground, ball with a visible spin mark, aim arrow, dashed path through `visiblePath`, jump count, and a camera that follows the ball. Pressing left or right of the ball, or the arrow keys, sets the direction. Window blur, or `canJump()` turning false while aiming, calls `cancel()`. Keys 1, 2 and 3 switch difficulty and R restarts. The canvas scales to fit the window.
- [ ] **Step 5:** Run `npm run build`. Expected: exit code 0.
- [ ] **Step 6:** Run the game in a browser. Check that a jump follows the dashed path, the tall peak needs a steep angle, blur cancels the aim, resizing keeps the ball visible, and the console has no errors.
- [ ] **Step 7:** Commit: `Add playable test scene`

### Task 5: Owner review

- [ ] **Step 1:** The owner opens the project in WebStorm, runs `dev` from there and plays for 5 minutes in each difficulty.
- [ ] **Step 2:** The owner answers: Is the swing too fast or slow? Is the jump too floaty or heavy? Is it fun with no goal? Should Medium show more or less?
- [ ] **Step 3:** Change only `SWING_MS`, `GRAVITY`, `BASE_JUMP_SPEED`, restitution and friction, run `npm test`, and repeat until the owner approves.
- [ ] **Step 4:** Record what the owner decided and how WebStorm was used in `AI_SHOWCASE.md`, for the bonus prize.
- [ ] **Step 5:** Commit: `Tune jump feel`
