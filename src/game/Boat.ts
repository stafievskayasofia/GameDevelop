import Phaser from 'phaser';
import { GAME_CONFIG, DeathReason, Vec2 } from './GAME_CONFIG';

export class Boat {
  position: Vec2;
  velocity: Vec2 = { x: 0, y: 0 };
  angle: number; // радианы, нос плота смотрит в эту сторону
  angularVelocity = 0;
  dead = false;
  deadReason: DeathReason | null = null;
  deathPosition: Vec2 | null = null;

  readonly mass: number;
  readonly radius: number;
  readonly sprite: Phaser.GameObjects.Image;
  private readonly inertia: number;

  constructor(scene: Phaser.Scene, start: Vec2, angle: number) {
    const c = GAME_CONFIG.boat;
    this.position = { x: start.x, y: start.y };
    this.angle = angle;
    this.mass = c.mass;
    this.radius = c.radius;
    this.inertia = c.mass * c.radius * c.radius; // круг-кольцо
    this.sprite = scene.add.image(start.x, start.y, 'raft').setDisplaySize(c.size, c.size).setDepth(5);
    this.syncSprite();
  }

  /** Устанавливает флаг смерти с указанием причины. */
  die(reason: DeathReason, position: Vec2 = this.position): void {
    this.dead = true;
    this.deadReason = reason;
    this.deathPosition = { x: position.x, y: position.y };
  }

  /** Импульс force, приложенный в мировой точке point (по умолчанию — в центр). */
  applyImpulse(force: Vec2, point?: Vec2): void {
    this.velocity.x += force.x / this.mass;
    this.velocity.y += force.y / this.mass;

    if (point) {
      const rx = point.x - this.position.x;
      const ry = point.y - this.position.y;
      this.angularVelocity += (rx * force.y - ry * force.x) / this.inertia;
    }
  }

  update(dt: number): void {
    const c = GAME_CONFIG.boat;

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    const drag = Math.max(0, 1 - c.drag * dt);
    this.velocity.x *= drag;
    this.velocity.y *= drag;

    this.angle += this.angularVelocity * dt;
    this.angularVelocity *= Math.max(0, 1 - c.angularDrag * dt);

    this.syncSprite();
  }

  syncSprite(): void {
    this.sprite.setPosition(this.position.x, this.position.y);
    this.sprite.setRotation(this.angle + GAME_CONFIG.boat.spriteAngleOffset);
  }
}