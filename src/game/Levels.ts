import { GAME_CONFIG, Vec2 } from './GAME_CONFIG';
import { RiverPath, PathSample } from './RiverPath';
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
export const toVertical = (points: Vec2[]): Vec2[] => points.map((p) => ({ x: p.y, y: -p.x }));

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

/**
 * Непрерывная полоса шипов вдоль берега, повторяющая изгибы русла.
 * side = -1 — левый берег, 1 — правый.
 */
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

/** Попутное течение: вдоль русла, ускоряет. */
const tailwindAt = (
  path: RiverPath,
  s: number,
  length: number,
  strength: number = GAME_CONFIG.current.tailwindStrength,
): Current => currentAt(path, s, length, 0, strength);

/** Встречное течение: против русла, замедляет. */
const headwindAt = (
  path: RiverPath,
  s: number,
  length: number,
  strength: number = GAME_CONFIG.current.headwindStrength,
): Current => currentAt(path, s, length, Math.PI, strength);

const whirlpoolAt = (path: RiverPath, s: number, lateral: number): Whirlpool => {
  const p = path.place(s, lateral);
  return new Whirlpool(p.x, p.y);
};

const logAt = (path: RiverPath, s: number, speed?: number, phase?: number): Log =>
  new Log(path, s, speed, phase);

const movingSpikesAt = (path: RiverPath, s: number, speed?: number, phase?: number): MovingSpikes =>
  new MovingSpikes(path, s, speed, phase);

const fishAt = (path: RiverPath, triggerS: number): Fish => new Fish(path, triggerS);

const crocAt = (path: RiverPath, s: number, speed?: number, phase?: number): Crocodile =>
  new Crocodile(path, s, speed, phase);

/** Пружина у одного края + шипы за ней у другого: отпружинил не туда — умер. */
const springTrap = (path: RiverPath, s: number, side: -1 | 1): Obstacle[] => [
  springAt(path, s, side * 20),
  ...spikeRow(path, s + 90, [-side * 70, -side * 110, -side * 150]),
];

const RIGHT = Math.PI / 2;
const LEFT = -Math.PI / 2;

export const LEVELS: LevelDef[] = [
  // 1. Обучение: извилистая река без препятствий. (биом: день)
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
    hint: 'Плыви вперед!',
  },

  // 2. Шипы: прямой путь, ~2000px, 5 групп. (биом: закат)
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
    hint: 'Не налетай на шипы',
  },

  // 3. Течения: ~2560px, 3 зоны. (биом: ночь)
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
    hint: 'Течение сносит. Греби!',
  },

  // 4. Пружины + шипы: ~2600px. (биом: день)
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
    hint: 'Пружина отбросит прямо в шипы',
  },

  // 5. Дыры в пути: ~3100px, 3 дыры. (биом: закат)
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
    hint: 'Дыры. Не падай',
  },

  // 6. Течения несут в шипы: ~3700px. Только боковые течения и полосы шипов у берегов. (биом: ночь)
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
      // Вправо: течение несёт к правому берегу, там шипы.
      currentAt(path, 750, 600, RIGHT, 95),
      ...spikeFence(path, 400, 1150, 1),
      // Влево: к левому берегу.
      currentAt(path, 1500, 560, LEFT, 95),
      ...spikeFence(path, 1180, 1850, -1),
      // Снова вправо.
      currentAt(path, 2250, 560, RIGHT, 95),
      ...spikeFence(path, 1930, 2600, 1),
      // Снова влево.
      currentAt(path, 3000, 560, LEFT, 100),
      ...spikeFence(path, 2680, 3350, -1),
    ],
    hint: 'Течения несут в шипы. Греби против течения!',
  },

  // 7. Всё вместе: ~2600px. (биом: день)
  // Пружины бросают в шипы, течения несут в дыры; плюс группа шипов, камни и вторая ловушка.
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 500, y: 0 },
      { x: 1000, y: 90 },
      { x: 1500, y: -90 },
      { x: 2050, y: 60 },
      { x: 2600, y: 0 },
    ],
    build: (path) => [
      ...springTrap(path, 400, 1), // пружина -> шипы
      currentAt(path, 770, 280, RIGHT, 90), // течение вправо...
      gapAt(path, 800, 95, 1), // ...прямо в дыру у правого берега
      ...spikeRow(path, 1180, [-140, -100, -60, -20]),
      currentAt(path, 1520, 260, LEFT, 90), // течение влево...
      gapAt(path, 1550, 95, -1), // ...в дыру у левого берега
      rockAt(path, 1880, -100),
      rockAt(path, 1880, 100),
      ...springTrap(path, 2220, -1), // вторая пружина с шипами
    ],
    hint: 'Пружины бросают в шипы, течения несут в дыры!',
  },

  // 8. Водоворот: ~2200px. Плавная S-образная река. (биом: закат)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 400, y: -140 },
      { x: 800, y: 140 },
      { x: 1200, y: -140 },
      { x: 1600, y: 100 },
      { x: 1900, y: 0 },
    ],
    build: (path) => [
      whirlpoolAt(path, 900, 0), // посередине
      whirlpoolAt(path, 1380, 50), // два по краям со смещением
      whirlpoolAt(path, 1700, -50),
    ],
    hint: 'Водоворот закрутит — греби из него!',
  },

  // 9. Вода в движении: ~2400px. Управление скоростью. (биом: ночь)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1200, y: -100 },
      { x: 1800, y: 100 },
      { x: 2400, y: 0 },
    ],
    build: (path) => [
      tailwindAt(path, 450, 320), // попутное — ускоряет
      headwindAt(path, 1000, 320), // встречное — замедляет
      tailwindAt(path, 1500, 340), // разгон перед шипами
      ...spikeRow(path, 1900, [-140, -100, -60, -20]),
    ],
    hint: 'Течение ускоряет и тормозит. Управляй разгоном!',
  },

  // 10. Брёвна: ~2400px. (биом: день)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1200, y: 100 },
      { x: 1800, y: -100 },
      { x: 2400, y: 0 },
    ],
    build: (path) => [
      logAt(path, 480, 60, 0), // одно бревно
      logAt(path, 950, 60, 0), // два с разным ритмом
      logAt(path, 1250, 90, 0.4),
      headwindAt(path, 1750, 360), // встречное течение перед бревном
      logAt(path, 1900, 60, 0.2),
    ],
    hint: 'Брёвна отталкивают. Не подставляйся!',
  },

  // 11. Движущиеся шипы: ~2400px. (биом: закат)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1200, y: 110 },
      { x: 1800, y: -110 },
      { x: 2400, y: 0 },
    ],
    build: (path) => [
      movingSpikesAt(path, 500, 55, 0), // один ряд
      movingSpikesAt(path, 900, 55, 0), // два в противофазе
      movingSpikesAt(path, 1080, 55, 0.5),
      ...spikeRow(path, 1400, [-140, -100, -60, -20]), // статичные вперемешку с движущимися
      movingSpikesAt(path, 1520, 55, 0.25),
      whirlpoolAt(path, 1850, 0), // водоворот перед рядом шипов
      ...spikeRow(path, 2150, [20, 60, 100, 140]),
    ],
    hint: 'Ряды шипов ездят поперёк реки. Ищи проход!',
  },

  // 12. Хищная рыба: ~2500px. (биом: ночь)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 500, y: 0 },
      { x: 1000, y: 120 },
      { x: 1500, y: -120 },
      { x: 2000, y: 80 },
      { x: 2500, y: 0 },
    ],
    build: (path) => [
      fishAt(path, 300), // одна рыба на открытом участке
      fishAt(path, 950), // две по очереди
      fishAt(path, 1400),
      headwindAt(path, 1950, 420), // рыба на фоне встречного течения
      fishAt(path, 1850),
    ],
    hint: 'Хищная рыба плывёт навстречу. Уходи с её пути!',
  },

  // 13. Крокодил: ~2600px. (биом: день)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 650, y: 0 },
      { x: 1300, y: 110 },
      { x: 1950, y: -110 },
      { x: 2600, y: 0 },
    ],
    build: (path) => [
      crocAt(path, 480, 40, 0), // один крокодил
      crocAt(path, 1000, 40, 0), // два на расстоянии
      crocAt(path, 1350, 45, 0.5),
      logAt(path, 1900, 60, 0.25), // крокодил вместе с бревном
      crocAt(path, 2150, 40, 0.5),
    ],
    hint: 'Крокодил пересекает реку. Не зевай!',
  },

  // 14. Опасные воды: ~3000px. Комбо без рыб и крокодилов. (биом: закат)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1200, y: -110 },
      { x: 1800, y: 110 },
      { x: 2400, y: -70 },
      { x: 3000, y: 0 },
    ],
    build: (path) => [
      tailwindAt(path, 480, 300),
      movingSpikesAt(path, 820, 55, 0),
      logAt(path, 1080, 60, 0),
      logAt(path, 1320, 85, 0.35),
      headwindAt(path, 1600, 320),
      whirlpoolAt(path, 1920, 0),
      movingSpikesAt(path, 2420, 55, 0.25),
      tailwindAt(path, 2600, 280),
      movingSpikesAt(path, 2700, 70, 0.75),
    ],
    hint: 'Опасные воды: всё смешалось!',
  },

  // 15. Финал: ~3000px. Экзамен на всё пройденное. (биом: ночь)
  {
    controlPoints: [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1200, y: 120 },
      { x: 1800, y: -120 },
      { x: 2400, y: 80 },
      { x: 3000, y: 0 },
    ],
    build: (path) => [
      ...springTrap(path, 400, 1),
      gapAt(path, 800, 95, -1),
      crocAt(path, 1150, 40, 0.2),
      fishAt(path, 1000),
      whirlpoolAt(path, 1780, 0),
      ...springTrap(path, 2100, -1),
      gapAt(path, 2500, 95, 1),
      fishAt(path, 2200),
    ],
    hint: 'Финал! Покажи, чему научился',
  },
];
