import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import { RiverPath, PathSample } from './RiverPath';
import { Current, Gap, Obstacle, Rock, Spike, Spring } from './Obstacles';

export interface LevelDef {
  /** Контрольные точки задаются «вдоль реки»: x — расстояние по течению, y — смещение в сторону. */
  controlPoints: Vec2[];
  build: (path: RiverPath) => Obstacle[];
  /** Подсказка по геймплею: что ждёт игрока на этом уровне. */
  hint?: string;
}

/**
 * Поворот пути на 90°: игра вертикальная, плот плывёт снизу вверх по экрану.
 * Направление «вдоль реки» (+x) становится направлением вверх (-y).
 */
const toVertical = (points: Vec2[]): Vec2[] => points.map((p) => ({ x: p.y, y: -p.x }));

export class Level {
  readonly path: RiverPath;
  readonly start: PathSample;
  readonly finish: PathSample;
  readonly hint: string | undefined;
  obstacles: Obstacle[] = [];

  constructor(private readonly def: LevelDef) {
    this.path = new RiverPath(toVertical(def.controlPoints), GAME_CONFIG.river.width);
    this.start = this.path.pointAt(GAME_CONFIG.startOffset);
    this.finish = this.path.pointAt(this.path.length - GAME_CONFIG.finishMargin);
    this.hint = def.hint;
  }

  /** Расставляет препятствия. */
  load(): void {
    this.obstacles = this.def.build(this.path);
  }
}

// ── Помощники расстановки ────────────────────────────────────────────────
// s — расстояние от начала реки, lateral — смещение поперёк (минус — влево, плюс — вправо по ходу).

const spikeRow = (path: RiverPath, s: number, laterals: number[]): Spike[] =>
  laterals.map((l) => {
    const p = path.place(s, l);
    return new Spike(p.x, p.y);
  });

const SPIKE_FENCE_STEP = 46;

/** Непрерывная полоса шипов вдоль берега, повторяющая изгибы русла. */
const spikeFence = (path: RiverPath, start: number, end: number, side: -1 | 1): Spike[] => {
  const spikes: Spike[] = [];
  const lateral = side * (path.halfWidth - 10);
  for (let s = start; s <= end; s += SPIKE_FENCE_STEP) {
    const p = path.place(s, lateral);
    spikes.push(new Spike(p.x, p.y));
  }
  return spikes;
};

const springAt = (path: RiverPath, s: number, lateral: number): Spring => {
  const p = path.place(s, lateral);
  return new Spring(p.x, p.y);
};

const rockAt = (path: RiverPath, s: number, lateral: number): Rock => {
  const p = path.place(s, lateral);
  return new Rock(p.x, p.y);
};

/** Круглая дыра у берега со стороны side (-1 — слева, 1 — справа). */
const gapAt = (path: RiverPath, s: number, radius: number, side: -1 | 1): Gap => {
  const p = path.place(s, side * (path.halfWidth - radius));
  return new Gap(p.x, p.y, radius);
};

/** Течение на всю ширину реки. turn = на сколько повернуто относительно русла (±π/2 — вбок). */
const currentAt = (path: RiverPath, s: number, length: number, turn: number, strength: number): Current => {
  const p = path.pointAt(s);
  return new Current(p.x, p.y, length, path.halfWidth * 2, p.angle, p.angle + turn, strength);
};

/** Пружина у одного края + шипы за ней у другого: отпружинил не туда — умер. */
const springTrap = (path: RiverPath, s: number, side: -1 | 1): Obstacle[] => [
  springAt(path, s, side * 20),
  ...spikeRow(path, s + 90, [-side * 70, -side * 110, -side * 150]),
];

const RIGHT = Math.PI / 2;
const LEFT = -Math.PI / 2;

export const LEVELS: LevelDef[] = [
  // 1. Обучение: прямой путь, ~1500px
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 750, y: 0 },
      { x: 1500, y: 0 },
    ],
    build: () => [],
    hint: 'Простой прямой путь. Доберись до финиша.',
  },

  // 2. Повороты: S-образный путь, ~2300px
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 350, y: 0 },
      { x: 700, y: -220 },
      { x: 1050, y: 220 },
      { x: 1400, y: -220 },
      { x: 1750, y: 0 },
      { x: 2100, y: 0 },
    ],
    build: () => [],
    hint: 'Извилистая река. Бегай влево и вправо по краю плота — он начнёт закручиваться.',
  },

  // 3. Шипы: прямой путь, ~2000px, 5 групп
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
      { x: 2000, y: 0 },
    ],
    build: (path) => [
      ...spikeRow(path, 450, [-140, -100, -60, -20]), // слева -> плыть справа
      ...spikeRow(path, 800, [20, 60, 100, 140]), // справа -> плыть слева
      ...spikeRow(path, 1150, [-20, 20]), // по центру -> объехать с любой стороны
      ...spikeRow(path, 1500, [-140, -100, -60, -20]),
      ...spikeRow(path, 1800, [-140, -100, 100, 140]), // по краям -> проехать по центру
    ],
    hint: 'Шипы! Не касайся серых треугольников — они убивают. Плыть через свободные полосы.',
  },

  // 4. Течения: ~2560px, 3 зоны
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 450, y: 0 },
      { x: 1000, y: -110 },
      { x: 1550, y: 110 },
      { x: 2100, y: 0 },
      { x: 2500, y: 0 },
    ],
    build: (path) => [
      currentAt(path, 400, 300, RIGHT, 90),
      currentAt(path, 1050, 320, LEFT, 90),
      currentAt(path, 1700, 320, RIGHT, 100),
    ],
    hint: 'Волнистые линии показывают течение. Пока плот в зоне — поток сносит. Выходи гребком!',
  },

  // 5. Пружины + шипы: ~2600px
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 700, y: 0 },
      { x: 1400, y: 90 },
      { x: 2100, y: -60 },
      { x: 2600, y: 0 },
    ],
    build: (path) => [
      ...springTrap(path, 500, 1),
      ...springTrap(path, 1000, -1),
      ...springTrap(path, 1500, 1),
      ...springTrap(path, 2000, -1),
    ],
    hint: 'Пружины отбрасывают с огромной силой! Но за пружинами — ряд шипов. Отпрыгнул не туда — прощай.',
  },

  // 6. Дыры в пути: ~3100px, 3 дыры
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 1400, y: 60 },
      { x: 2000, y: -60 },
      { x: 2600, y: 0 },
      { x: 3100, y: 0 },
    ],
    build: (path) => [
      gapAt(path, 500, 95, -1),
      gapAt(path, 1500, 95, 1),
      gapAt(path, 2500, 95, -1),
    ],
    hint: 'Тёмные круги — дыры. Плот падает в них мгновенно. Не заезжай!',
  },

  // 7. Комбо: ~3700px
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1200, y: 110 },
      { x: 1800, y: -110 },
      { x: 2400, y: 110 },
      { x: 3000, y: 0 },
      { x: 3600, y: 0 },
    ],
    build: (path) => [
      ...springTrap(path, 400, 1),
      currentAt(path, 800, 260, RIGHT, 90),
      gapAt(path, 1250, 95, -1),
      ...spikeRow(path, 1650, [-140, -100, -60, -20]),
      currentAt(path, 2050, 260, LEFT, 90),
      ...springTrap(path, 2450, -1),
      gapAt(path, 2850, 95, 1),
      rockAt(path, 3150, -100),
      rockAt(path, 3150, 100),
      currentAt(path, 3350, 250, RIGHT, 90),
    ],
    hint: 'Комбо: пружины, течения, дыры, шипы и камни. Всё сразу. Удачи.',
  },

  // 8. Длинный сплав: боковые шипы и течения, сносящие к дырам.
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 650, y: 0 },
      { x: 1300, y: -150 },
      { x: 1950, y: 120 },
      { x: 2600, y: 200 },
      { x: 3250, y: -160 },
      { x: 3900, y: -210 },
      { x: 4550, y: 100 },
      { x: 5200, y: 0 },
    ],
    build: (path) => [
      ...spikeFence(path, 350, 900, -1),
      ...spikeFence(path, 950, 1350, 1),
      rockAt(path, 1180, -70),
      rockAt(path, 1180, 70),
      ...spikeFence(path, 1380, 1760, -1),
      currentAt(path, 1550, 320, RIGHT, 150),
      gapAt(path, 1870, 100, 1),
      ...springTrap(path, 2200, -1),
      ...spikeFence(path, 2350, 2580, 1),
      currentAt(path, 2630, 360, LEFT, 165),
      gapAt(path, 3000, 105, -1),
      ...spikeFence(path, 3230, 3690, 1),
      rockAt(path, 3560, -65),
      rockAt(path, 3560, 65),
      ...springTrap(path, 3780, 1),
      ...spikeFence(path, 3970, 4370, -1),
      currentAt(path, 4160, 380, RIGHT, 170),
      gapAt(path, 4520, 110, 1),
      ...spikeFence(path, 4680, 5140, 1),
      currentAt(path, 4990, 260, LEFT, 140),
    ],
    hint: 'Длинный и опасный участок: боковые шипы и течения могут снести плот в круглые дыры.',
  },
];
