import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';
import { makePanel } from './Ui';
import { audio } from './audio';
import { applyVolume, loadSettings } from './settings';

const ui = GAME_CONFIG.ui;

function drawMenuBackdrop(scene: Phaser.Scene): void {
  const { width, height } = scene.scale;
  const background = scene.add.graphics().setDepth(-10);
  const riverCenter = (y: number): number =>
    width / 2 + Math.sin((y / height) * Math.PI * 1.5 + 0.3) * 175;

  scene.cameras.main.setBackgroundColor(0x56c8ed);
  background.fillStyle(0x74c852, 1);
  background.fillRect(0, 0, width, height);
  background.fillStyle(0x59d0fa, 1);
  background.fillRect(0, 0, width, 188);

  const drawRiverBand = (
    farHalfWidth: number,
    nearHalfWidth: number,
    color: number,
  ): void => {
    const left: Array<{ x: number; y: number }> = [];
    const right: Array<{ x: number; y: number }> = [];
    for (let y = 188; y <= height + 24; y += 24) {
      const center = riverCenter(y);
      const depth = Math.min(1, (y - 145) / (height - 145));
      const widthAtY = farHalfWidth + (nearHalfWidth - farHalfWidth) * depth;
      left.push({ x: center - widthAtY, y });
      right.push({ x: center + widthAtY, y });
    }

    background.fillStyle(color, 1);
    background.beginPath();
    background.moveTo(left[0].x, left[0].y);
    for (const point of left.slice(1)) background.lineTo(point.x, point.y);
    for (const point of right.reverse()) background.lineTo(point.x, point.y);
    background.closePath();
    background.fillPath();
  };

  drawRiverBand(105, 365, 0x218a58);
  drawRiverBand(92, 345, 0x188fae);
  drawRiverBand(82, 330, 0x20bddd);
  drawRiverBand(67, 302, 0x43d2eb);

  background.fillStyle(0xffe98a, 1);
  background.fillCircle(82, 62, 30);
  background.fillStyle(0xf7ffff, 0.94);
  for (const cloud of [
    { x: 208, y: 58, width: 76 },
    { x: 438, y: 95, width: 92 },
  ]) {
    background.fillEllipse(cloud.x, cloud.y + 9, cloud.width, 22);
    background.fillCircle(cloud.x - 18, cloud.y + 1, 15);
    background.fillCircle(cloud.x + 1, cloud.y - 7, 20);
    background.fillCircle(cloud.x + 23, cloud.y + 2, 14);
  }

  for (const tree of [
    { x: 24, y: 168, size: 1 },
    { x: 56, y: 315, size: 0.85 },
    { x: 594, y: 565, size: 0.9 },
    { x: 580, y: 735, size: 1.1 },
    { x: 604, y: 892, size: 0.8 },
  ]) {
    background.fillStyle(0x875332, 1);
    background.fillRoundedRect(tree.x - 4, tree.y - 24 * tree.size, 8, 29 * tree.size, 4);
    background.fillStyle(0x287a46, 1);
    background.fillCircle(tree.x, tree.y - 34 * tree.size, 18 * tree.size);
    background.fillCircle(tree.x - 11 * tree.size, tree.y - 26 * tree.size, 12 * tree.size);
    background.fillCircle(tree.x + 12 * tree.size, tree.y - 25 * tree.size, 13 * tree.size);
    background.fillStyle(0x8bd34e, 0.9);
    background.fillCircle(tree.x - 5 * tree.size, tree.y - 39 * tree.size, 7 * tree.size);
  }

  background.lineStyle(5, 0xc3f7f1, 0.85);
  for (let row = 0; row < 17; row++) {
    const y = 208 + row * 50;
    const center = riverCenter(y);
    const depth = Math.min(1, (y - 145) / (height - 145));
    const lineWidth = 28 + depth * 118;
    background.beginPath();
    for (let step = 0; step <= 12; step++) {
      const t = step / 12;
      const x = center - lineWidth / 2 + t * lineWidth;
      const waveY = y + Math.sin(t * Math.PI * 2 + row) * 5;
      if (step === 0) background.moveTo(x, waveY);
      else background.lineTo(x, waveY);
    }
    background.strokePath();
  }
}

/** Стартовый экран игры. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create(): void {
    drawMenuBackdrop(this);

    const { width, height } = this.scale;
    const raftX = width * 0.32;
    const raftY = height * 0.84+40;
    const splash = this.add.graphics().setDepth(3);
    const illustration = this.add.graphics().setDepth(1);

    for (const footX of [raftX - 25, raftX + 25]) {
      splash.fillStyle(0x4bd5e7, 0.72);
      splash.fillEllipse(footX, raftY + 92, 68, 23);
      splash.lineStyle(6, 0xd8fff0, 0.95);
      splash.beginPath();
      splash.moveTo(footX - 34, raftY + 91);
      splash.lineTo(footX - 18, raftY + 85);
      splash.lineTo(footX, raftY + 92);
      splash.lineTo(footX + 18, raftY + 85);
      splash.lineTo(footX + 34, raftY + 91);
      splash.strokePath();
      for (let drop = 0; drop < 3; drop++) {
        const x = footX + (drop - 1) * 27;
        const y = raftY + 72 - (drop % 2) * 14;
        const radius = 4 + drop * 2;
        splash.fillStyle(drop % 2 === 0 ? 0xf4fff0 : 0x80e1d3, 1);
        splash.fillCircle(x, y, radius);
        splash.fillTriangle(x, y - radius * 2, x - radius, y, x + radius, y);
      }
    }

    illustration.fillStyle(0x075c73, 0.45);
    illustration.fillEllipse(raftX, raftY + 25, 410, 145);
    illustration.fillStyle(0xc87832, 1);
    illustration.fillEllipse(raftX, raftY, 390, 158);
    illustration.lineStyle(9, 0xffdc73, 1);
    illustration.strokeEllipse(raftX, raftY, 390, 158);
    illustration.fillStyle(0xebb44f, 1);
    illustration.fillEllipse(raftX, raftY - 3, 364, 139);
    illustration.fillStyle(0x80c944, 1);
    illustration.fillEllipse(raftX, raftY - 8, 332, 112);
    illustration.lineStyle(3, 0xd5f579, 0.9);
    illustration.strokeEllipse(raftX, raftY - 8, 332, 112);
    for (let plank = -2; plank <= 2; plank++) {
      const plankY = raftY - 8 + plank * 15;
      illustration.lineStyle(3, plank % 2 === 0 ? 0x5b9c3c : 0x9cdb4e, 0.8);
      illustration.lineBetween(raftX - 126, plankY, raftX + 126, plankY);
    }

    const personX = raftX;
    const headY = raftY - 126;

    illustration.fillStyle(0x7b382c, 1);
    illustration.beginPath();
    illustration.moveTo(personX - 18, raftY - 92);
    illustration.lineTo(personX - 36, raftY - 92);
    illustration.lineTo(personX - 54, raftY - 78);
    illustration.lineTo(personX - 57, raftY - 51);
    illustration.lineTo(personX - 49, raftY - 23);
    illustration.lineTo(personX - 41, raftY + 4);
    illustration.lineTo(personX - 30, raftY + 17);
    illustration.lineTo(personX + 30, raftY + 17);
    illustration.lineTo(personX + 41, raftY + 4);
    illustration.lineTo(personX + 49, raftY - 23);
    illustration.lineTo(personX + 57, raftY - 51);
    illustration.lineTo(personX + 54, raftY - 78);
    illustration.lineTo(personX + 36, raftY - 92);
    illustration.lineTo(personX + 18, raftY - 92);
    illustration.closePath();
    illustration.fillPath();

    illustration.fillStyle(0xf05a3c, 1);
    illustration.beginPath();
    illustration.moveTo(personX - 17, raftY - 88);
    illustration.lineTo(personX - 34, raftY - 88);
    illustration.lineTo(personX - 50, raftY - 75);
    illustration.lineTo(personX - 52, raftY - 50);
    illustration.lineTo(personX - 45, raftY - 23);
    illustration.lineTo(personX - 37, raftY + 1);
    illustration.lineTo(personX - 27, raftY + 13);
    illustration.lineTo(personX + 27, raftY + 13);
    illustration.lineTo(personX + 37, raftY + 1);
    illustration.lineTo(personX + 45, raftY - 23);
    illustration.lineTo(personX + 52, raftY - 50);
    illustration.lineTo(personX + 50, raftY - 75);
    illustration.lineTo(personX + 34, raftY - 88);
    illustration.lineTo(personX + 17, raftY - 88);
    illustration.closePath();
    illustration.fillPath();
    illustration.lineStyle(4, 0xffd06a, 1);
    illustration.lineBetween(personX - 22, raftY - 98, personX - 22, raftY - 6);
    illustration.lineBetween(personX + 22, raftY - 98, personX + 22, raftY - 6);
    illustration.fillStyle(0xffc857, 1);
    illustration.fillRoundedRect(personX - 46, raftY - 50, 92, 18, 8);
    illustration.fillStyle(0xf0c49b, 1);
    illustration.fillRoundedRect(personX - 13, headY + 18, 26, 22, 8);
    illustration.fillStyle(0x5f3b2b, 1);
    illustration.fillCircle(personX, headY - 2, 33);
    illustration.fillStyle(0x49352c, 1);
    illustration.fillEllipse(personX, headY - 11, 61, 43);
    illustration.fillCircle(personX - 20, headY - 4, 12);
    illustration.fillCircle(personX + 20, headY - 4, 12);
    illustration.lineStyle(3, 0x9d6943, 0.95);
    illustration.lineBetween(personX - 14, headY - 20, personX - 6, headY - 25);
    illustration.lineBetween(personX + 3, headY - 24, personX + 12, headY - 19);

    illustration.lineStyle(19, 0xf05a3c, 1);
    illustration.lineBetween(personX - 40, raftY - 82, personX - 92, raftY - 38);
    illustration.lineBetween(personX + 40, raftY - 82, personX + 92, raftY - 38);
    illustration.lineStyle(13, 0xf0bd8a, 1);
    illustration.lineBetween(personX - 88, raftY - 41, personX - 113, raftY - 20);
    illustration.lineBetween(personX + 88, raftY - 41, personX + 113, raftY - 20);
    illustration.fillStyle(0xffd1a0, 1);
    illustration.fillCircle(personX - 114, raftY - 19, 10);
    illustration.fillCircle(personX + 114, raftY - 19, 10);

    for (const [side, delay] of [[-1, 0], [1, 180]] as const) {
      const leg = this.add
        .graphics()
        .setPosition(personX + side * 22, raftY + 7)
        .setDepth(2);
      leg.lineStyle(20, 0x283b47, 1);
      leg.lineBetween(0, 0, side * 3, 26);
      leg.lineStyle(15, 0xf0bd8a, 1);
      leg.lineBetween(side * 3, 23, side * 8, 50);
      leg.lineStyle(13, 0xf0bd8a, 1);
      leg.lineBetween(side * 8, 48, side * 5, 82);
      leg.fillStyle(0xf6d0a1, 1);
      leg.fillEllipse(side * 5, 85, 24, 12);

      this.tweens.add({
        targets: leg,
        angle: side * 17,
        duration: 360,
        delay,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      });
    }

    this.tweens.add({
      targets: [illustration, splash],
      y: 5,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });

    applyVolume(loadSettings());
    audio.startMusic(0.15);

    const panel = makePanel(
      this,
      ui.gameTitle,
      ui.menuSubtitle,
      [
        { label: 'Выбор уровня', onTap: () => this.scene.start('LevelSelectScene') },
        { label: 'Достижения', onTap: () => this.scene.start('AchievementsScene') },
        { label: 'Статистика', onTap: () => this.scene.start('StatsScene') },
        { label: 'Настройки', onTap: () => this.scene.start('SettingsScene') },
      ],
      0.32,
      undefined,
      -96,
    );
    panel.setPosition(this.scale.width / 2, this.scale.height / 2);
  }
}
