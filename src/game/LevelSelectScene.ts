import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';
import { LEVELS } from './Levels';
import { loadProgress } from './progress';
import { drawForestBackdrop, formatTime, makeButton } from './Ui';

const FONT = 'Georgia, "Times New Roman", serif';
const ui = GAME_CONFIG.ui;

const COLUMNS = 5;
const CELL_WIDTH = 102;
const CELL_HEIGHT = 150;
const GAP_X = 10;
const GAP_Y = 18;
const GRID_TOP = 222;

/** Выбор уровня: сетка 1–15, закрытые уровни с замком, у открытых — лучшее время. */
export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelectScene');
  }

  create(): void {
    drawForestBackdrop(this);
    const { width, height } = this.scale;
    const progress = loadProgress();
    const depth = ui.panelDepth;
    const cx = width / 2;

    this.add.rectangle(cx, height / 2, width, height, ui.dimColor, 0.38).setDepth(depth - 1);
    this.add
      .rectangle(cx, 470, 600, 740, ui.panelColor, 0.96)
      .setStrokeStyle(2, ui.panelStroke)
      .setDepth(depth);
    this.add
      .rectangle(cx, 470, 588, 728, 0xffffff, 0)
      .setStrokeStyle(1, 0xc3a36a, 0.75)
      .setDepth(depth);

    this.add
      .text(cx, 142, 'ВЫБОР УРОВНЯ', { fontFamily: FONT, fontSize: '38px', color: '#354632' })
      .setOrigin(0.5)
      .setDepth(depth + 1);
    const completedCount = progress.levels.filter((l) => l.completed).length;
    this.add
      .text(cx, 182, `Пройдено ${completedCount} из ${LEVELS.length}`, {
        fontFamily: FONT,
        fontSize: '18px',
        color: ui.accentColor,
      })
      .setOrigin(0.5)
      .setDepth(depth + 1);

    const gridLeft = (width - (COLUMNS * CELL_WIDTH + (COLUMNS - 1) * GAP_X)) / 2;

    for (let i = 0; i < LEVELS.length; i++) {
      const col = i % COLUMNS;
      const row = Math.floor(i / COLUMNS);
      const x = gridLeft + CELL_WIDTH / 2 + col * (CELL_WIDTH + GAP_X);
      const y = GRID_TOP + CELL_HEIGHT / 2 + row * (CELL_HEIGHT + GAP_Y);
      const unlocked = i < progress.unlocked;
      const record = progress.levels[i];
      const completed = record?.completed ?? false;

      const baseColor = unlocked ? (completed ? 0x4c7a4a : 0x536b43) : 0xb9b29c;
      const hoverColor = 0x6d8a58;
      const cell = this.add
        .rectangle(x, y, CELL_WIDTH, CELL_HEIGHT, baseColor, 1)
        .setStrokeStyle(2, unlocked ? 0xe7ca91 : 0x9b947f)
        .setDepth(depth + 1);

      this.add
        .text(x, y - 36, String(i + 1), {
          fontFamily: FONT,
          fontSize: '38px',
          fontStyle: 'bold',
          color: unlocked ? '#fff3d6' : '#8d8778',
        })
        .setOrigin(0.5)
        .setDepth(depth + 2);

      if (unlocked) {
        if (completed) {
          this.add
            .text(x, y + 14, '★', {
              fontFamily: FONT,
              fontSize: '22px',
              color: '#ffe08a',
            })
            .setOrigin(0.5)
            .setDepth(depth + 2);
        }
        this.add
          .text(x, y + 46, record?.bestTime !== null && record?.bestTime !== undefined ? formatTime(record.bestTime) : '—', {
            fontFamily: FONT,
            fontSize: '15px',
            color: completed ? '#ffe6a8' : '#cfe0c0',
          })
          .setOrigin(0.5)
          .setDepth(depth + 2);

        const zone = this.add
          .zone(x, y, CELL_WIDTH, CELL_HEIGHT)
          .setInteractive({ useHandCursor: true })
          .setDepth(depth + 3);
        zone.on('pointerover', () => cell.setFillStyle(hoverColor));
        zone.on('pointerout', () => cell.setFillStyle(baseColor));
        zone.on('pointerdown', () => this.scene.start('BoatScene', { mode: 'level', levelIndex: i }));
      } else {
        this.add
          .text(x, y + 22, '🔒', { fontFamily: FONT, fontSize: '28px' })
          .setOrigin(0.5)
          .setDepth(depth + 2);
      }
    }

    const endless = makeButton(this, 'Бесконечный режим', () =>
      this.scene.start('BoatScene', { mode: 'endless' }),
    );
    endless.setPosition(cx, 772).setDepth(depth + 2);

    const back = makeButton(this, 'Назад', () => this.scene.start('MenuScene'));
    back.setPosition(cx, 890).setDepth(depth + 1);
  }
}
