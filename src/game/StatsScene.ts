import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';
import { LEVELS } from './Levels';
import { ACHIEVEMENTS, distanceInMeters, loadProgress, unlockedAchievementsCount } from './progress';
import { drawForestBackdrop, formatTime, makeButton } from './Ui';

const FONT = 'Georgia, "Times New Roman", serif';
const ui = GAME_CONFIG.ui;

/** Экран статистики: время, рекорды, смерти, достижения. */
export class StatsScene extends Phaser.Scene {
  constructor() {
    super('StatsScene');
  }

  create(): void {
    drawForestBackdrop(this);
    const { width, height } = this.scale;
    const progress = loadProgress();
    const depth = ui.panelDepth;
    const cx = width / 2;

    this.add.rectangle(cx, height / 2, width, height, ui.dimColor, 0.38).setDepth(depth - 1);
    this.add
      .rectangle(cx, 420, 570, 540, ui.panelColor, 0.96)
      .setStrokeStyle(2, ui.panelStroke)
      .setDepth(depth);
    this.add
      .rectangle(cx, 420, 558, 528, 0xffffff, 0)
      .setStrokeStyle(1, 0xc3a36a, 0.75)
      .setDepth(depth);

    this.add
      .text(cx, 190, 'СТАТИСТИКА', { fontFamily: FONT, fontSize: '38px', color: '#354632' })
      .setOrigin(0.5)
      .setDepth(depth + 1);

    const separator = this.add.graphics().setDepth(depth + 1);
    separator.lineStyle(1, 0x9b8960, 0.8);
    separator.lineBetween(cx - 255, 224, cx + 255, 224);

    const completed = progress.levels.filter((l) => l.completed).length;
    const bestTimes = progress.levels
      .map((l) => l.bestTime)
      .filter((t): t is number => t !== null);
    const bestLevelTime = bestTimes.length > 0 ? Math.min(...bestTimes) : null;

    const rows: Array<[string, string]> = [
      ['Общее время в игре', formatTime(progress.playTime)],
      ['Пройдено уровней', `${completed} из ${LEVELS.length}`],
      ['Лучшее время на уровнях', bestLevelTime !== null ? formatTime(bestLevelTime) : '—'],
      ['Рекорд бесконечного режима', `${distanceInMeters(progress.endlessBest)} м`],
      ['Достижения', `${unlockedAchievementsCount(progress)} из ${ACHIEVEMENTS.length}`],
      ['Всего смертей', `${progress.totalDeaths}`],
      [
        'Шипы / дыры / рыба / крокодил',
        `${progress.spikeDeaths} / ${progress.gapDeaths} / ${progress.fishDeaths} / ${progress.crocodileDeaths}`,
      ],
    ];

    const left = cx - 255;
    const right = cx + 255;
    rows.forEach(([label, value], index) => {
      const y = 260 + index * 50;
      this.add
        .text(left, y, label, { fontFamily: FONT, fontSize: '18px', color: '#5b6b4b' })
        .setOrigin(0, 0.5)
        .setDepth(depth + 1);
      this.add
        .text(right, y, value, {
          fontFamily: FONT,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#354632',
        })
        .setOrigin(1, 0.5)
        .setDepth(depth + 1);
    });

    const back = makeButton(this, 'Назад', () => this.scene.start('MenuScene'));
    back.setPosition(cx, 800).setDepth(depth + 1);
  }
}
