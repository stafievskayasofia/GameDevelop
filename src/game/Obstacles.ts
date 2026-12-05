import Phaser from 'phaser';
import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import type { Boat } from './Boat';
import type { SoundName } from './audio';

export abstract class Obstacle {
  constructor(
    public readonly x: number,
    public readonly y: number,
    /** Звук, который издаёт препятствие при контакте. */
    public readonly sound: SoundName,
  ) {}

  abstract draw(scene: Phaser.Scene): void;
  abstract checkCollision(boat: Boat): boolean;
  abstract applyEffect(boat: Boat, dt: number): void;
}

/** Круглое препятствие: шипы, пружина, камень. */
abstract class CircleObstacle extends Obstacle {
  constructor(
    x: number,
    y: number,
    public readonly radius: number,
    sound: SoundName,
  ) {
    super(x, y, sound);
  }

  checkCollision(boat: Boat): boolean {
    return Math.hypot(boat.position.x - this.x, boat.position.y - this.y) < this.radius + boat.radius;
  }

  /** Выталкивает плот из круга, возвращает нормаль (от препятствия к плоту). */
  protected separate(boat: Boat): Vec2 {
    const dx = boat.position.x - this.x;
    const dy = boat.position.y - this.y;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 0 ? dx / dist : 1;
    const ny = dist > 0 ? dy / dist : 0;
    const minDist = this.radius + boat.radius;
    boat.position.x = this.x + nx * minDist;
    boat.position.y = this.y + ny * minDist;
    return { x: nx, y: ny };
  }
}

/** Прямоугольная зона (повёрнутая на angle): течение, дыра. */
abstract class RectObstacle extends Obstacle {
  constructor(
    x: number,
    y: number,
    public readonly length: number, // вдоль angle
    public readonly width: number, // поперёк
    public readonly angle: number,
    sound: SoundName,
  ) {
    super(x, y, sound);
  }

  checkCollision(boat: Boat): boolean {
    const dx = boat.position.x - this.x;
    const dy = boat.position.y - this.y;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const u = dx * cos + dy * sin;
    const v = -dx * sin + dy * cos;
    return Math.abs(u) <= this.length / 2 && Math.abs(v) <= this.width / 2;
  }

  /** Локальные координаты зоны (u — вдоль, v — поперёк) -> мировые. */
  protected toWorld(u: number, v: number): Vec2 {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    return { x: this.x + u * cos - v * sin, y: this.y + u * sin + v * cos };
  }
}

/** Шипы: касание — плот лопается. */
export class Spike extends CircleObstacle {
  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.spike.radius, 'spike');
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.spike.size;
    scene.add.image(this.x, this.y, 'spike').setDisplaySize(size, size).setDepth(3);
  }

  applyEffect(boat: Boat): void {
    boat.die('spike');
  }
}

/** Пружина: отбрасывает плот. Отражение скорости от пружины, умноженное на strength. */
export class Spring extends CircleObstacle {
  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.spring.radius, 'spring');
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.spring.size;
    scene.add.image(this.x, this.y, 'spring').setDisplaySize(size, size).setDepth(3);
  }

  applyEffect(boat: Boat): void {
    const n = this.separate(boat);
    const v = boat.velocity;
    const vn = v.x * n.x + v.y * n.y;
    if (vn >= 0) return; // плот уже летит прочь

    const { strength, minSpeed, maxSpeed } = GAME_CONFIG.spring;
    const vx = (v.x - 2 * vn * n.x) * strength;
    const vy = (v.y - 2 * vn * n.y) * strength;
    const speed = Math.hypot(vx, vy);
    const k = Phaser.Math.Clamp(speed, minSpeed, maxSpeed) / speed;
    v.x = vx * k;
    v.y = vy * k;
  }
}

/** Камень: упругий отскок. */
export class Rock extends CircleObstacle {
  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.rock.radius, 'rock');
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.rock.size;
    scene.add.image(this.x, this.y, 'rock').setDisplaySize(size, size).setDepth(3);
  }

  applyEffect(boat: Boat): void {
    const n = this.separate(boat);
    const v = boat.velocity;
    const vn = v.x * n.x + v.y * n.y;
    if (vn >= 0) return;

    const k = 1 + GAME_CONFIG.rock.restitution;
    v.x -= k * vn * n.x;
    v.y -= k * vn * n.y;
  }
}

/** Течение: пока плот в зоне, к скорости каждый кадр прибавляется вектор течения. */
export class Current extends RectObstacle {
  constructor(
    x: number,
    y: number,
    length: number,
    width: number,
    angle: number,
    private readonly flowAngle: number,
    private readonly strength: number = GAME_CONFIG.current.defaultStrength,
  ) {
    super(x, y, length, width, angle, 'current');
  }

  draw(scene: Phaser.Scene): void {
    const c = GAME_CONFIG.current;
    const waves = scene.add.graphics().setDepth(1);
    const relativeAngle = this.flowAngle - this.angle;
    const halfLength = this.length / 2 - 12;
    const halfWidth = this.width / 2 - 12;
    const drift = Math.sin(relativeAngle);

    for (let line = -2; line <= 2; line++) {
      const baseLateral = (line / 2) * halfWidth * 0.55;
      waves.lineStyle(3, c.zoneStrokeColor, 0.9);
      waves.beginPath();
      for (let step = 0; step <= 32; step++) {
        const u = -halfLength + (halfLength * 2 * step) / 32;
        const wave = Math.sin(u / 20 + line * 0.8) * 5;
        const v = baseLateral + wave + drift * u * 0.24;
        const p = this.toWorld(u, v);
        if (step === 0) waves.moveTo(p.x, p.y);
        else waves.lineTo(p.x, p.y);
      }
      waves.strokePath();
    }
  }

  applyEffect(boat: Boat, dt: number): void {
    boat.applyImpulse({
      x: Math.cos(this.flowAngle) * this.strength * dt,
      y: Math.sin(this.flowAngle) * this.strength * dt,
    });
  }
}

/** Дыра в пути: тёмная вода, плот падает. */
export class Gap extends CircleObstacle {
  constructor(x: number, y: number, radius: number) {
    super(x, y, radius, 'gap');
  }

  draw(scene: Phaser.Scene): void {
    const g = scene.add.graphics().setDepth(1);
    g.fillStyle(0x112f34, 0.5);
    g.fillCircle(this.x + 7, this.y + 9, this.radius + 3);
    g.fillStyle(GAME_CONFIG.gap.edgeColor, 1);
    g.fillCircle(this.x, this.y, this.radius + 3);
    g.fillStyle(GAME_CONFIG.gap.color, 1);
    g.fillCircle(this.x, this.y, this.radius);
    g.fillStyle(0x0c282d, 0.9);
    g.fillCircle(this.x, this.y, this.radius * 0.76);
    g.lineStyle(3, 0xb3d1a7, 0.7);
    g.strokeCircle(this.x, this.y, this.radius - 3);
    g.lineStyle(2, 0x527f76, 0.6);
    g.strokeCircle(this.x, this.y, this.radius * 0.56);
  }

  applyEffect(boat: Boat): void {
    boat.die('gap');
  }
}
