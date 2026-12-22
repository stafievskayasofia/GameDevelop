import { GAME_CONFIG } from './GAME_CONFIG';
import { audio } from './audio';

/** Ключ localStorage. */
const LS_KEY = 'splav-settings-v2';

export interface Settings {
  music: number; // 0..1
  sfx: number; // 0..1
  keys: {
    left: string; // KeyboardEvent.code, например 'ArrowLeft'
    right: string;
    kick: string;
  };
  /** Показывать на уровне текстовые подсказки. */
  hints: boolean;
}

/** Показывает код клавиши как подпись для игрока. */
export function formatKeyLabel(code: string): string {
  const special: Record<string, string> = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'Пробел',
    Enter: 'Enter',
    ShiftLeft: 'Shift',
    ControlLeft: 'Ctrl',
  };
  if (special[code]) return special[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

/** Текст подсказки управления с учётом переназначенных клавиш. */
export function controlsHint(settings: Settings): string {
  return `${formatKeyLabel(settings.keys.kick)} — гребок · ${formatKeyLabel(settings.keys.left)} / ${formatKeyLabel(settings.keys.right)} — движение вокруг плота`;
}

const DEFAULTS: Settings = {
  music: 0.6,
  sfx: 0.8,
  keys: { left: 'ArrowLeft', right: 'ArrowRight', kick: 'Space' },
  hints: false,
};

/** Загрузка настроек из localStorage или дефолт. */
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { ...DEFAULTS, keys: { ...DEFAULTS.keys } };
    const saved = JSON.parse(raw);
    return {
      music: Math.min(1, saved.music ?? DEFAULTS.music),
      sfx: Math.min(1, saved.sfx ?? DEFAULTS.sfx),
      keys: {
        left: saved.keys?.left ?? DEFAULTS.keys.left,
        right: saved.keys?.right ?? DEFAULTS.keys.right,
        kick: saved.keys?.kick ?? DEFAULTS.keys.kick,
      },
      hints: saved.hints ?? DEFAULTS.hints,
    };
  } catch {
    return { ...DEFAULTS, keys: { ...DEFAULTS.keys } };
  }
}

/** Сохранение в localStorage. */
export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    /* localStorage заблокирован — молча пропускаем */
  }
}

/** Применить громкость из настроек к аудио-движку. */
export function applyVolume(s: Settings): void {
  audio.setMusicVolume(s.music);
  audio.setSfxVolume(s.sfx);
}
