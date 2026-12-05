import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';
import { formatKeyLabel, loadSettings, saveSettings, applyVolume, Settings } from './settings';
import { drawForestBackdrop, makeButton, makeSlider } from './Ui';
import { audio } from './audio';

const ui = GAME_CONFIG.ui;
const FONT = 'Georgia, "Times New Roman", serif';

const PANEL_WIDTH = 480;
const PANEL_HEIGHT = 570;

interface SceneData {
  levelIndex?: number;
}

/** Настройки: громкость, переназначение клавиш, подсказки. */
export class SettingsScene extends Phaser.Scene {
  private levelIndex = 0;
  private settings!: Settings;
  private rebinding: keyof Settings['keys'] | null = null;
  private keyButtons!: Record<keyof Settings['keys'], Phaser.GameObjects.Text>;
  private checkboxGraphics!: Phaser.GameObjects.Graphics;

  constructor() {
    super('SettingsScene');
  }

  init(data?: SceneData): void {
    this.levelIndex = data?.levelIndex ?? 0;
  }

  create(): void {
    drawForestBackdrop(this);
    this.settings = loadSettings();
    applyVolume(this.settings);
    this.rebinding = null;

    const { width, height } = this.scale;
    const cx = width / 2;
    const cy = height / 2;
    const at = (localY: number): number => cy + localY;

    this.add.rectangle(cx, cy, width, height, ui.dimColor, 0.32).setDepth(ui.panelDepth);
    this.add
      .rectangle(cx, cy, PANEL_WIDTH, PANEL_HEIGHT, ui.panelColor, 0.97)
      .setStrokeStyle(2, ui.panelStroke)
      .setDepth(ui.panelDepth);

    const left = cx - PANEL_WIDTH / 2 + 24;
    const right = cx + PANEL_WIDTH / 2 - 24;
    const depth = ui.panelDepth + 1;

    const label = (localY: number, text: string): void => {
      this.add
        .text(left, at(localY), text, { fontFamily: FONT, fontSize: '19px', color: '#687653' })
        .setDepth(depth);
    };
    const separator = (localY: number): void => {
      const g = this.add.graphics().setDepth(depth);
      g.lineStyle(1, 0x9b8960, 0.8);
      g.lineBetween(left, at(localY), right, at(localY));
    };

    this.add
      .text(cx, at(-246), 'НАСТРОЙКИ', { fontFamily: FONT, fontSize: '38px', color: '#354632' })
      .setOrigin(0.5)
      .setDepth(depth);

    // ── Громкость ────────────────────────────────────────────────────────
    label(-220, 'МУЗЫКА');
    makeSlider(this, {
      x: cx,
      y: at(-180),
      value: this.settings.music,
      width: PANEL_WIDTH - 120,
      onChange: (v) => {
        this.settings.music = v;
        applyVolume(this.settings);
        saveSettings(this.settings);
      },
    });

    label(-146, 'ЗВУКИ');
    makeSlider(this, {
      x: cx,
      y: at(-116),
      value: this.settings.sfx,
      width: PANEL_WIDTH - 120,
      onChange: (v) => {
        this.settings.sfx = v;
        applyVolume(this.settings);
        saveSettings(this.settings);
        if (v > 0) audio.play('splash');
      },
    });

    separator(-78);

    // ── Управление ───────────────────────────────────────────────────────
    label(-65, 'УПРАВЛЕНИЕ — нажми и выбери новую клавишу');
    this.keyButtons = {} as Record<keyof Settings['keys'], Phaser.GameObjects.Text>;
    this.keyButtons.left = this.keyRow(at(-15), left, right, 'Бежать влево', 'left');
    this.keyButtons.right = this.keyRow(at(25), left, right, 'Бежать вправо', 'right');
    this.keyButtons.kick = this.keyRow(at(70), left, right, 'Гребок', 'kick');

    separator(118);

    // ── Подсказки ────────────────────────────────────────────────────────
    label(130, 'ПОДСКАЗКИ НА УРОВНЯХ');
    this.add
      .text(left, at(170), 'Показывать подсказки', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#354632',
      })
      .setOrigin(0, 0.5)
      .setDepth(depth);

    // Чекбокс: один Graphics, который перерисовываем при переключении.
    const boxX = cx + 80;
    const boxY = at(170);
    this.checkboxGraphics = this.add.graphics().setDepth(depth);
    this.drawCheckbox(boxX, boxY, this.settings.hints);

    this.add
      .zone(boxX, boxY, 30, 30)
      .setDepth(depth + 1)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.settings.hints = !this.settings.hints;
        saveSettings(this.settings);
        this.drawCheckbox(boxX, boxY, this.settings.hints);
      });

    // ── Назад ────────────────────────────────────────────────────────────
    const back = makeButton(this, 'Назад', () => {
      saveSettings(this.settings);
      this.scene.start('MenuScene', { levelIndex: this.levelIndex });
    });
    back.setPosition(cx, at(240)).setDepth(depth);

    // Переназначение: ждём нажатие любой клавиши.
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => this.onKeyDown(event));
    this.refreshKeys();
  }

  /** Перерисовать квадрат чекбокса и галочку. */
  private drawCheckbox(x: number, y: number, checked: boolean): void {
    const size = 22;
    const g = this.checkboxGraphics;
    g.clear();
    g.lineStyle(2, checked ? ui.panelStroke : 0x82775b);
    g.strokeRect(x - size / 2, y - size / 2, size, size);
    if (checked) {
      g.lineStyle(3, ui.panelStroke);
      g.beginPath();
      g.moveTo(x - 6, y);
      g.lineTo(x - 1, y + 5);
      g.lineTo(x + 7, y - 5);
      g.strokePath();
    }
  }

  /** Строка «подпись … [клавиша]». */
  private keyRow(
    y: number,
    left: number,
    right: number,
    caption: string,
    key: keyof Settings['keys'],
  ): Phaser.GameObjects.Text {
    this.add
      .text(left, y, caption, { fontFamily: FONT, fontSize: '20px', color: '#354632' })
      .setOrigin(0, 0.5)
      .setDepth(ui.panelDepth + 1);

    const button = this.add
      .text(right, y, '', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#fff3d6',
        backgroundColor: '#536b43',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(1, 0.5)
      .setDepth(ui.panelDepth + 1)
      .setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => {
      this.rebinding = key;
      this.refreshKeys();
    });

    this.keyButtons[key] = button;
    return button;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.rebinding) return;
    if (event.code !== 'Escape') {
      this.settings.keys[this.rebinding] = event.code;
      saveSettings(this.settings);
    }
    this.rebinding = null;
    this.refreshKeys();
  }

  private refreshKeys(): void {
    for (const key of Object.keys(this.keyButtons) as Array<keyof Settings['keys']>) {
      this.keyButtons[key].setText(
        this.rebinding === key ? 'нажми клавишу…' : formatKeyLabel(this.settings.keys[key]),
      );
    }
  }
}
