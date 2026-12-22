import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';
import { ACHIEVEMENTS, loadProgress, unlockedAchievementsCount } from './progress';
import { drawForestBackdrop, makeButton } from './Ui';

const FONT = 'Georgia, "Times New Roman", serif';
const ui = GAME_CONFIG.ui;

const CARD_WIDTH = 550;
const CARD_HEIGHT = 64;
const CARD_GAP = 8;
const CARDS_TOP = 170;

/** Экран достижений: 9 карточек, открытые подсвечены, закрытые с замком. */
export class AchievementsScene extends Phaser.Scene {
  constructor() {
    super('AchievementsScene');
  }

  create(): void {
    drawForestBackdrop(this);
    const { width, height } = this.scale;
    const progress = loadProgress();
    const depth = ui.panelDepth;
    const cx = width / 2;

    this.add.rectangle(cx, height / 2, width, height, ui.dimColor, 0.38).setDepth(depth - 1);
    this.add
      .rectangle(cx, 455, 590, 790, ui.panelColor, 0.96)
      .setStrokeStyle(2, ui.panelStroke)
      .setDepth(depth);
    this.add
      .rectangle(cx, 455, 578, 778, 0xffffff, 0)
      .setStrokeStyle(1, 0xc3a36a, 0.75)
      .setDepth(depth);

    this.add
      .text(cx, 102, 'ДОСТИЖЕНИЯ', { fontFamily: FONT, fontSize: '38px', color: '#354632' })
      .setOrigin(0.5)
      .setDepth(depth + 1);
    this.add
      .text(cx, 142, `Открыто ${unlockedAchievementsCount(progress)} из ${ACHIEVEMENTS.length}`, {
        fontFamily: FONT,
        fontSize: '18px',
        color: ui.accentColor,
      })
      .setOrigin(0.5)
      .setDepth(depth + 1);

    const left = cx - CARD_WIDTH / 2;
    const right = cx + CARD_WIDTH / 2;

    ACHIEVEMENTS.forEach((achievement, index) => {
      const gained = Boolean(progress.achievements[achievement.id]);
      const cy = CARDS_TOP + CARD_HEIGHT / 2 + index * (CARD_HEIGHT + CARD_GAP);

      this.add
        .rectangle(cx, cy, CARD_WIDTH, CARD_HEIGHT, gained ? 0xf2e2b8 : 0xc9c2ad, gained ? 0.98 : 0.84)
        .setStrokeStyle(2, gained ? ui.panelStroke : 0xaaa390)
        .setDepth(depth + 1);
      this.add
        .text(left + 18, cy - 13, achievement.title, {
          fontFamily: FONT,
          fontSize: '20px',
          fontStyle: 'bold',
          color: gained ? '#354632' : '#7b7566',
        })
        .setOrigin(0, 0.5)
        .setDepth(depth + 2);
      this.add
        .text(left + 18, cy + 14, achievement.description, {
          fontFamily: FONT,
          fontSize: '15px',
          color: gained ? '#5b6b4b' : '#8f897b',
        })
        .setOrigin(0, 0.5)
        .setDepth(depth + 2);

      if (gained) {
        this.add
          .text(right - 28, cy, '✓', {
            fontFamily: FONT,
            fontSize: '30px',
            fontStyle: 'bold',
            color: '#3c7a3a',
          })
          .setOrigin(0.5)
          .setDepth(depth + 2);
      } else {
        this.add
          .text(right - 28, cy, '🔒', { fontFamily: FONT, fontSize: '22px' })
          .setOrigin(0.5)
          .setDepth(depth + 2);
      }
    });

    const back = makeButton(this, 'Назад', () => this.scene.start('MenuScene'));
    back.setPosition(cx, 894).setDepth(depth + 1);
  }
}
