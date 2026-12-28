import { Box, Chain, Circle, Settings, Vec2, World, type Body, type Contact } from 'planck';
import type { Block, Level } from '../levels/testHill';
import { jumpVelocity } from './aim';
import {
  BALL_RADIUS, CONTACT_GRACE_MS, GRAVITY, STEP, type Dir, type Vec,
} from './constants';
import { MAX_BURST_SPEED, POWERBALL_BOOST, SPEED_BURST, SUPER_BOUNCE } from './powerups';
import { SURFACES, type Surface } from './surface';
import { BASE_BALL, type BallStats } from './upgrades';

/** Landings slower than this do not bounce, so the player is not left waiting on tiny hops. */
Settings.velocityThreshold = 2.5;

const MAX_STEPS_PER_FRAME = 5;
const GRACE_STEPS = Math.round(CONTACT_GRACE_MS / 1000 / STEP);
const REST_SPEED = 0.25;
const REST_STEPS = 10;
/** Unbroken contact needed before a new aim can start, so it does not flicker between bounces. */
const SETTLE_STEPS = 6;
/** Steepest place, in degrees, that a fallen ball may be put back on. */
const MAX_RETURN_SLOPE = 60;
const MAX_PREVIEW_STEPS = 600;
/** Contacts this soon after launch are the ball scraping off a slope or wall it leans on. */
const LAUNCH_STEPS = 10;
/** A launch that never leaves the ground is only previewed this far. */
const MAX_PREVIEW_ROLL_STEPS = 30;

export class BallWorld {
  jumps = 0;
  resting = false;
  /** The next jump is a Powerball jump. */
  powerArmed = false;
  /** The next landing is a Super bounce. */
  bounceArmed = false;
  /** Runs after every physics step. */
  afterStep: (() => void) | null = null;

  private readonly world: World;
  private readonly land: Body;
  private readonly ball: Body;
  private readonly level: Level;
  private readonly surface: Surface;
  private readonly stats: BallStats;
  /** Where the last jump started, for Rewind. */
  private jumpedFrom: Vec | null = null;
  private readonly blockBodies: Set<Body>;
  /** Blocks hit hard enough during the current step. */
  private readonly breaking = new Set<Body>();
  private smashed: Required<Block>[] = [];
  private impact = 0;
  private accumulator = 0;
  private stepsSinceContact = Infinity;
  private stepsSinceJump = Infinity;
  private slowSteps = 0;
  /** On ground flat enough to stop on, when the step began. */
  private holds = false;
  private contactSteps = 0;
  private lastRest: Vec;
  private previous: Vec;

  /** Given another ball's world, this ball joins it: same land and buildings, and the balls can hit each other. */
  constructor(level: Level, surface: Surface = SURFACES.grass, stats: BallStats = BASE_BALL, beside?: BallWorld) {
    this.level = level;
    this.stats = stats;
    this.surface = surface;
    const { friction, bounce } = surface;
    this.lastRest = { ...level.spawn };
    this.previous = { ...level.spawn };
    this.world = beside?.world ?? new World({ gravity: new Vec2(0, GRAVITY * surface.gravity) });
    this.blockBodies = beside?.blockBodies ?? new Set();
    this.land = beside?.land ?? this.world.createBody();
    if (!beside) {
      this.land.createFixture({ shape: new Chain(level.ground.map((p) => new Vec2(p.x, p.y))), friction });
      for (const block of level.blocks ?? []) this.addBlock(block, 'dynamic');
    }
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
    this.world.on('pre-solve', (contact) => {
      this.checkSmash(contact);
      this.noteImpact(contact);
      this.checkSuperBounce(contact);
    });
  }

  get blocks(): Required<Block>[] {
    return [...this.blockBodies].map(blockOf);
  }

  /** Blocks broken since the last call, for drawing the debris. */
  takeSmashed(): Required<Block>[] {
    const taken = this.smashed;
    this.smashed = [];
    return taken;
  }

  /** Speed of the hardest hit since the last call, in m/s, for sound. */
  takeImpact(): number {
    const { impact } = this;
    this.impact = 0;
    return impact;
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
      BallWorld.step([this]);
    }
  }

  /** One step for balls that share a world. */
  static step(balls: BallWorld[]): void {
    for (const ball of balls) ball.beforeStep();
    balls[0]?.world.step(STEP);
    for (const ball of balls) ball.finishStep();
    for (const ball of balls) ball.afterStep?.();
  }

  /** Takes the ball out, so the others pass through where it was. */
  leave(): void {
    this.ball.setActive(false);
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
    // After a fall the ball comes back to where it last jumped from.
    // The wall of a gap does not count: from there it could never get out.
    if (this.onGround() && (this.resting || (this.groundSlope() ?? 90) <= MAX_RETURN_SLOPE)) this.lastRest = this.position;
    this.jumpedFrom = this.lastRest;
    this.launch(angleDeg, dir);
    this.powerArmed = false;
    this.jumps++;
    return true;
  }

  /** Jumps again while flying. It is not counted as a jump. */
  airJump(angleDeg: number, dir: Dir): boolean {
    if (this.canJump()) return false;
    this.launch(angleDeg, dir);
    return true;
  }

  /** Puts the ball back where its last jump started. */
  rewind(): boolean {
    if (!this.jumpedFrom) return false;
    this.lastRest = this.jumpedFrom;
    this.respawn();
    return true;
  }

  /** Speeds the ball up the way it is already going. */
  burst(): boolean {
    const v = this.ball.getLinearVelocity();
    const speed = v.length();
    if (this.resting || speed < 0.5) return false;
    const grow = Math.max(1, Math.min(MAX_BURST_SPEED, speed + SPEED_BURST) / speed);
    this.ball.setLinearVelocity(new Vec2(v.x * grow, v.y * grow));
    return true;
  }

  /**
   * Where a jump would take the ball, one point per step, ending at the first contact after
   * it leaves the ground. It runs a copy of the real physics, so it cannot drift from it.
   */
  predict(angleDeg: number, dir: Dir): Vec[] {
    const copy = this.freeze();
    copy.launch(angleDeg, dir);

    const path = [this.position];
    let airborne = false;
    for (let i = 0; i < MAX_PREVIEW_STEPS; i++) {
      copy.beforeStep();
      copy.world.step(STEP);
      copy.finishStep();
      if (copy.stepsSinceJump === Infinity) break; // fell off and was returned
      path.push(copy.position);
      const touching = copy.groundNormal() !== null;
      if (airborne && touching) break;
      if (!touching && i >= LAUNCH_STEPS) airborne = true;
      if (!airborne && i >= MAX_PREVIEW_ROLL_STEPS) break;
    }
    return path;
  }

  /** A copy to try jumps from later, whatever the real ball does by then. Its buildings never move. */
  freeze(): BallWorld {
    const copy = new BallWorld({ ...this.level, spawn: this.position, blocks: [] }, this.surface, this.stats);
    copy.powerArmed = this.powerArmed;
    for (const block of this.blocks) copy.addBlock(block, 'static');
    copy.ball.setAngle(this.ball.getAngle());
    copy.ball.setAngularVelocity(this.ball.getAngularVelocity());
    return copy;
  }

  private launch(angleDeg: number, dir: Dir): void {
    const v = jumpVelocity(angleDeg, dir, this.stats.jumpSpeed * (this.powerArmed ? POWERBALL_BOOST : 1));
    this.wake();
    this.ball.setLinearVelocity(new Vec2(v.x, v.y));
    this.stepsSinceContact = Infinity;
    this.stepsSinceJump = 0;
    this.contactSteps = 0;
  }

  private beforeStep(): void {
    this.previous = this.position;
    const normal = this.groundNormal();
    const slope = this.groundSlope();
    this.holds = slope !== null && slope <= this.surface.holdSlopeDeg;
    // Contact lingers for a moment after a jump. The ball counts as flying from the start.
    const grounded = normal !== null && this.stepsSinceJump > GRACE_STEPS;
    if (!this.resting) {
      // On a slope it can hold, cancel the downhill pull so the ball rolls to a stop.
      if (this.holds && grounded) this.cancelDownhillPull();
      if (grounded) this.applyRollDrag(normal);
      else this.ball.applyForceToCenter(new Vec2(this.ball.getMass() * this.surface.wind, 0));
    }
  }

  private finishStep(): void {
    this.stepsSinceJump++;
    this.clearBroken();
    // Something pushed the resting ball, or a block it leaned on moved.
    if (this.resting && this.ball.getLinearVelocity().length() > REST_SPEED) this.wake();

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
    this.slowSteps = touching && this.holds && slow && this.onGround() ? this.slowSteps + 1 : 0;
    if (this.slowSteps >= REST_STEPS) this.rest();
  }

  /** Angle of the flattest ground being touched, in degrees, or null in the air. */
  private groundSlope(): number | null {
    const n = this.groundNormal();
    return n && (Math.acos(Math.min(1, n.y)) * 180) / Math.PI;
  }

  /** Touching the land itself rather than only a building block or another ball. */
  private onGround(): boolean {
    if (this.resting) return true;
    for (let edge = this.ball.getContactList(); edge; edge = edge.next ?? null) {
      if (edge.contact.isTouching() && edge.other === this.land) return true;
    }
    return false;
  }

  private addBlock(block: Block, type: 'dynamic' | 'static'): void {
    const body = this.world.createBody({
      type, position: new Vec2(block.x, block.y), angle: block.angle ?? 0, awake: false,
    });
    body.createFixture({ shape: new Box(0.5, 0.5), density: 0.5, friction: 0.6 });
    this.blockBodies.add(body);
  }

  /** A hard hit breaks the block instead of bouncing the ball off it. */
  private checkSmash(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    if (a !== this.ball && b !== this.ball) return;
    const block = a === this.ball ? b : a;
    if (!this.blockBodies.has(block) || !block.isDynamic()) return;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return;
    const v = this.ball.getLinearVelocity();
    const u = block.getLinearVelocity();
    const hit = Math.abs((v.x - u.x) * normal.x + (v.y - u.y) * normal.y);
    if (hit < this.stats.smashSpeed && !this.breaking.has(block)) return;
    this.breaking.add(block);
    contact.setEnabled(false);
  }

  private noteImpact(contact: Contact): void {
    const isB = contact.getFixtureB().getBody() === this.ball;
    if (!contact.isEnabled() || (!isB && contact.getFixtureA().getBody() !== this.ball)) return;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return;
    // The normal points from A to B. Only moving into the other thing is a hit.
    const v = this.ball.getLinearVelocity();
    const u = (isB ? contact.getFixtureA() : contact.getFixtureB()).getBody().getLinearVelocity();
    const into = ((v.x - u.x) * normal.x + (v.y - u.y) * normal.y) * (isB ? -1 : 1);
    this.impact = Math.max(this.impact, into);
  }

  private checkSuperBounce(contact: Contact): void {
    // Scraping off the ground at launch is not a landing.
    if (!this.bounceArmed || this.stepsSinceJump <= LAUNCH_STEPS || !contact.isEnabled()) return;
    if (contact.getFixtureA().getBody() !== this.ball && contact.getFixtureB().getBody() !== this.ball) return;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return;
    const v = this.ball.getLinearVelocity();
    if (Math.abs(v.x * normal.x + v.y * normal.y) < Settings.velocityThreshold) return;
    contact.setRestitution(SUPER_BOUNCE);
    this.bounceArmed = false;
  }

  private clearBroken(): void {
    for (const body of this.breaking) {
      // Two balls can hit the same block at once.
      if (!this.blockBodies.has(body)) continue;
      this.smashed.push(blockOf(body));
      this.removeBlock(body);
      const v = this.ball.getLinearVelocity();
      this.ball.setLinearVelocity(new Vec2(v.x * this.stats.smashKeep, v.y * this.stats.smashKeep));
    }
    this.breaking.clear();
    for (const body of this.blockBodies) {
      if (body.getPosition().y < this.level.killY) this.removeBlock(body);
    }
  }

  private removeBlock(body: Body): void {
    this.blockBodies.delete(body);
    this.world.destroyBody(body);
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
    const along = GRAVITY * this.surface.gravity * n.x;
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

function blockOf(body: Body): Required<Block> {
  const { x, y } = body.getPosition();
  return { x, y, angle: body.getAngle() };
}

function toward0(value: number, amount: number): number {
  return Math.sign(value) * Math.max(0, Math.abs(value) - amount);
}
