import { Chain, Circle, Settings, Vec2, World, type Body } from 'planck';
import type { Level } from '../levels/testHill';
import { jumpVelocity } from './aim';
import {
  BALL_RADIUS, BASE_JUMP_SPEED, CONTACT_GRACE_MS, GRAVITY, STEP, type Dir, type Vec,
} from './constants';
import { SURFACES, type Surface } from './surface';

/** Landings slower than this do not bounce, so the player is not left waiting on tiny hops. */
Settings.velocityThreshold = 2.5;

const MAX_STEPS_PER_FRAME = 5;
const GRACE_STEPS = Math.round(CONTACT_GRACE_MS / 1000 / STEP);
const REST_SPEED = 0.25;
const REST_STEPS = 10;
/** Unbroken contact needed before a new aim can start, so it does not flicker between bounces. */
const SETTLE_STEPS = 6;
const MAX_PREVIEW_STEPS = 600;
/** Contacts this soon after launch are the ball scraping off a slope or wall it leans on. */
const LAUNCH_STEPS = 10;
/** A launch that never leaves the ground is only previewed this far. */
const MAX_PREVIEW_ROLL_STEPS = 30;

export class BallWorld {
  jumps = 0;
  resting = false;

  private readonly world = new World({ gravity: new Vec2(0, GRAVITY) });
  private readonly ball: Body;
  private readonly level: Level;
  private readonly surface: Surface;
  private accumulator = 0;
  private stepsSinceContact = Infinity;
  private stepsSinceJump = Infinity;
  private slowSteps = 0;
  private contactSteps = 0;
  private lastRest: Vec;
  private previous: Vec;

  constructor(level: Level, surface: Surface = SURFACES.grass) {
    this.level = level;
    this.surface = surface;
    const { friction, bounce } = surface;
    this.lastRest = { ...level.spawn };
    this.previous = { ...level.spawn };
    this.world.createBody().createFixture({
      shape: new Chain(level.ground.map((p) => new Vec2(p.x, p.y))),
      friction,
    });
    this.ball = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(level.spawn.x, level.spawn.y),
      bullet: true,
      allowSleep: false,
    });
    this.ball.createFixture({ shape: new Circle(BALL_RADIUS), density: 1, friction, restitution: bounce });
    // A rubber ball is hollow, so its weight sits at the rim and it is harder to spin than a disc.
    const mass = this.ball.getMass();
    this.ball.setMassData({ mass, center: new Vec2(0, 0), I: (2 / 3) * mass * BALL_RADIUS ** 2 });
  }

  get position(): Vec {
    const p = this.ball.getPosition();
    return { x: p.x, y: p.y };
  }

  /** Position blended between the last two steps, so drawing is smooth on any screen. */
  get drawPosition(): Vec {
    const t = this.accumulator / STEP;
    const p = this.ball.getPosition();
    return {
      x: this.previous.x + (p.x - this.previous.x) * t,
      y: this.previous.y + (p.y - this.previous.y) * t,
    };
  }

  get velocity(): Vec {
    const v = this.ball.getLinearVelocity();
    return { x: v.x, y: v.y };
  }

  get rotation(): number {
    return this.ball.getAngle();
  }

  advance(frameMs: number): void {
    this.accumulator = Math.min(this.accumulator + frameMs / 1000, STEP * MAX_STEPS_PER_FRAME);
    // The small margin keeps rounding from dropping a step when frameMs equals one step.
    while (this.accumulator >= STEP - 1e-9) {
      this.accumulator = Math.max(0, this.accumulator - STEP);
      this.step();
    }
  }

  canJump(): boolean {
    return this.resting || this.stepsSinceContact <= GRACE_STEPS;
  }

  get touching(): boolean {
    return this.resting || this.stepsSinceContact === 0;
  }

  /** On the ground and no longer bouncing. */
  get settled(): boolean {
    return this.resting || this.contactSteps >= SETTLE_STEPS;
  }

  jump(angleDeg: number, dir: Dir): boolean {
    if (!this.canJump()) return false;
    this.launch(angleDeg, dir);
    this.jumps++;
    return true;
  }

  /**
   * Where a jump would take the ball, one point per step, ending at the first contact after
   * it leaves the ground. It runs a copy of the real physics, so it cannot drift from it.
   */
  predict(angleDeg: number, dir: Dir): Vec[] {
    const copy = new BallWorld({ ...this.level, spawn: this.position }, this.surface);
    copy.ball.setAngle(this.ball.getAngle());
    copy.ball.setAngularVelocity(this.ball.getAngularVelocity());
    copy.launch(angleDeg, dir);

    const path = [this.position];
    let airborne = false;
    for (let i = 0; i < MAX_PREVIEW_STEPS; i++) {
      copy.step();
      if (copy.stepsSinceJump === Infinity) break; // fell off and was returned
      path.push(copy.position);
      const touching = copy.groundNormal() !== null;
      if (airborne && touching) break;
      if (!touching && i >= LAUNCH_STEPS) airborne = true;
      if (!airborne && i >= MAX_PREVIEW_ROLL_STEPS) break;
    }
    return path;
  }

  private launch(angleDeg: number, dir: Dir): void {
    const v = jumpVelocity(angleDeg, dir, BASE_JUMP_SPEED);
    this.wake();
    this.ball.setLinearVelocity(new Vec2(v.x, v.y));
    this.stepsSinceContact = Infinity;
    this.stepsSinceJump = 0;
    this.contactSteps = 0;
  }

  private step(): void {
    this.previous = this.position;
    const normal = this.groundNormal();
    const slope = this.groundSlope();
    const holds = slope !== null && slope <= this.surface.holdSlopeDeg;
    // Contact lingers for a moment after a jump. The ball counts as flying from the start.
    const grounded = normal !== null && this.stepsSinceJump > GRACE_STEPS;
    if (!this.resting) {
      // On a slope it can hold, cancel the downhill pull so the ball rolls to a stop.
      if (holds && grounded) this.cancelDownhillPull();
      if (grounded) this.applyRollDrag(normal);
      else this.ball.applyForceToCenter(new Vec2(this.ball.getMass() * this.surface.wind, 0));
    }
    this.world.step(STEP);
    this.stepsSinceJump++;

    if (this.position.y < this.level.killY) {
      this.respawn();
      return;
    }
    // Just after a jump the old contact can linger; it must not allow a second jump.
    const touching = this.stepsSinceJump > GRACE_STEPS && this.groundSlope() !== null;
    this.stepsSinceContact = touching ? 0 : this.stepsSinceContact + 1;
    this.contactSteps = touching ? this.contactSteps + 1 : 0;
    if (this.resting) return;

    const slow = this.ball.getLinearVelocity().length() < REST_SPEED;
    this.slowSteps = touching && holds && slow ? this.slowSteps + 1 : 0;
    if (this.slowSteps >= REST_STEPS) this.rest();
  }

  /** Angle of the flattest ground being touched, in degrees, or null in the air. */
  private groundSlope(): number | null {
    const n = this.groundNormal();
    return n && (Math.acos(Math.min(1, n.y)) * 180) / Math.PI;
  }

  private groundNormal(): Vec | null {
    let best: Vec | null = null;
    for (let edge = this.ball.getContactList(); edge; edge = edge.next ?? null) {
      if (!edge.contact.isTouching()) continue;
      const manifold = edge.contact.getWorldManifold(null);
      if (!manifold) continue;
      const sign = edge.contact.getFixtureB().getBody() === this.ball ? 1 : -1;
      const n = { x: manifold.normal.x * sign, y: manifold.normal.y * sign };
      if (!best || n.y > best.y) best = n;
    }
    return best;
  }

  private cancelDownhillPull(): void {
    const n = this.groundNormal();
    if (!n) return;
    const mass = this.ball.getMass();
    const along = GRAVITY * n.x;
    // Gravity along the surface tangent (n.y, -n.x), reversed.
    this.ball.applyForceToCenter(new Vec2(mass * along * n.y, -mass * along * n.x));
  }

  /**
   * Rolling resistance: takes the same amount off the speed every step, whatever the speed is,
   * and never turns the ball around. Spin drops with it, so a rolling ball keeps rolling cleanly.
   */
  private applyRollDrag(n: Vec): void {
    const loss = this.surface.rollDrag * Math.max(0, n.y) * STEP;
    const v = this.ball.getLinearVelocity();
    const along = v.x * n.y - v.y * n.x;
    const change = toward0(along, loss) - along;
    this.ball.setLinearVelocity(new Vec2(v.x + change * n.y, v.y - change * n.x));
    this.ball.setAngularVelocity(toward0(this.ball.getAngularVelocity(), loss / BALL_RADIUS));
  }

  private rest(): void {
    this.resting = true;
    this.ball.setLinearVelocity(new Vec2(0, 0));
    this.ball.setAngularVelocity(0);
    this.ball.setGravityScale(0);
    this.lastRest = this.position;
  }

  private wake(): void {
    this.resting = false;
    this.slowSteps = 0;
    this.ball.setGravityScale(1);
    this.ball.setAwake(true);
  }

  private respawn(): void {
    this.ball.setPosition(new Vec2(this.lastRest.x, this.lastRest.y));
    this.rest();
    this.previous = this.position;
    this.stepsSinceJump = Infinity;
  }
}

function toward0(value: number, amount: number): number {
  return Math.sign(value) * Math.max(0, Math.abs(value) - amount);
}
