export interface Vec2 {
  x: number;
  y: number;
}

export type TextureKey = 'raft' | 'player' | 'spike' | 'spring' | 'rock';

/** Причина, по которой плот погиб: влияет на эффекты и текст в окне Game Over. */
export type DeathReason = 'spike' | 'gap';

export const GAME_CONFIG = {
  /**
   * URL (или путь вроде 'assets/raft.png') png-картинок с прозрачностью.
   * Пустая строка = картинка рисуется программно (см. Textures.ts).
   * Соглашения: плот — нос смотрит вправо (+x); человечек — руки/голова вправо (+x);
   * стрелка течения — вправо. Если у найденной картинки другое направление —
   * подкрути spriteAngleOffset ниже.
   */
  assets: {
    raft: '',
    player: '',
    spike: '',
    spring: '',
    rock: '',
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
    zoneStrokeColor: 0xb4d69f,
  },
  gap: { color: 0x173b40, edgeColor: 0x86b9a2 },
  finish: { color: 0xf1d49a, darkColor: 0x526342 },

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
    hudColor: '#fff3d6',
    hudBackground: '#344a39e8',
    hudFontSize: 24,
    hudMargin: 16,
    hudGap: 12, // зазор между таймером и кнопкой паузы
    pauseLabel: '⏸',
    gameTitle: 'СПЛАВ',
    menuSubtitle: 'Сплыви по реке от старта до финиша',
  },
};
