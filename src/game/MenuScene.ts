import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';
import { drawForestBackdrop, makePanel } from './Ui';
import { audio } from './audio';
import { applyVolume, loadSettings } from './settings';

const ui = GAME_CONFIG.ui;

interface SceneData {
  levelIndex?: number;
}

/** Стартовый экран игры. */
export class MenuScene extends Phaser.Scene {
  private levelIndex = 0;

  constructor() {
    super('MenuScene');
  }

  init(data?: SceneData): void {
    this.levelIndex = data?.levelIndex ?? 0;
  }

  create(): void {
    drawForestBackdrop(this);

    applyVolume(loadSettings());
    audio.startMusic(0.15);

    const panel = makePanel(this, ui.gameTitle, ui.menuSubtitle, [
      { label: 'Начать', onTap: () => this.scene.start('BoatScene', { levelIndex: this.levelIndex }) },
      { label: 'Настройки', onTap: () => this.scene.start('SettingsScene', { levelIndex: this.levelIndex }) },
    ]);
    panel.setPosition(this.scale.width / 2, this.scale.height / 2);
  }
}
