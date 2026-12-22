const METRIKA_COUNTER_ID = 115275949;

export type AnalyticsGoal =
  | 'game_start'
  | 'level_start'
  | 'level_complete'
  | 'game_complete'
  | 'player_death'
  | 'endless_start'
  | 'endless_end'
  | 'session_end';

type AnalyticsParams = Record<string, string | number | boolean>;
type GameMode = 'level' | 'endless';

declare global {
  interface Window {
    ym?: (...args: unknown[]) => void;
  }
}

let gameStartTracked = false;
let sessionStartTime = Date.now();
let sessionEndTracked = false;

export function reachGoal(goal: AnalyticsGoal, params?: AnalyticsParams): void {
  if (typeof window === 'undefined') return;

  const ym = window.ym;
  if (typeof ym !== 'function') return;

  if (params) ym(METRIKA_COUNTER_ID, 'reachGoal', goal, params);
  else ym(METRIKA_COUNTER_ID, 'reachGoal', goal);
}

export function trackGameStart(mode: GameMode): void {
  if (gameStartTracked) return;
  gameStartTracked = true;
  reachGoal('game_start', { mode });
}

export function initializeAnalytics(): void {
  if (typeof window === 'undefined') return;

  sessionStartTime = Date.now();
  window.addEventListener('pagehide', (event: PageTransitionEvent) => {
    if (event.persisted || sessionEndTracked) return;
    sessionEndTracked = true;
    reachGoal('session_end', {
      duration_sec: Math.round((Date.now() - sessionStartTime) / 1000),
    });
  });
}