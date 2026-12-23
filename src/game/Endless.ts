import Phaser from 'phaser';
import { Biome, GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import type { Boat } from './Boat';
import { PathSample, RiverPath } from './RiverPath';
import { toVertical } from './Levels';
import {
  Crocodile,
  Current,
  Fish,
  Gap,
  Log,
  MovingSpikes,
  Obstacle,
  Rock,
  Spike,
  Spring,
  Whirlpool,
} from './Obstacles';

/** Детерминированный ГПСЧ (mulberry32): один seed — одна и та же река. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_LATERAL = 260;
const MAX_RETAINED_CONTROL_POINTS = 40;

/** Все виды препятствий, которые случайно смешиваются в бесконечном режиме. */
type ObstacleKind =
  | 'spikes'
  | 'springTrap'
  | 'gap'
  | 'rocks'
  | 'whirlpool'
  | 'tailwind'
  | 'headwind'
  | 'sideCurrent'
  | 'log'
  | 'movingSpikes'
  | 'fish'
  | 'crocodile';

const ALL_KINDS: ObstacleKind[] = [
  'spikes',
  'springTrap',
  'gap',
  'rocks',
  'whirlpool',
  'tailwind',
  'headwind',
  'sideCurrent',
  'log',
  'movingSpikes',
  'fish',
  'crocodile',
];

type ChunkObject = Phaser.GameObjects.TileSprite | Phaser.GameObjects.Graphics;

interface RiverChunkVisual {
  fromS: number;
  toS: number;
  objects: ChunkObject[];
}

interface ObstacleGroup {
  s: number;
  obstacles: Obstacle[];
}

/**
 * Бесконечная река: куски по ~600 px достраиваются по мере заплыва,
 * препятствия всех видов расставляются случайно (без этапов и без конца реки).
 */
export class EndlessLevel {
  readonly path: RiverPath;
  readonly start: PathSample;
  readonly hint = undefined;
  obstacles: Obstacle[] = [];

  private readonly scene: Phaser.Scene;
  private readonly biome: Biome;
  private readonly biomeIndex: number;
  private readonly rng: () => number;
  private boat: Boat | null = null;
  private readonly controlAlong: Vec2[];
  private nextSlotS: number;
  private kindBag: ObstacleKind[] = [];
  private lastKind: ObstacleKind | null = null;
  private groups: ObstacleGroup[] = [];
  private visuals: RiverChunkVisual[] = [];

  constructor(seed: number, scene: Phaser.Scene, biomeIndex: number) {
    const cfg = GAME_CONFIG.endless;
    this.scene = scene;
    this.biomeIndex = biomeIndex;
    this.biome = GAME_CONFIG.biomes[biomeIndex];
    this.rng = createRng(seed);
    this.controlAlong = [{ x: 0, y: 0 }];
    this.appendChunks(cfg.initialChunks);
    this.path = new RiverPath(toVertical(this.controlAlong), GAME_CONFIG.river.width);
    this.start = this.path.pointAt(GAME_CONFIG.startOffset);
    this.nextSlotS = cfg.firstObstacleS;

    this.drawChunk(0, this.path.length + 200);
    this.ensureObstacles();
  }

  /** Привязать плот (нужно рыбе); новые препятствия тоже получат привязку. */
  attachBoat(boat: Boat): void {
    this.boat = boat;
    for (const obstacle of this.obstacles) obstacle.bindBoat(boat);
  }

  /** Вызывать каждый кадр: достраивает реку впереди, убирает старое позади. */
  update(playerS: number): void {
    const cfg = GAME_CONFIG.endless;
    if (this.path.length - playerS < cfg.extendAhead) this.extend();
    this.ensureObstacles();
    this.prune(playerS);
    this.updateVisibility(playerS);
  }

  private appendChunks(count: number): void {
    const len = GAME_CONFIG.endless.chunkLength;
    const half = len / 2;
    const patterns: Vec2[][] = [
      [{ x: len, y: 0 }],
      [{ x: len, y: -150 }],
      [{ x: len, y: 150 }],
      [{ x: half, y: -100 }, { x: half, y: 100 }],
      [{ x: half, y: 100 }, { x: half, y: -100 }],
    ];

    for (let n = 0; n < count; n++) {
      const last = this.controlAlong[this.controlAlong.length - 1];
      const allowed = patterns.filter((pattern) => {
        const delta = pattern.reduce((sum, p) => sum + p.y, 0);
        return Math.abs(last.y + delta) <= MAX_LATERAL;
      });
      const pattern = allowed[Math.floor(this.rng() * allowed.length)] ?? patterns[0];
      let x = last.x;
      let y = last.y;
      for (const step of pattern) {
        x += step.x;
        y += step.y;
        this.controlAlong.push({ x, y });
      }
    }
  }

  private extend(): void {
    const cfg = GAME_CONFIG.endless;
    const oldLength = this.path.length;
    this.appendChunks(cfg.extendChunks);
    let startDistance = 0;
    if (this.controlAlong.length > MAX_RETAINED_CONTROL_POINTS) {
      const removeCount = this.controlAlong.length - MAX_RETAINED_CONTROL_POINTS;
      const firstRetained = this.controlAlong[removeCount];
      const start = this.path.nearest(firstRetained.y, -firstRetained.x);
      startDistance = start.s;
      this.controlAlong.splice(0, removeCount);
    }
    this.path.rebuild(toVertical(this.controlAlong), startDistance);
    this.drawChunk(oldLength - 300, this.path.length);
  }

  private drawChunk(fromS: number, toS: number): void {
    const from = Math.max(0, fromS);
    const to = Math.min(this.path.length, toS);
    if (to <= from) return;

    const ground = this.scene.add
      .tileSprite(0, -(from + to) / 2, 1400, to - from + 400, `forest-ground-${this.biomeIndex}`)
      .setDepth(-1);
    const river = this.path.drawRange(this.scene, this.biome, from, to);
    this.visuals.push({ fromS: from, toS: to, objects: [ground, river] });
  }

  /** Следующий тип препятствия: случайный, но за один «мешок» встречаются все виды. */
  private nextKind(): ObstacleKind {
    if (this.kindBag.length === 0) {
      const bag = [...ALL_KINDS];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (this.lastKind && bag[0] === this.lastKind) {
        const swapIndex = bag.findIndex((kind, index) => index > 0 && kind !== this.lastKind);
        if (swapIndex > 0) [bag[0], bag[swapIndex]] = [bag[swapIndex], bag[0]];
      }
      this.kindBag = bag;
    }
    const kind = this.kindBag.shift() as ObstacleKind;
    this.lastKind = kind;
    return kind;
  }

  private ensureObstacles(): void {
    const cfg = GAME_CONFIG.endless;
    const safeLimit = this.path.length - cfg.safeTail;
    while (this.nextSlotS <= safeLimit) {
      const s = this.nextSlotS;
      const created = this.placeGroup(this.nextKind(), s);
      for (const obstacle of created) {
        obstacle.draw(this.scene);
        if (this.boat) obstacle.bindBoat(this.boat);
        this.obstacles.push(obstacle);
      }
      this.groups.push({ s, obstacles: created });
      this.nextSlotS = s + cfg.slotMinGap + this.rng() * (cfg.slotMaxGap - cfg.slotMinGap);
    }
  }

  /**
   * Случайная группа препятствий в точке s.
   * Все варианты оставляют проход шириной не меньше 130 px.
   */
  private placeGroup(kind: ObstacleKind, s: number): Obstacle[] {
    const path = this.path;
    const rng = this.rng;
    const side = (): -1 | 1 => (rng() < 0.5 ? -1 : 1);
    const spikeAt = (atS: number, lateral: number): Spike => {
      const p = path.place(atS, lateral);
      return new Spike(p.x, p.y);
    };

    switch (kind) {
      case 'spikes': {
        const dir = side();
        const count = rng() < 0.5 ? 3 : 4;
        return [20, 60, 100, 140].slice(0, count).map((l) => spikeAt(s, l * dir));
      }
      case 'springTrap': {
        const dir = side();
        const springPos = path.place(s, dir * 20);
        const spring = new Spring(springPos.x, springPos.y);
        const spikes = [-dir * 70, -dir * 110, -dir * 150].map((l) => spikeAt(s + 90, l));
        return [spring, ...spikes];
      }
      case 'gap': {
        const dir = side();
        const radius = 95;
        const p = path.place(s, dir * (path.halfWidth - radius));
        return [new Gap(p.x, p.y, radius)];
      }
      case 'rocks': {
        const laterals = rng() < 0.5 ? [-100, 100] : [side() * 100];
        return laterals.map((l) => {
          const p = path.place(s, l);
          return new Rock(p.x, p.y);
        });
      }
      case 'whirlpool': {
        const lateral = (rng() * 2 - 1) * 50;
        const p = path.place(s, lateral);
        return [new Whirlpool(p.x, p.y)];
      }
      case 'tailwind':
      case 'headwind':
      case 'sideCurrent': {
        const p = path.pointAt(s);
        const length = 260 + rng() * 80;
        let turn = 0;
        let strength: number = GAME_CONFIG.current.tailwindStrength;
        if (kind === 'headwind') {
          turn = Math.PI;
          strength = GAME_CONFIG.current.headwindStrength;
        } else if (kind === 'sideCurrent') {
          turn = (rng() < 0.5 ? 1 : -1) * (Math.PI / 2);
          strength = 90;
        }
        return [
          new Current(p.x, p.y, length, path.halfWidth * 2, p.angle, p.angle + turn, strength),
        ];
      }
      case 'log': {
        const logs = [new Log(path, s, 50 + rng() * 25, rng())];
        if (rng() < 0.35) logs.push(new Log(path, s + 200, 50 + rng() * 25, rng()));
        return logs;
      }
      case 'movingSpikes':
        return [new MovingSpikes(path, s, 50 + rng() * 20, rng())];
      case 'fish':
        return [new Fish(path, Math.max(60, s - 250))];
      case 'crocodile':
        return [new Crocodile(path, s, 35 + rng() * 15, rng())];
    }
  }

  private prune(playerS: number): void {
    const cutoff = playerS - GAME_CONFIG.endless.pruneBehind;

    const remainingGroups: ObstacleGroup[] = [];
    for (const group of this.groups) {
      if (group.s < cutoff) {
        for (const obstacle of group.obstacles) {
          obstacle.destroy();
          const index = this.obstacles.indexOf(obstacle);
          if (index !== -1) this.obstacles.splice(index, 1);
        }
      } else {
        remainingGroups.push(group);
      }
    }
    this.groups = remainingGroups;

    const remainingVisuals: RiverChunkVisual[] = [];
    for (const chunk of this.visuals) {
      if (chunk.toS < cutoff) {
        for (const object of chunk.objects) object.destroy();
      } else {
        remainingVisuals.push(chunk);
      }
    }
    this.visuals = remainingVisuals;
  }

  private updateVisibility(playerS: number): void {
    const cfg = GAME_CONFIG.endless;
    const behind = playerS - cfg.hideBehind;
    const ahead = playerS + cfg.hideAhead;
    for (const chunk of this.visuals) {
      const visible = chunk.toS >= behind && chunk.fromS <= ahead;
      for (const object of chunk.objects) object.setVisible(visible);
    }
  }
}
