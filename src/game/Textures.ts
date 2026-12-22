import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';

function makeTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (g: Phaser.GameObjects.Graphics) => void,
): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, width, height);
  g.destroy();
}

function drawPlayer(g: Phaser.GameObjects.Graphics, kickFrame: number): void {
  const leftFootY = 25 + kickFrame * 5;
  const rightFootY = 49 - kickFrame * 5;
  const leftFootX = 15 + Math.abs(kickFrame) * 3;
  const rightFootX = 15 - Math.abs(kickFrame) * 3;

  g.fillStyle(0x173b40, 0.28);
  g.fillEllipse(46, 43, 82, 27);

  g.lineStyle(8, 0x25394a, 1);
  g.lineBetween(42, 34, leftFootX, leftFootY);
  g.lineBetween(42, 40, rightFootX, rightFootY);
  g.lineStyle(5, 0x496b7c, 1);
  g.lineBetween(33, 31, leftFootX, leftFootY);
  g.lineBetween(33, 43, rightFootX, rightFootY);
  g.fillStyle(0x283b47, 1);
  g.fillEllipse(leftFootX - 3, leftFootY - 1, 10, 7);
  g.fillEllipse(rightFootX - 3, rightFootY + 1, 10, 7);
  g.fillStyle(0xf1c27d, 1);
  g.fillEllipse(leftFootX - 3, leftFootY - 2, 6, 3.5);
  g.fillEllipse(rightFootX - 3, rightFootY, 6, 3.5);

  g.fillStyle(0x9a4f2e, 1);
  g.fillEllipse(54, 33, 34, 31);
  g.fillStyle(0xe8753f, 1);
  g.fillEllipse(54, 31, 31, 29);
  g.lineStyle(2, 0x783c2b, 1);
  g.strokeEllipse(54, 31, 31, 29);
  g.fillStyle(0xf6bd62, 1);
  g.fillEllipse(53, 24, 8, 5);
  g.fillEllipse(53, 38, 8, 5);
  g.lineStyle(2, 0xffd996, 0.95);
  g.lineBetween(48, 20, 59, 20);
  g.lineBetween(48, 43, 59, 43);
  g.fillStyle(0x546a45, 1);
  g.fillRect(51, 26, 6, 11);

  g.lineStyle(6, 0xf2bd86, 1);
  g.lineBetween(62, 25, 82, 18);
  g.lineBetween(62, 39, 82, 46);
  g.fillStyle(0xe8753f, 1);
  g.fillCircle(64, 24, 4);
  g.fillCircle(64, 40, 4);
  g.fillStyle(0xf6d0a1, 1);
  g.fillCircle(84, 18, 4);
  g.fillCircle(84, 46, 4);

  g.fillStyle(0x6d412e, 1);
  g.fillCircle(71, 32, 11);
  g.fillStyle(0xf0c49b, 1);
  g.fillCircle(72, 34, 8);
  g.fillStyle(0x49352c, 1);
  g.fillEllipse(70, 27, 16, 10);
  g.fillCircle(78, 31, 3);
  g.fillStyle(0x263e39, 1);
  g.fillCircle(75, 34, 1.2);
}

/** Иллюстрированные текстуры, используемые при отсутствии собственных ассетов. */
export function createFallbackTextures(scene: Phaser.Scene): void {
  GAME_CONFIG.biomes.forEach((biome, index) => {
    makeTexture(scene, `forest-ground-${index}`, 128, 128, (g) => {
      g.fillStyle(biome.groundColor, 1);
      g.fillRect(0, 0, 128, 128);

      for (let y = 16; y < 128; y += 32) {
        for (let x = 16; x < 128; x += 32) {
          g.fillStyle(biome.bankShadowColor, 0.42);
          g.fillCircle(x, y, 7);
          g.fillStyle(biome.foliageColor, 0.5);
          g.fillCircle(x - 4, y - 3, 5);
          g.fillCircle(x + 5, y + 3, 4);
          g.fillStyle(biome.foliageHighlightColor, 0.34);
          g.fillCircle(x - 4, y - 5, 2);
        }
      }

      g.fillStyle(biome.bankColor, 0.2);
      for (const [x, y] of [[8, 8], [40, 24], [72, 8], [104, 24], [24, 56], [88, 56]]) {
        g.fillCircle(x, y, 1.5);
      }
    });
  });

  makeTexture(scene, 'raft', 96, 96, (g) => {
    g.fillStyle(0x243b31, 0.35);
    g.fillEllipse(50, 55, 80, 72);
    g.fillStyle(0x563a28, 1);
    g.fillCircle(48, 47, 40);
    g.fillStyle(0x8b6038, 1);
    g.fillCircle(48, 46, 37);

    const planks = [
      { y: 20, half: 22, color: 0xb47c45 },
      { y: 33, half: 31, color: 0xc28b4d },
      { y: 46, half: 34, color: 0xd29a59 },
      { y: 59, half: 31, color: 0xbd8549 },
      { y: 72, half: 22, color: 0xa87340 },
    ];

    planks.forEach((plank, index) => {
      const left = 48 - plank.half;
      const right = 48 + plank.half;
      g.lineStyle(15, 0x68452e, 1);
      g.lineBetween(left, plank.y, right, plank.y);
      g.lineStyle(11, plank.color, 1);
      g.lineBetween(left, plank.y - 1, right, plank.y - 1);
      g.lineStyle(2, 0xf0c27b, 0.72);
      g.lineBetween(left + 5, plank.y - 5, right - 5, plank.y - 5);
      g.fillStyle(0x68452e, 1);
      g.fillCircle(left, plank.y, 6);
      g.fillCircle(right, plank.y, 6);
      g.fillStyle(plank.color, 1);
      g.fillCircle(left, plank.y - 1, 4.5);
      g.fillCircle(right, plank.y - 1, 4.5);

      if (index === 1 || index === 3) {
        g.fillStyle(0x744c30, 0.85);
        g.fillEllipse(index === 1 ? 39 : 58, plank.y, 5, 2.5);
        g.fillStyle(0xe5b56d, 0.9);
        g.fillCircle(index === 1 ? 39 : 58, plank.y - 1, 1);
      }
    });

    g.lineStyle(3, 0xead8ae, 1);
    g.strokeCircle(48, 47, 39);
    g.lineStyle(2, 0x6a4830, 0.9);
    g.strokeCircle(48, 47, 34);

    for (const x of [30, 66]) {
      g.lineStyle(3, 0x644832, 1);
      g.lineBetween(x, 15, x, 79);
      g.lineStyle(1.5, 0xe7c991, 0.9);
      g.lineBetween(x - 2, 17, x - 2, 77);
      for (const y of [26, 68]) {
        g.fillStyle(0xefd39a, 1);
        g.fillCircle(x, y, 2.4);
      }
    }
  });

  makeTexture(scene, 'player', 96, 64, (g) => drawPlayer(g, 0));
  makeTexture(scene, 'player-kick-1', 96, 64, (g) => drawPlayer(g, -1));
  makeTexture(scene, 'player-kick-2', 96, 64, (g) => drawPlayer(g, 1));

  makeTexture(scene, 'spike', 64, 64, (g) => {
    g.fillStyle(0x173b40, 0.3);
    g.fillEllipse(34, 53, 45, 14);
    g.fillStyle(0x5c5140, 1);
    g.fillEllipse(32, 43, 48, 20);
    g.fillStyle(0x7d7770, 1);
    g.fillTriangle(31, 5, 44, 44, 19, 44);
    g.fillStyle(0xb9b4a9, 1);
    g.fillTriangle(31, 5, 34, 40, 19, 44);
    g.fillStyle(0x625e58, 1);
    g.fillTriangle(31, 13, 53, 48, 38, 44);
    g.fillStyle(0x969088, 1);
    g.fillTriangle(31, 13, 38, 44, 29, 46);
    g.fillStyle(0x514c46, 1);
    g.fillTriangle(12, 23, 29, 47, 7, 47);
    g.fillStyle(0xaaa49a, 1);
    g.fillTriangle(12, 23, 15, 43, 7, 47);
    g.lineStyle(2, 0x4d4942, 1);
    g.strokeCircle(32, 43, 23);
    g.lineStyle(2, 0xe2ddd1, 0.8);
    g.lineBetween(31, 8, 26, 34);
    g.lineBetween(13, 26, 17, 39);
  });

  makeTexture(scene, 'spring', 72, 72, (g) => {
    g.fillStyle(0x263c32, 0.3);
    g.fillEllipse(38, 55, 48, 18);
    g.fillStyle(0x76613f, 1);
    g.fillCircle(36, 36, 31);
    g.fillStyle(0xc8a65d, 1);
    g.fillCircle(36, 34, 29);
    g.lineStyle(4, 0x59665b, 1);
    g.strokeCircle(36, 34, 25);
    g.lineStyle(4, 0xe7e1cd, 1);
    g.beginPath();
    for (let a = 0; a <= Math.PI * 5; a += 0.18) {
      const r = 3 + a * 1.15;
      const x = 36 + Math.cos(a) * r;
      const y = 34 + Math.sin(a) * r;
      if (a === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
    g.fillStyle(0xa94e35, 1);
    g.fillCircle(36, 34, 8);
    g.fillStyle(0xf2b65f, 1);
    g.fillCircle(33, 31, 3);
    for (const [x, y] of [[36, 8], [62, 34], [36, 60], [10, 34]]) {
      g.fillStyle(0x5f5a46, 1);
      g.fillCircle(x, y, 3);
      g.fillStyle(0xf5dfaa, 1);
      g.fillCircle(x - 1, y - 1, 1);
    }
  });

  makeTexture(scene, 'rock', 88, 88, (g) => {
    g.fillStyle(0x173b40, 0.32);
    g.fillEllipse(47, 66, 70, 25);
    g.fillStyle(0x3f4b43, 1);
    g.fillCircle(44, 42, 38);
    g.fillStyle(0x777b6d, 1);
    g.fillCircle(42, 38, 33);
    g.fillStyle(0xa3a18a, 1);
    g.fillTriangle(23, 16, 52, 8, 40, 41);
    g.fillStyle(0x858875, 1);
    g.fillTriangle(52, 8, 72, 28, 40, 41);
    g.fillStyle(0x666d62, 1);
    g.fillTriangle(72, 28, 68, 58, 40, 41);
    g.fillStyle(0x92927e, 1);
    g.fillTriangle(68, 58, 44, 72, 40, 41);
    g.fillStyle(0x5a655d, 1);
    g.fillTriangle(44, 72, 17, 58, 40, 41);
    g.fillStyle(0xb5ad91, 1);
    g.fillTriangle(17, 58, 12, 31, 40, 41);
    g.lineStyle(2, 0x424e45, 1);
    g.strokeCircle(44, 42, 37);
    g.lineStyle(2, 0xd0c7a6, 0.8);
    g.lineBetween(24, 18, 43, 12);
    g.lineBetween(18, 34, 21, 51);
    g.fillCircle(56, 42, 4);
    g.fillCircle(31, 52, 3);
  });

  makeTexture(scene, 'log', 88, 44, (g) => {
    g.fillStyle(0x173b40, 0.28);
    g.fillEllipse(44, 36, 78, 12);
    g.fillStyle(0x5d3a22, 1);
    g.fillRoundedRect(4, 8, 80, 28, 13);
    g.fillStyle(0x8b5a32, 1);
    g.fillRoundedRect(6, 7, 76, 24, 11);
    g.fillStyle(0xa9713f, 1);
    g.fillRoundedRect(9, 9, 68, 7, 3);
    g.lineStyle(2, 0x6a4226, 0.9);
    g.lineBetween(22, 11, 24, 29);
    g.lineBetween(42, 10, 44, 30);
    g.lineBetween(60, 11, 62, 28);
    g.fillStyle(0xd7b079, 1);
    g.fillEllipse(8, 19, 10, 24);
    g.lineStyle(2, 0x8b5a32, 1);
    g.strokeEllipse(8, 19, 6, 16);
    g.strokeEllipse(8, 19, 2, 8);
    g.fillStyle(0x4d7a3a, 1);
    g.fillEllipse(70, 12, 11, 5);
    g.fillEllipse(76, 14, 7, 4);
  });

  makeTexture(scene, 'crocodile', 96, 48, (g) => {
    g.fillStyle(0x173b40, 0.28);
    g.fillEllipse(48, 39, 86, 13);
    // Хвост
    g.fillStyle(0x3d6b34, 1);
    g.fillTriangle(6, 24, 30, 15, 30, 34);
    // Тело
    g.fillStyle(0x4f8a3f, 1);
    g.fillEllipse(46, 24, 52, 24);
    g.fillStyle(0x6aa84f, 1);
    g.fillEllipse(44, 21, 42, 13);
    // Спинные пластины
    g.fillStyle(0x33582c, 1);
    for (const x of [34, 44, 54, 64]) g.fillTriangle(x - 4, 13, x, 7, x + 4, 13);
    // Голова и пасть
    g.fillStyle(0x4f8a3f, 1);
    g.fillRoundedRect(64, 15, 28, 15, 6);
    g.fillStyle(0x6aa84f, 1);
    g.fillRoundedRect(67, 17, 22, 6, 3);
    g.lineStyle(2, 0xf6f2d8, 1);
    for (const x of [74, 80, 86]) g.lineBetween(x, 28, x + 2, 32);
    g.fillStyle(0xfff3c4, 1);
    g.fillCircle(80, 17, 3.2);
    g.fillStyle(0x1c2a18, 1);
    g.fillCircle(80, 17, 1.5);
    g.fillStyle(0x2f5429, 1);
    g.fillCircle(90, 19, 1.4);
    // Лапы
    g.fillStyle(0x3d6b34, 1);
    g.fillEllipse(30, 35, 12, 7);
    g.fillEllipse(60, 35, 12, 7);
  });

  makeTexture(scene, 'fish', 88, 42, (g) => {
    g.fillStyle(0x173b40, 0.25);
    g.fillEllipse(46, 35, 68, 10);
    // Хвост
    g.fillStyle(0x2b5a63, 1);
    g.fillTriangle(4, 21, 22, 10, 22, 32);
    g.fillStyle(0x3e7d82, 1);
    g.fillTriangle(6, 21, 22, 14, 22, 28);
    // Тело
    g.fillStyle(0x2b5a63, 1);
    g.fillEllipse(48, 21, 58, 24);
    g.fillStyle(0x3e8a8c, 1);
    g.fillEllipse(46, 19, 46, 15);
    // Спинной плавник
    g.fillStyle(0x234c54, 1);
    g.fillTriangle(38, 10, 52, 2, 56, 12);
    // Брюхо
    g.fillStyle(0xa9d6c4, 1);
    g.fillEllipse(48, 28, 44, 8);
    // Пасть и зубы
    g.fillStyle(0x1d3b44, 1);
    g.fillTriangle(62, 24, 84, 21, 62, 17);
    g.lineStyle(1.6, 0xf8f4e3, 1);
    for (const x of [67, 72, 77]) g.lineBetween(x, 18, x + 2, 23);
    // Глаз
    g.fillStyle(0xfff0b0, 1);
    g.fillCircle(66, 15, 3.4);
    g.fillStyle(0x16232a, 1);
    g.fillCircle(66.5, 15, 1.7);
    g.fillStyle(0x8fc4a0, 0.6);
    g.fillEllipse(42, 14, 16, 3);
  });

  makeTexture(scene, 'whirlpool', 220, 220, (g) => {
    const cx = 110;
    const cy = 110;
    g.fillStyle(0x0f3038, 0.28);
    g.fillCircle(cx, cy, 104);
    g.fillStyle(0x9fe0d6, 0.12);
    g.fillCircle(cx, cy, 92);
    for (let arm = 0; arm < 4; arm++) {
      const start = (arm * Math.PI) / 2;
      g.lineStyle(5, 0xd9f6ee, 0.62);
      g.beginPath();
      for (let a = 0; a <= Math.PI * 1.25; a += 0.12) {
        const r = 12 + a * 17;
        const x = cx + Math.cos(start + a) * r;
        const y = cy + Math.sin(start + a) * r;
        if (a === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokePath();
    }
    g.fillStyle(0x0f3038, 0.5);
    g.fillCircle(cx, cy, 10);
    g.lineStyle(3, 0xd9f6ee, 0.55);
    g.strokeCircle(cx, cy, 103);
  });
}
