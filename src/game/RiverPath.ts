import Phaser from 'phaser';
import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';

export interface PathSample extends Vec2 {
  angle: number; // направление пути в этой точке
}

export interface PathHit extends Vec2 {
  distance: number; // расстояние от запрошенной точки до центра реки
  s: number; // длина пути от начала до этой точки
  angle: number;
}

/** Извилистая река: сглаженная кривая через контрольные точки + ширина. */
export class RiverPath {
  readonly halfWidth: number;
  readonly length: number;
  private readonly points: Vec2[];
  private readonly cumulative: number[] = [0];

  constructor(controlPoints: Vec2[], width: number) {
    this.halfWidth = width / 2;

    const spline = new Phaser.Curves.Spline(controlPoints.map((p) => new Phaser.Math.Vector2(p.x, p.y)));
    this.points = spline.getPoints(controlPoints.length * 80);

    let total = 0;
    for (let i = 1; i < this.points.length; i++) {
      total += Phaser.Math.Distance.Between(
        this.points[i - 1].x,
        this.points[i - 1].y,
        this.points[i].x,
        this.points[i].y,
      );
      this.cumulative.push(total);
    }
    this.length = total;
  }

  /** Точка на центральной линии на расстоянии s от начала. */
  pointAt(s: number): PathSample {
    const d = Phaser.Math.Clamp(s, 0, this.length);
    let i = 1;
    while (i < this.cumulative.length - 1 && this.cumulative[i] < d) i++;

    const a = this.points[i - 1];
    const b = this.points[i];
    const segLen = this.cumulative[i] - this.cumulative[i - 1];
    const t = segLen > 0 ? (d - this.cumulative[i - 1]) / segLen : 0;

    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  /** Точка на расстоянии s по пути, сдвинутая поперёк реки (lateral > 0 — вправо по ходу). */
  place(s: number, lateral: number): Vec2 {
    const p = this.pointAt(s);
    return { x: p.x - Math.sin(p.angle) * lateral, y: p.y + Math.cos(p.angle) * lateral };
  }

  /** Ближайшая точка центральной линии. */
  nearest(x: number, y: number): PathHit {
    let best: PathHit = { x: 0, y: 0, distance: Infinity, s: 0, angle: 0 };

    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Phaser.Math.Clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1) : 0;
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      const distance = Math.hypot(x - px, y - py);

      if (distance < best.distance) {
        best = {
          x: px,
          y: py,
          distance,
          s: this.cumulative[i - 1] + Math.sqrt(len2) * t,
          angle: Math.atan2(dy, dx),
        };
      }
    }
    return best;
  }

  /** Находится ли точка (с запасом margin от берега) на воде. */
  isOnPath(x: number, y: number, margin = 0): boolean {
    return this.nearest(x, y).distance <= this.halfWidth - margin;
  }

  /** Вектор течения (px/s²) в точке: вдоль русла. */
  getFlowAt(x: number, y: number): Vec2 {
    const hit = this.nearest(x, y);
    const flow = GAME_CONFIG.river.baseFlow;
    return { x: Math.cos(hit.angle) * flow, y: Math.sin(hit.angle) * flow };
  }

  /** Рисует слои берега, воду и небольшие детали поверхности. */
  draw(scene: Phaser.Scene): void {
    const c = GAME_CONFIG.river;
    const g = scene.add.graphics().setDepth(0);
    const layers: Array<[number, number]> = [
      [0x273c30, this.halfWidth + c.bankThickness + 6],
      [c.bankColor, this.halfWidth + c.bankThickness],
      [c.edgeColor, this.halfWidth + 3],
      [c.waterColor, this.halfWidth - c.edgeWidth],
    ];

    for (const [color, radius] of layers) {
      g.fillStyle(color, 1);
      for (let s = 0; s <= this.length + c.drawStep; s += c.drawStep) {
        const p = this.pointAt(s);
        g.fillCircle(p.x, p.y, radius);
      }
    }

    for (let s = 28, index = 0; s < this.length; s += 52, index++) {
      const sample = this.pointAt(s);
      const waveOffsets = [-82, -18, 54, 108];

      for (let i = 0; i < waveOffsets.length; i++) {
        const lateral = waveOffsets[i] + Math.sin(index * 1.7 + i) * 10;
        const p = this.place(s + Math.sin(index + i) * 8, lateral);
        const length = 10 + ((index * 7 + i * 5) % 13);
        const dx = Math.cos(sample.angle) * length / 2;
        const dy = Math.sin(sample.angle) * length / 2;
        g.lineStyle(2, c.waterHighlightColor, i % 2 === 0 ? 0.34 : 0.2);
        g.beginPath();
        g.moveTo(p.x - dx, p.y - dy);
        g.lineTo(p.x + dx, p.y + dy);
        g.strokePath();
      }

      if (index % 2 === 0) {
        for (const side of [-1, 1]) {
          const shrub = this.place(
            s + Math.sin(index * 0.8) * 18,
            side * (this.halfWidth + c.bankThickness * 0.42),
          );
          const size = 5 + (index % 3);
          g.fillStyle(c.foliageColor, 0.92);
          g.fillCircle(shrub.x, shrub.y, size + 3);
          g.fillStyle(c.foliageHighlightColor, 0.9);
          g.fillCircle(shrub.x - size / 2, shrub.y - size / 2, size * 0.62);
          g.fillCircle(shrub.x + size / 2, shrub.y + size / 3, size * 0.48);
        }
      }

      if (index % 3 === 1) {
        const side = index % 2 === 0 ? 1 : -1;
        const stone = this.place(
          s + 14,
          side * (this.halfWidth + c.bankThickness * 0.68),
        );
        g.fillStyle(c.stoneColor, 0.92);
        g.fillEllipse(stone.x, stone.y, 13, 8);
        g.fillStyle(0xd7bd85, 0.8);
        g.fillEllipse(stone.x - 2, stone.y - 2, 6, 3);
      }
    }
  }
}
