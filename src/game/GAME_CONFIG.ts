export interface Vec2 {
  x: number;
  y: number;
}

export type TextureKey =
  | 'raft'
  | 'player'
  | 'spike'
  | 'spring'
  | 'rock'
  | 'log'
  | 'fish'
  | 'crocodile'
  | 'whirlpool';

/** Причина, по которой плот погиб: влияет на эффекты и текст в окне Game Over. */
export type DeathReason = 'spike' | 'gap' | 'fish' | 'crocodile';

export const GAME_CONFIG = {
  /**
   * URL (или путь вроде 'assets/raft.png') png-картинок с прозрачностью.
   * Пустая строка = картинка рисуется программно (см. Textures.ts).
   * Соглашения: плот — нос смотрит вправо (+x); человечек — руки/голова вправо (+x).
   * Если у найденной картинки другое направление — подкрути spriteAngleOffset ниже.
   */
  assets: {
    raft: '',
    player: '',
    spike: '',
    spring: '',
    rock: '',
    log: '',
    fish: '',
    crocodile: '',
    whirlpool: '',
  } as Record<TextureKey, string>,

  maxDt: 1 / 30,
  deathDelayMs: 700, // пауза между гибелью плота и окном Game Over
  nextLevelDelayMs: 500, // пауза между финишем уровня и переходом на следующий
  startOffset: 80, // на каком расстоянии от начала пути стартует плот

  finishMargin: 60, // финиш = конец пути минус это расстояние

  camera: {
    zoom: 1.5,
    followLerp: 0.08,
    backgroundColor: 0x294634,
  },

  /**
   * Палитры биомов. Биом уровня = (номер уровня - 1) % 3:
   * 0 — день, 1 — закат, 2 — ночь.
   */
  biomes: [
    {
      name: 'День',
      groundColor: 0x294634,
      bankShadowColor: 0x273c30,
      bankColor: 0xc4a66f,
      bankHighlightColor: 0xd7bd85,
      edgeColor: 0x356d68,
      waterColor: 0x5eaaa2,
      waterHighlightColor: 0xc5ead0,
      foliageColor: 0x536d43,
      foliageHighlightColor: 0x87945a,
      stoneColor: 0x82775b,
    },
    {
      name: 'Закат',
      groundColor: 0x3b2a35,
      bankShadowColor: 0x2a1f2c,
      bankColor: 0xd49a62,
      bankHighlightColor: 0xf2c98a,
      edgeColor: 0x6b4558,
      waterColor: 0xd98a6c,
      waterHighlightColor: 0xffd9a0,
      foliageColor: 0x7a4a3a,
      foliageHighlightColor: 0xc98a4a,
      stoneColor: 0x8a6f63,
    },
    {
      name: 'Ночь',
      groundColor: 0x101a2e,
      bankShadowColor: 0x0b1220,
      bankColor: 0x4a5674,
      bankHighlightColor: 0x8492b5,
      edgeColor: 0x1f3352,
      waterColor: 0x2b4a7a,
      waterHighlightColor: 0x9fc4ef,
      foliageColor: 0x243a44,
      foliageHighlightColor: 0x4a6a6a,
      stoneColor: 0x545e78,
    },
  ],

  boat: {
    size: 72, // размер картинки
    radius: 30, // радиус столкновений
    mass: 1,
    drag: 0.8, // velocity *= (1 - drag * dt)
    angularDrag: 2.5,
    thrust: 150, // сила толчка (px/s² при массе 1)
    spriteAngleOffset: 0,
  },

  player: {
    width: 64,
    height: 44,
    holdRadius: 26, // расстояние от центра плота до рук
    runSpeed: 2.2, // рад/с по краю плота
    // Толчок идёт туда, куда смотрит голова, но отклонён к носу плота на kickSkew (рад).
    // Благодаря этому толчок сбоку не только двигает плот, но и поворачивает его:
    // жмёшь слева — плот поворачивается вправо, жмёшь справа — влево.
    kickSkew: 0.6,
    originX: 0.9, // где на картинке руки (0..1 по ширине)
    spriteAngleOffset: 0,
  },

  river: {
    width: 320,
    bankThickness: 36,
    edgeWidth: 12,
    baseFlow: 0, // течение вдоль русла выключено: плот плывёт только от гребка игрока
    bankRestitution: 0.3,
    drawStep: 24,
    bankColor: 0xc4a66f,
    edgeColor: 0x356d68,
    waterColor: 0x5eaaa2,
    waterHighlightColor: 0xc5ead0,
    foliageColor: 0x536d43,
    foliageHighlightColor: 0x87945a,
    stoneColor: 0x82775b,
  },

  spike: { radius: 16, size: 40 },
  spring: { radius: 26, size: 58, strength: 1.5, minSpeed: 140, maxSpeed: 520 },
  rock: { radius: 34, size: 72, restitution: 0.8 },
  current: {
    defaultStrength: 90,
    tailwindStrength: 120, // попутное течение (вдоль русла)
    headwindStrength: 110, // встречное; меньше тяги плота (150)
    zoneStrokeColor: 0xb4d69f,
  },
  whirlpool: {
    radius: 110,
    tangentialForce: 80, // закручивание вдоль касательной, px/s²
    pullForce: 40, // слабое притяжение к центру, px/s²
    size: 220,
    spinSpeed: 1.4, // рад/с, только визуальное вращение
  },
  log: {
    radius: 30,
    speed: 60,
    width: 80,
    height: 40,
    restitution: 0.8,
  },
  movingSpikes: {
    count: 3,
    spacing: 42,
    speed: 55,
  },
  fish: {
    radius: 24,
    speed: 90,
    spawnAhead: 600, // появляется на столько px впереди игрока по реке
    despawnBehind: 300, // исчезает, уплыв на столько px за игрока
    wobbleAmplitude: 30,
    wobbleFrequency: 4,
    width: 80,
    height: 38,
  },
  crocodile: {
    radius: 30,
    speed: 40,
    width: 84,
    height: 42,
  },
  gap: { color: 0x173b40 },
  finish: { color: 0xf1d49a, darkColor: 0x526342 },

  /** Бесконечный режим: река достраивается по мере заплыва, препятствия случайные. */
  endless: {
    chunkLength: 600, // длина одного куска реки
    initialChunks: 8, // сколько кусков построить на старте
    extendChunks: 8, // сколько кусков добавлять при приближении к концу
    extendAhead: 3500, // за сколько px до конца построенной реки добавлять новые куски
    firstObstacleS: 430, // первое препятствие от начала реки
    slotMinGap: 440, // минимальное расстояние между группами препятствий
    slotMaxGap: 640,
    safeTail: 600, // не ставим препятствия ближе к концу построенного участка
    pruneBehind: 4000, // удаляем препятствия и участки реки далеко позади игрока
    hideBehind: 1200, // не рисуем участки реки дальше этого позади
    hideAhead: 1800, // и дальше этого впереди
    stageLength: 1500, // «этап» (по 1500 px) для достижения «Дальний рейс»
    longHaulStage: 5,
    pixelsPerMeter: 50, // перевод дистанции в метры
  },

  /** Эффект гибели: плот лопается на осколки. */
  explosion: {
    durationMs: 550,
    shardCount: 10,
    shardSize: 12,
    shardDistance: 120,
    shardSpin: 240,
    flashRadius: 34,
  },

  messages: {
    spike: 'Плот напоролся на шипы',
    gap: 'Плот утонул в дыре',
    fish: 'Плот съела хищная рыба',
    crocodile: 'Плот съел крокодил',
  } as Record<DeathReason, string>,

  /** Меню, пауза, Game Over и HUD. Координаты панели — в пикселях от её центра. */
  ui: {
    hudDepth: 90,
    panelDepth: 100,
    dimColor: 0x172b22,
    dimAlpha: 0.66,
    panelColor: 0xead8af,
    panelStroke: 0xa96b42,
    panelWidth: 420,
    panelTopGap: 180, // от верхнего края плашки до центра первой кнопки
    panelBottomGap: 40,
    buttonStep: 76,
    titleFontSize: 44,
    titleOffset: 64,
    subtitleFontSize: 18,
    subtitleOffset: 126,
    buttonFontSize: 24,
    buttonColor: '#fff3d6',
    buttonBackground: '#536b43',
    buttonHoverColor: '#f2c56e',
    accentColor: '#536847',
    recordColor: '#b5451f',
    hudColor: '#fff3d6',
    hudBackground: '#344a39e8',
    hudFontSize: 24,
    hudMargin: 16,
    hudTop: 24, // отступ строки HUD от верха экрана (ниже полосы прогресса)
    hudGap: 12, // зазор между таймером и кнопкой паузы
    pauseLabel: '⏸',
    progressBar: {
      top: 8,
      height: 6,
      flagWidth: 26,
      trackColor: 0x1c3129,
      trackAlpha: 0.75,
      fillColor: 0xf2c56e,
      flagColor: 0xe4573d,
      flagPoleColor: 0xfff3d6,
    },
    gameTitle: 'СПЛАВ',
    menuSubtitle: 'Плыви по реке от старта до финиша',
  },
};

export type Biome = (typeof GAME_CONFIG.biomes)[number];

/** Индекс биома для номера уровня (1..N): день, закат, ночь и снова по кругу. */
export function biomeIndexForLevel(levelNumber: number): number {
  const count = GAME_CONFIG.biomes.length;
  return (((levelNumber - 1) % count) + count) % count;
}

/** Палитра биома для номера уровня (1..N). */
export function biomeForLevel(levelNumber: number): Biome {
  return GAME_CONFIG.biomes[biomeIndexForLevel(levelNumber)];
}
