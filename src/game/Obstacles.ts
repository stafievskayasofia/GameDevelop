import Phaser from 'phaser';
import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import type { Boat } from './Boat';
import type { SoundName } from './audio';
import type { RiverPath } from './RiverPath';

export abstract class Obstacle {
  constructor(
    public x: number,
    public y: number,
    /** Звук, который издаёт препятствие при контакте (или 'current' — непрерывный шум). */
    public readonly sound: SoundName,
  ) {}

  abstract draw(scene: Phaser.Scene): void;
  abstract checkCollision(boat: Boat): boolean;
  abstract applyEffect(boat: Boat, dt: number): void;

  /** Обновление движущихся препятствий. BoatScene вызывает каждый кадр. */
  update(_dt: number): void {}

  /** Необязательная привязка к плоту (нужна рыбе, чтобы знать позицию игрока). */
  bindBoat(_boat: Boat): void {}

  /** Убирает изображение препятствия из сцены (нужно бесконечному режиму). */
  destroy(): void {}
}

/** Круглое препятствие: шипы, пружина, камень, бревно, крокодил, водоворот. */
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
  private image: Phaser.GameObjects.Image | null = null;

  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.spike.radius, 'spike');
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.spike.size;
    this.image = scene.add.image(this.x, this.y, 'spike').setDisplaySize(size, size).setDepth(3);
  }

  destroy(): void {
    this.image?.destroy();
    this.image = null;
  }

  applyEffect(boat: Boat): void {
    boat.die('spike');
  }
}

/** Пружина: отбрасывает плот. Отражение скорости от пружины, умноженное на strength. */
export class Spring extends CircleObstacle {
  private image: Phaser.GameObjects.Image | null = null;

  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.spring.radius, 'spring');
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.spring.size;
    this.image = scene.add.image(this.x, this.y, 'spring').setDisplaySize(size, size).setDepth(3);
  }

  destroy(): void {
    this.image?.destroy();
    this.image = null;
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
  private image: Phaser.GameObjects.Image | null = null;

  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.rock.radius, 'rock');
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.rock.size;
    this.image = scene.add.image(this.x, this.y, 'rock').setDisplaySize(size, size).setDepth(3);
  }

  destroy(): void {
    this.image?.destroy();
    this.image = null;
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
  private graphics: Phaser.GameObjects.Graphics | null = null;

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
    this.graphics = waves;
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

  destroy(): void {
    this.graphics?.destroy();
    this.graphics = null;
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
  private graphics: Phaser.GameObjects.Graphics | null = null;

  constructor(x: number, y: number, radius: number) {
    super(x, y, radius, 'gap');
  }

  draw(scene: Phaser.Scene): void {
    const g = scene.add.graphics().setDepth(1);
    this.graphics = g;
    g.fillStyle(GAME_CONFIG.gap.color, 1);
    g.fillCircle(this.x, this.y, this.radius);
  }

  destroy(): void {
    this.graphics?.destroy();
    this.graphics = null;
  }

  applyEffect(boat: Boat): void {
    boat.die('gap', { x: this.x, y: this.y });
  }
}

/**
 * Водоворот: круглая зона, закручивает плот по касательной и слабо тянет к центру.
 * Не убивает — из него всегда можно выгрести (тяга плота больше силы притяжения).
 */
export class Whirlpool extends CircleObstacle {
  private sprite: Phaser.GameObjects.Image | null = null;

  constructor(x: number, y: number) {
    super(x, y, GAME_CONFIG.whirlpool.radius, 'current');
  }

  checkCollision(boat: Boat): boolean {
    return Math.hypot(boat.position.x - this.x, boat.position.y - this.y) < this.radius;
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.whirlpool.size;
    this.sprite = scene.add.image(this.x, this.y, 'whirlpool').setDisplaySize(size, size).setDepth(1);
  }

  update(dt: number): void {
    if (this.sprite) this.sprite.rotation += GAME_CONFIG.whirlpool.spinSpeed * dt;
  }

  destroy(): void {
    this.sprite?.destroy();
    this.sprite = null;
  }

  applyEffect(boat: Boat, dt: number): void {
    const c = GAME_CONFIG.whirlpool;
    const dx = boat.position.x - this.x;
    const dy = boat.position.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const nx = dx / dist; // от центра к плоту
    const ny = dy / dist;
    // Касательная (против часовой) + притяжение к центру.
    const fx = -ny * c.tangentialForce - nx * c.pullForce;
    const fy = nx * c.tangentialForce - ny * c.pullForce;
    boat.applyImpulse({ x: fx * dt, y: fy * dt });
  }
}

/**
 * Бревно: ходит поперёк реки туда-сюда и отталкивает плот как камень.
 * Радиус подобран так, чтобы в любой момент оставался проход не меньше 130 px.
 */
export class Log extends CircleObstacle {
  private lateral: number;
  private direction: 1 | -1;
  private sprite: Phaser.GameObjects.Image | null = null;
  private readonly riverAngle: number;
  private readonly travel: number;

  constructor(
    private readonly path: RiverPath,
    private readonly s: number,
    private readonly speed: number = GAME_CONFIG.log.speed,
    phase = 0,
  ) {
    const radius = GAME_CONFIG.log.radius;
    const travel = path.halfWidth - radius;
    const clampedPhase = ((phase % 1) + 1) % 1;
    const lateral = -travel + 2 * travel * clampedPhase;
    const p = path.place(s, lateral);
    super(p.x, p.y, radius, 'rock');
    this.travel = travel;
    this.lateral = lateral;
    this.direction = clampedPhase < 0.5 ? 1 : -1;
    this.riverAngle = path.pointAt(s).angle;
  }

  draw(scene: Phaser.Scene): void {
    const c = GAME_CONFIG.log;
    this.sprite = scene.add
      .image(this.x, this.y, 'log')
      .setDisplaySize(c.width, c.height)
      .setRotation(this.riverAngle)
      .setDepth(3);
  }

  update(dt: number): void {
    this.lateral += this.direction * this.speed * dt;
    if (this.lateral >= this.travel) {
      this.lateral = this.travel;
      this.direction = -1;
    } else if (this.lateral <= -this.travel) {
      this.lateral = -this.travel;
      this.direction = 1;
    }
    const p = this.path.place(this.s, this.lateral);
    this.x = p.x;
    this.y = p.y;
    this.sprite?.setPosition(p.x, p.y);
  }

  destroy(): void {
    this.sprite?.destroy();
    this.sprite = null;
  }

  applyEffect(boat: Boat): void {
    const n = this.separate(boat);
    const v = boat.velocity;
    const vn = v.x * n.x + v.y * n.y;
    if (vn >= 0) return;

    const k = 1 + GAME_CONFIG.log.restitution;
    v.x -= k * vn * n.x;
    v.y -= k * vn * n.y;
  }
}

/** Ряд шипов, который ходит поперёк реки. Касание убивает. */
export class MovingSpikes extends Obstacle {
  private lateral: number;
  private direction: 1 | -1;
  private readonly travel: number;
  private readonly offsets: number[];
  private readonly riverAngle: number;
  private sprites: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly path: RiverPath,
    private readonly s: number,
    private readonly speed: number = GAME_CONFIG.movingSpikes.speed,
    phase = 0,
  ) {
    const c = GAME_CONFIG.movingSpikes;
    const halfSpan = ((c.count - 1) * c.spacing) / 2 + GAME_CONFIG.spike.radius;
    const travel = path.halfWidth - halfSpan;
    const clampedPhase = ((phase % 1) + 1) % 1;
    const lateral = -travel + 2 * travel * clampedPhase;
    const p = path.place(s, lateral);
    super(p.x, p.y, 'spike');
    this.travel = travel;
    this.lateral = lateral;
    this.direction = clampedPhase < 0.5 ? 1 : -1;
    this.riverAngle = path.pointAt(s).angle;
    this.offsets = Array.from(
      { length: c.count },
      (_, i) => (i - (c.count - 1) / 2) * c.spacing,
    );
  }

  draw(scene: Phaser.Scene): void {
    const size = GAME_CONFIG.spike.size;
    this.sprites = this.offsets.map((offset) => {
      const p = this.path.place(this.s, this.lateral + offset);
      return scene.add
        .image(p.x, p.y, 'spike')
        .setDisplaySize(size, size)
        .setRotation(this.riverAngle + Math.PI / 2)
        .setDepth(3);
    });
    const center = this.path.place(this.s, this.lateral);
    this.x = center.x;
    this.y = center.y;
  }

  update(dt: number): void {
    this.lateral += this.direction * this.speed * dt;
    if (this.lateral >= this.travel) {
      this.lateral = this.travel;
      this.direction = -1;
    } else if (this.lateral <= -this.travel) {
      this.lateral = -this.travel;
      this.direction = 1;
    }
    const center = this.path.place(this.s, this.lateral);
    this.x = center.x;
    this.y = center.y;
    for (let i = 0; i < this.sprites.length; i++) {
      const p = this.path.place(this.s, this.lateral + this.offsets[i]);
      this.sprites[i].setPosition(p.x, p.y);
    }
  }

  destroy(): void {
    for (const sprite of this.sprites) sprite.destroy();
    this.sprites = [];
  }

  checkCollision(boat: Boat): boolean {
    const hitRadius = GAME_CONFIG.spike.radius + boat.radius;
    for (const offset of this.offsets) {
      const p = this.path.place(this.s, this.lateral + offset);
      if (Math.hypot(boat.position.x - p.x, boat.position.y - p.y) < hitRadius) return true;
    }
    return false;
  }

  applyEffect(boat: Boat): void {
    boat.die('spike');
  }
}

/**
 * Хищная рыба: появляется на 600 px впереди игрока по реке и плывёт ему навстречу,
 * слегка виляя. Касание убивает; уплыв на 300 px за игрока — исчезает.
 */
export class Fish extends Obstacle {
  private active = false;
  private done = false;
  private elapsed = 0;
  private s = 0;
  private boat: Boat | null = null;
  private sprite: Phaser.GameObjects.Image | null = null;

  constructor(
    private readonly path: RiverPath,
    private readonly triggerS: number,
  ) {
    super(0, 0, 'rock');
  }

  bindBoat(boat: Boat): void {
    this.boat = boat;
  }

  draw(scene: Phaser.Scene): void {
    const c = GAME_CONFIG.fish;
    this.sprite = scene.add
      .image(0, 0, 'fish')
      .setDisplaySize(c.width, c.height)
      .setDepth(4)
      .setVisible(false);
  }

  update(dt: number): void {
    const boat = this.boat;
    if (this.done || !boat || boat.dead) return;

    const boatS = this.path.nearest(boat.position.x, boat.position.y).s;
    const c = GAME_CONFIG.fish;

    if (!this.active) {
      if (boatS < this.triggerS) return;
      this.active = true;
      this.elapsed = 0;
      this.s = boatS + c.spawnAhead;
    }

    this.elapsed += dt;
    this.s -= c.speed * dt;

    if (this.s < boatS - c.despawnBehind || this.s < 0) {
      this.active = false;
      this.done = true;
      this.sprite?.setVisible(false);
      return;
    }

    const wobble = Math.sin(this.elapsed * c.wobbleFrequency);
    const lateral = wobble * c.wobbleAmplitude;
    const p = this.path.place(this.s, lateral);
    this.x = p.x;
    this.y = p.y;

    if (this.sprite) {
      const sample = this.path.pointAt(this.s);
      const lateralVelocity =
        Math.cos(this.elapsed * c.wobbleFrequency) * c.wobbleAmplitude * c.wobbleFrequency;
      const rotation = sample.angle + Math.PI - Math.atan2(lateralVelocity, c.speed);
      this.sprite.setVisible(true).setPosition(p.x, p.y).setRotation(rotation);
    }
  }

  destroy(): void {
    this.sprite?.destroy();
    this.sprite = null;
  }

  checkCollision(boat: Boat): boolean {
    if (!this.active || this.done) return false;
    const c = GAME_CONFIG.fish;
    return Math.hypot(boat.position.x - this.x, boat.position.y - this.y) < c.radius + boat.radius;
  }

  applyEffect(boat: Boat): void {
    boat.die('fish');
  }
}

/**
 * Крокодил: медленно плавает поперёк реки от берега до берега и обратно.
 * Касание убивает.
 */
export class Crocodile extends CircleObstacle {
  private lateral: number;
  private direction: 1 | -1;
  private sprite: Phaser.GameObjects.Image | null = null;
  private readonly riverAngle: number;
  private readonly travel: number;

  constructor(
    private readonly path: RiverPath,
    private readonly s: number,
    private readonly speed: number = GAME_CONFIG.crocodile.speed,
    phase = 0,
  ) {
    const radius = GAME_CONFIG.crocodile.radius;
    const travel = path.halfWidth - radius;
    const clampedPhase = ((phase % 1) + 1) % 1;
    const lateral = -travel + 2 * travel * clampedPhase;
    const p = path.place(s, lateral);
    super(p.x, p.y, radius, 'rock');
    this.travel = travel;
    this.lateral = lateral;
    this.direction = clampedPhase < 0.5 ? 1 : -1;
    this.riverAngle = path.pointAt(s).angle;
  }

  draw(scene: Phaser.Scene): void {
    const c = GAME_CONFIG.crocodile;
    this.sprite = scene.add
      .image(this.x, this.y, 'crocodile')
      .setDisplaySize(c.width, c.height)
      .setRotation(this.riverAngle + (this.direction > 0 ? Math.PI / 2 : -Math.PI / 2))
      .setDepth(4);
  }

  update(dt: number): void {
    this.lateral += this.direction * this.speed * dt;
    if (this.lateral >= this.travel) {
      this.lateral = this.travel;
      this.direction = -1;
    } else if (this.lateral <= -this.travel) {
      this.lateral = -this.travel;
      this.direction = 1;
    }
    const p = this.path.place(this.s, this.lateral);
    this.x = p.x;
    this.y = p.y;
    const rotation = this.riverAngle + (this.direction > 0 ? Math.PI / 2 : -Math.PI / 2);
    this.sprite?.setPosition(p.x, p.y).setRotation(rotation);
  }

  destroy(): void {
    this.sprite?.destroy();
    this.sprite = null;
  }

  applyEffect(boat: Boat): void {
    boat.die('crocodile');
  }
}
