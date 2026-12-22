import './style.css';
import { initializeAnalytics } from './analytics';
import { createGame } from './game/config';
import { audio } from './game/audio';
import { applyVolume, loadSettings } from './game/settings';

initializeAnalytics();
applyVolume(loadSettings());

// Браузеры разрешают звук только после действия пользователя.
const unlockAudio = (): void => audio.resume();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

createGame('game');
