import { DeathReason, GAME_CONFIG } from './GAME_CONFIG';
import { LEVELS } from './Levels';

/** Ключ localStorage для прогресса игрока. */
const LS_KEY = 'splav-progress-v1';

export type AchievementId =
  | 'firstRaft'
  | 'experienced'
  | 'captain'
  | 'firstTry'
  | 'spikyLife'
  | 'drowned'
  | 'crocFood'
  | 'marathoner'
  | 'longHaul';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'firstRaft', title: 'Первый плот', description: 'Пройти уровень 1' },
  { id: 'experienced', title: 'Бывалый', description: 'Открыть 5 уровней' },
  { id: 'captain', title: 'Капитан', description: 'Пройти все 15 уровней' },
  { id: 'firstTry', title: 'С первого раза', description: 'Пройти уровень без единой смерти' },
  { id: 'spikyLife', title: 'Колючая жизнь', description: 'Погибнуть на шипах 10 раз' },
  { id: 'drowned', title: 'Утопленник', description: 'Упасть в дыру' },
  { id: 'crocFood', title: 'Корм для крокодила', description: 'Погибнуть от крокодила' },
  { id: 'marathoner', title: 'Марафонец', description: 'Провести в игре 15 минут суммарно' },
  { id: 'longHaul', title: 'Дальний рейс', description: 'Дойти до 5-го этапа в бесконечном режиме' },
];

const MARATHON_SECONDS = 15 * 60;
const SPIKY_DEATHS = 10;
const EXPERIENCED_LEVELS = 5;
const LEVEL_COUNT = LEVELS.length;

export interface LevelRecord {
  completed: boolean;
  bestTime: number | null; // секунды
}

export interface Progress {
  levels: LevelRecord[];
  /** Сколько уровней открыто (1..LEVEL_COUNT). */
  unlocked: number;
  /** Смерти в текущей попытке каждого уровня (сбрасываются после прохождения). */
  levelDeaths: number[];
  totalDeaths: number;
  spikeDeaths: number;
  gapDeaths: number;
  fishDeaths: number;
  crocodileDeaths: number;
  playTime: number; // секунды
  endlessBest: number; // px
  achievements: Partial<Record<AchievementId, boolean>>;
}

function defaultProgress(): Progress {
  return {
    levels: Array.from({ length: LEVEL_COUNT }, () => ({ completed: false, bestTime: null })),
    unlocked: 1,
    levelDeaths: Array.from({ length: LEVEL_COUNT }, () => 0),
    totalDeaths: 0,
    spikeDeaths: 0,
    gapDeaths: 0,
    fishDeaths: 0,
    crocodileDeaths: 0,
    playTime: 0,
    endlessBest: 0,
    achievements: {},
  };
}

/** Загрузка прогресса из localStorage; повреждённые/старые данные заменяются дефолтом. */
export function loadProgress(): Progress {
  const base = defaultProgress();
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<Progress>;
    const levels = Array.isArray(saved.levels) ? saved.levels : [];
    base.levels = base.levels.map((def, i) => ({
      completed: Boolean(levels[i]?.completed),
      bestTime: typeof levels[i]?.bestTime === 'number' ? levels[i].bestTime : null,
    }));
    const unlocked = typeof saved.unlocked === 'number' ? Math.floor(saved.unlocked) : 1;
    base.unlocked = Math.min(LEVEL_COUNT, Math.max(1, unlocked));
    base.levelDeaths = base.levelDeaths.map((_, i) =>
      typeof saved.levelDeaths?.[i] === 'number' ? Math.max(0, Math.floor(saved.levelDeaths[i])) : 0,
    );
    for (const key of ['totalDeaths', 'spikeDeaths', 'gapDeaths', 'fishDeaths', 'crocodileDeaths'] as const) {
      if (typeof saved[key] === 'number') base[key] = Math.max(0, Math.floor(saved[key]));
    }
    if (typeof saved.playTime === 'number') base.playTime = Math.max(0, saved.playTime);
    if (typeof saved.endlessBest === 'number') base.endlessBest = Math.max(0, saved.endlessBest);
    if (saved.achievements && typeof saved.achievements === 'object') {
      for (const def of ACHIEVEMENTS) {
        if (saved.achievements[def.id]) base.achievements[def.id] = true;
      }
    }
  } catch {
    /* localStorage недоступен или данные битые — начинаем с чистого прогресса */
  }
  return base;
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(progress));
  } catch {
    /* localStorage заблокирован — молча пропускаем */
  }
}

export function achievementTitle(id: AchievementId): string {
  return ACHIEVEMENTS.find((a) => a.id === id)?.title ?? id;
}

export function unlockedAchievementsCount(progress: Progress): number {
  return ACHIEVEMENTS.filter((a) => progress.achievements[a.id]).length;
}

function grant(progress: Progress, id: AchievementId, gained: AchievementId[]): void {
  if (progress.achievements[id]) return;
  progress.achievements[id] = true;
  gained.push(id);
}

/** Засчитать смерть. Возвращает список новых достижений. */
export function recordDeath(
  progress: Progress,
  reason: DeathReason,
  levelIndex: number | null,
): AchievementId[] {
  const gained: AchievementId[] = [];
  progress.totalDeaths++;
  if (reason === 'spike') progress.spikeDeaths++;
  if (reason === 'gap') progress.gapDeaths++;
  if (reason === 'fish') progress.fishDeaths++;
  if (reason === 'crocodile') progress.crocodileDeaths++;
  if (levelIndex !== null && progress.levelDeaths[levelIndex] !== undefined) {
    progress.levelDeaths[levelIndex]++;
  }

  if (progress.spikeDeaths >= SPIKY_DEATHS) grant(progress, 'spikyLife', gained);
  if (reason === 'gap') grant(progress, 'drowned', gained);
  if (reason === 'crocodile') grant(progress, 'crocFood', gained);

  saveProgress(progress);
  return gained;
}

export interface LevelFinishResult {
  newRecord: boolean;
  bestTime: number;
  unlockedNext: boolean;
  achievements: AchievementId[];
}

/** Засчитать финиш уровня: рекорд времени, открытие следующего уровня, достижения. */
export function recordLevelFinish(progress: Progress, levelIndex: number, time: number): LevelFinishResult {
  const gained: AchievementId[] = [];
  const rec = progress.levels[levelIndex];
  const newRecord = rec.bestTime === null || time < rec.bestTime;
  if (newRecord) rec.bestTime = time;
  rec.completed = true;

  let unlockedNext = false;
  if (levelIndex + 2 > progress.unlocked && levelIndex + 1 < LEVEL_COUNT) {
    progress.unlocked = Math.min(LEVEL_COUNT, levelIndex + 2);
    unlockedNext = true;
  }

  if (levelIndex === 0) grant(progress, 'firstRaft', gained);
  if ((progress.levelDeaths[levelIndex] ?? 0) === 0) grant(progress, 'firstTry', gained);
  progress.levelDeaths[levelIndex] = 0;
  if (progress.unlocked >= EXPERIENCED_LEVELS) grant(progress, 'experienced', gained);
  if (progress.levels.every((l) => l.completed)) grant(progress, 'captain', gained);

  saveProgress(progress);
  return { newRecord, bestTime: rec.bestTime ?? time, unlockedNext, achievements: gained };
}

/** Добавить наигранное время (сек). Возвращает новые достижения. */
export function addPlayTime(progress: Progress, seconds: number): AchievementId[] {
  const gained: AchievementId[] = [];
  if (seconds > 0) progress.playTime += seconds;
  if (progress.playTime >= MARATHON_SECONDS) grant(progress, 'marathoner', gained);
  if (seconds > 0 || gained.length > 0) saveProgress(progress);
  return gained;
}

/** Отметить достигнутый этап бесконечного режима. */
export function recordEndlessStage(progress: Progress, stage: number): AchievementId[] {
  const gained: AchievementId[] = [];
  if (stage >= GAME_CONFIG.endless.longHaulStage) grant(progress, 'longHaul', gained);
  if (gained.length > 0) saveProgress(progress);
  return gained;
}

export interface EndlessResult {
  newBest: boolean;
  best: number;
  achievements: AchievementId[];
}

/** Засчитать заплыв бесконечного режима: рекорд по дистанции и достижения. */
export function recordEndlessFinish(
  progress: Progress,
  distance: number,
  stage: number,
): EndlessResult {
  const gained: AchievementId[] = [];
  const dist = Math.max(0, distance);

  const newBest = dist > progress.endlessBest;
  if (newBest) progress.endlessBest = dist;

  if (stage >= GAME_CONFIG.endless.longHaulStage) grant(progress, 'longHaul', gained);

  saveProgress(progress);
  return { newBest, best: progress.endlessBest, achievements: gained };
}

/** Дистанция в px -> целые метры для показа игроку. */
export function distanceInMeters(pixels: number): number {
  return Math.floor(Math.max(0, pixels) / GAME_CONFIG.endless.pixelsPerMeter);
}
