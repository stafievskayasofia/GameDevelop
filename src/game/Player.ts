import Phaser from 'phaser';
import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import type { Boat } from './Boat';
import type { RiverPath } from './RiverPath';

/** Человечек держится руками за край плота. На физику плота не влияет. */
export class Player {
  angleOnBoat = Math.PI; // угол вокруг центра плота, 0..2π (π — сзади)
  readonly sprite: Phaser.GameObjects.Image;
  private kickAnimationElapsed = 0;
  private kickFrame = 0;

  constructor(scene: Phaser.Scene, private readonly boat: Boat) {
    const c = GAME_CONFIG.player;
    this.sprite = scene.add
      .image(0, 0, 'player')
      .setDisplaySize(c.width, c.height)
      .setOrigin(c.originX, 0.5)
      .setDepth(6);
    this.syncSprite();
  }

  /** Точка, где руки держатся за плот: boat.pos + rotate(offset, boat.angle). */
  worldPosition(): Vec2 {
    return this.worldPositionAt(this.angleOnBoat);
  }

  private worldPositionAt(angleOnBoat: number): Vec2 {
    const r = GAME_CONFIG.player.holdRadius;
    const ox = Math.cos(angleOnBoat) * r;
    const oy = Math.sin(angleOnBoat) * r;
    const cos = Math.cos(this.boat.angle);
    const sin = Math.sin(this.boat.angle);
    return {
      x: this.boat.position.x + ox * cos - oy * sin,
      y: this.boat.position.y + ox * sin + oy * cos,
    };
  }

  /** Положение ног — начало следа при гребке. */
  feetPosition(): Vec2 {
    return this.feetPositionAt(this.angleOnBoat);
  }

  private feetPositionAt(angleOnBoat: number): Vec2 {
    const hands = this.worldPositionAt(angleOnBoat);
    const angle = this.boat.angle + angleOnBoat;
    const distance = GAME_CONFIG.player.width * GAME_CONFIG.player.originX;
    return {
      x: hands.x + Math.cos(angle) * distance,
      y: hands.y + Math.sin(angle) * distance,
    };
  }

  /** Не позволяет ступням пересекать берега даже если плот смещается к краю. */
  constrainToRiver(path: RiverPath): void {
    if (this.feetAreOnRiver(this.angleOnBoat, path)) return;

    const step = 0.06;
    for (let i = 1; i <= 52; i++) {
      for (const direction of [-1, 1]) {
        const candidate = Phaser.Math.Wrap(
          this.angleOnBoat + direction * i * step,
          0,
          Math.PI * 2,
        );
        if (this.feetAreOnRiver(candidate, path)) {
          this.angleOnBoat = candidate;
          return;
        }
      }
    }
  }

  private feetAreOnRiver(angleOnBoat: number, path: RiverPath): boolean {
    const feet = this.feetPositionAt(angleOnBoat);
    const angle = this.boat.angle + angleOnBoat;
    const sideOffset = GAME_CONFIG.player.height * 0.18;
    const sideX = Math.cos(angle + Math.PI / 2) * sideOffset;
    const sideY = Math.sin(angle + Math.PI / 2) * sideOffset;
    const margin = 4;

    return (
      path.isOnPath(feet.x + sideX, feet.y + sideY, margin) &&
      path.isOnPath(feet.x - sideX, feet.y - sideY, margin)
    );
  }

  /** Переключает два положения ног, пока игрок гребёт. */
  updateKickAnimation(kicking: boolean, dt: number): void {
    if (!kicking) {
      this.kickAnimationElapsed = 0;
      this.kickFrame = 0;
      this.sprite.setTexture('player');
      return;
    }

    this.kickAnimationElapsed += dt;
    if (this.kickAnimationElapsed >= 0.12) {
      this.kickAnimationElapsed %= 0.12;
      this.kickFrame = this.kickFrame === 1 ? 2 : 1;
      this.sprite.setTexture(`player-kick-${this.kickFrame}`);
    }
  }

  /** Куда толкает плот гребок (мировой единичный вектор): к голове, с отклонением к носу. */
  kickDirection(): Vec2 {
    const a = this.boat.angle + this.angleOnBoat + Math.PI + GAME_CONFIG.player.kickSkew * Math.sin(this.angleOnBoat);
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  /** direction: -1 / 0 / 1 — бежим по краю плота. */
  run(direction: number, dt: number, path: RiverPath): void {
    const candidate = Phaser.Math.Wrap(
      this.angleOnBoat + direction * GAME_CONFIG.player.runSpeed * dt,
      0,
      Math.PI * 2,
    );
    if (this.feetAreOnRiver(candidate, path)) this.angleOnBoat = candidate;
  }

  syncSprite(): void {
    const p = this.worldPosition();
    this.sprite.setPosition(p.x, p.y);
    // Руки смотрят к центру плота, ноги — наружу, на воду.
    this.sprite.setRotation(
      this.boat.angle + this.angleOnBoat + Math.PI + GAME_CONFIG.player.spriteAngleOffset,
    );
  }
}