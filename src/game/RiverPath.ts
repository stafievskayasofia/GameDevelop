import Phaser from 'phaser';
import { Biome, GAME_CONFIG, Vec2 } from './GAME_CONFIG';

export interface PathSample extends Vec2 {
  angle: number; // направление пути в этой точке
}

export interface PathHit extends Vec2 {
  distance: number; // расстояние от запрошенной точки до центра реки
  s: number; // длина пути от начала до этой точки
  angle: number;
}

/** Сколько точек кривой строится на одну контрольную точку. */
const POINTS_PER_CONTROL = 40;
/** Примерное число проверяемых точек при поиске ближайшей точки (для скорости). */
const NEAREST_COARSE_SAMPLES = 300;
const DETAIL_STEP = 52;

/** Извилистая река: сглаженная кривая через контрольные точки + ширина. */
export class RiverPath {
  readonly halfWidth: number;
  length = 0;
  private points: Vec2[] = [];
  private cumulative: number[] = [0];

  constructor(controlPoints: Vec2[], width: number) {
    this.halfWidth = width / 2;
    this.rebuild(controlPoints);
  }

  /** Перестраивает кривую по новому набору контрольных точек (для достраивания реки). */
  rebuild(controlPoints: Vec2[], startDistance = 0): void {
    const spline = new Phaser.Curves.Spline(
      controlPoints.map((p) => new Phaser.Math.Vector2(p.x, p.y)),
    );
    const raw = spline.getPoints(Math.max(2, controlPoints.length * POINTS_PER_CONTROL));
    this.points = raw.map((p) => ({ x: p.x, y: p.y }));
    this.cumulative = [startDistance];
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
    this.length = startDistance + total;
  }

  /** Точка на центральной линии на расстоянии s от начала (бинарный поиск по длине). */
  pointAt(s: number): PathSample {
    const d = Phaser.Math.Clamp(s, this.cumulative[0], this.length);
    const n = this.points.length;
    if (n < 2) return { x: 0, y: 0, angle: 0 };

    let lo = 1;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = lo;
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

  /**
   * Ближайшая точка центральной линии.
   * Сначала ищем ближайшую точку по разреженной выборке, затем точно проверяем сегменты рядом.
   * Это даёт тот же результат, что и полный перебор, но работает за постоянное время.
   */
  nearest(x: number, y: number): PathHit {
    const pts = this.points;
    const n = pts.length;
    if (n < 2) return { x: 0, y: 0, distance: Infinity, s: 0, angle: 0 };

    const coarseStep = Math.max(1, Math.floor(n / NEAREST_COARSE_SAMPLES));
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i += coarseStep) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    // Последняя точка может не попасть в выборку, если n-1 не кратно шагу.
    const lastIdx = n - 1;
    const lastDx = pts[lastIdx].x - x;
    const lastDy = pts[lastIdx].y - y;
    const lastD2 = lastDx * lastDx + lastDy * lastDy;
    if (lastD2 < bestD2) bestIdx = lastIdx;

    const lo = Math.max(1, bestIdx - coarseStep);
    const hi = Math.min(n - 1, bestIdx + coarseStep);
    let best: PathHit = { x: 0, y: 0, distance: Infinity, s: 0, angle: 0 };

    for (let i = lo; i <= hi; i++) {
      const a = pts[i - 1];
      const b = pts[i];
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

  /** Рисует слои берега, воду и небольшие детали поверхности в палитре биома. */
  draw(scene: Phaser.Scene, biome: Biome = GAME_CONFIG.biomes[0]): void {
    this.drawRange(scene, biome, 0, this.length);
  }

  /**
   * Рисует участок реки [fromS, toS] отдельным Graphics.
   * Нужен бесконечному режиму: новые куски дорисовываются по мере заплыва.
   */
  drawRange(
    scene: Phaser.Scene,
    biome: Biome = GAME_CONFIG.biomes[0],
    fromS = 0,
    toS = this.length,
  ): Phaser.GameObjects.Graphics {
    const c = GAME_CONFIG.river;
    const g = scene.add.graphics().setDepth(0);
    const start = Phaser.Math.Clamp(fromS, this.cumulative[0], this.length);
    const end = Phaser.Math.Clamp(toS, 0, this.length);
    if (end <= start || this.points.length < 2) return g;

    const layers: Array<[number, number]> = [
      [biome.bankShadowColor, this.halfWidth + c.bankThickness + 6],
      [biome.bankColor, this.halfWidth + c.bankThickness],
      [biome.edgeColor, this.halfWidth + 3],
      [biome.waterColor, this.halfWidth - c.edgeWidth],
    ];

    for (const [color, radius] of layers) {
      g.fillStyle(color, 1);
      for (let s = start; s <= end + c.drawStep; s += c.drawStep) {
        const p = this.pointAt(Math.min(s, this.length));
        g.fillCircle(p.x, p.y, radius);
      }
    }

    const firstIndex = Math.max(0, Math.ceil((start - 28) / DETAIL_STEP));
    for (let index = firstIndex; ; index++) {
      const s = 28 + index * DETAIL_STEP;
      if (s >= end) break;
      const sample = this.pointAt(s);
      const waveOffsets = [-82, -18, 54, 108];

      for (let i = 0; i < waveOffsets.length; i++) {
        const lateral = waveOffsets[i] + Math.sin(index * 1.7 + i) * 10;
        const p = this.place(s + Math.sin(index + i) * 8, lateral);
        const length = 10 + ((index * 7 + i * 5) % 13);
        const dx = (Math.cos(sample.angle) * length) / 2;
        const dy = (Math.sin(sample.angle) * length) / 2;
        g.lineStyle(2, biome.waterHighlightColor, i % 2 === 0 ? 0.34 : 0.2);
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
          g.fillStyle(biome.foliageColor, 0.92);
          g.fillCircle(shrub.x, shrub.y, size + 3);
          g.fillStyle(biome.foliageHighlightColor, 0.9);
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
        g.fillStyle(biome.stoneColor, 0.92);
        g.fillEllipse(stone.x, stone.y, 13, 8);
        g.fillStyle(biome.bankHighlightColor, 0.8);
        g.fillEllipse(stone.x - 2, stone.y - 2, 6, 3);
      }
    }
    return g;
  }
}
