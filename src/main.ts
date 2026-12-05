import './style.css';
import { createGame } from './game/config';
import { audio } from './game/audio';
import { applyVolume, loadSettings } from './game/settings';

applyVolume(loadSettings());

// Браузеры разрешают звук только после действия пользователя.
const unlockAudio = (): void => audio.resume();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

createGame('game');
