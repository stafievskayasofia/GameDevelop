import Phaser from 'phaser';
import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import type { Boat } from './Boat';

/** Человечек держится руками за край плота. На физику плота не влияет. */
export class Player {
  angleOnBoat = Math.PI; // угол вокруг центра плота, 0..2π (π — сзади)
  readonly sprite: Phaser.GameObjects.Image;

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
    const r = GAME_CONFIG.player.holdRadius;
    const ox = Math.cos(this.angleOnBoat) * r;
    const oy = Math.sin(this.angleOnBoat) * r;
    const cos = Math.cos(this.boat.angle);
    const sin = Math.sin(this.boat.angle);
    return {
      x: this.boat.position.x + ox * cos - oy * sin,
      y: this.boat.position.y + ox * sin + oy * cos,
    };
  }

  /** Положение ног — начало следа при гребке. */
  feetPosition(): Vec2 {
    const hands = this.worldPosition();
    const angle = this.boat.angle + this.angleOnBoat;
    const distance = GAME_CONFIG.player.width * GAME_CONFIG.player.originX;
    return {
      x: hands.x + Math.cos(angle) * distance,
      y: hands.y + Math.sin(angle) * distance,
    };
  }

  /** Куда толкает плот гребок (мировой единичный вектор): к голове, с отклонением к носу. */
  kickDirection(): Vec2 {
    const a = this.boat.angle + this.angleOnBoat + Math.PI + GAME_CONFIG.player.kickSkew * Math.sin(this.angleOnBoat);
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  /** direction: -1 / 0 / 1 — бежим по краю плота. */
  run(direction: number, dt: number): void {
    this.angleOnBoat = Phaser.Math.Wrap(
      this.angleOnBoat + direction * GAME_CONFIG.player.runSpeed * dt,
      0,
      Math.PI * 2,
    );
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