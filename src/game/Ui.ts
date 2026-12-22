import Phaser from 'phaser';
import { GAME_CONFIG } from './GAME_CONFIG';

const FONT_FAMILY = 'Georgia, "Times New Roman", serif';
const c = GAME_CONFIG.ui;

/** Формат времени: 01:23.4 */
export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const t = Math.floor((seconds % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

/** Иллюстрированный лесной фон с рекой для меню и настроек. */
export function drawForestBackdrop(scene: Phaser.Scene): void {
  const { width, height } = scene.scale;
  const river = GAME_CONFIG.river;
  scene.cameras.main.setBackgroundColor(GAME_CONFIG.camera.backgroundColor);

  const g = scene.add.graphics().setDepth(-10);
  g.fillStyle(GAME_CONFIG.camera.backgroundColor, 1);
  g.fillRect(0, 0, width, height);

  for (let y = -24, row = 0; y < height + 40; y += 72, row++) {
    const centerX = width / 2 + Math.sin(y / 150) * 92;
    for (const side of [-1, 1]) {
      const x = centerX + side * (river.width / 2 + river.bankThickness + 28);
      const size = 14 + (row % 3) * 3;
      g.fillStyle(0x1e382b, 0.9);
      g.fillCircle(x, y, size + 5);
      g.fillStyle(river.foliageColor, 0.95);
      g.fillCircle(x - 8, y - 5, size);
      g.fillCircle(x + 7, y + 3, size * 0.78);
      g.fillStyle(river.foliageHighlightColor, 0.76);
      g.fillCircle(x - 10, y - 9, size * 0.42);
    }
  }

  const points: Array<{ x: number; y: number }> = [];
  for (let y = -40; y <= height + 40; y += 24) {
    points.push({
      x: width / 2 + Math.sin(y / 150) * 92 + Math.sin(y / 73) * 12,
      y,
    });
  }

  const drawRiverBand = (lineWidth: number, color: number): void => {
    g.lineStyle(lineWidth, color, 1);
    g.beginPath();
    points.forEach((point, index) => {
      if (index === 0) g.moveTo(point.x, point.y);
      else g.lineTo(point.x, point.y);
    });
    g.strokePath();
  };

  drawRiverBand(river.width + river.bankThickness * 2 + 12, 0x273c30);
  drawRiverBand(river.width + river.bankThickness * 2, river.bankColor);
  drawRiverBand(river.width + 6, river.edgeColor);
  drawRiverBand(river.width - river.edgeWidth * 2, river.waterColor);

  g.lineStyle(3, river.waterHighlightColor, 0.35);
  for (let i = 0; i < points.length - 4; i += 5) {
    const point = points[i];
    g.beginPath();
    g.moveTo(point.x - 26, point.y + 2);
    g.lineTo(point.x + 14, point.y - 4);
    g.strokePath();
  }
}

/** Кнопка — текст с подложкой. Возвращает Text (чтобы cam.ignore рекурсивно работал через Container). */
export function makeButton(
  scene: Phaser.Scene,
  label: string,
  onTap: () => void,
): Phaser.GameObjects.Text {
  const text = scene.add
    .text(0, 0, label, {
      fontFamily: FONT_FAMILY,
      fontSize: `${c.buttonFontSize}px`,
      color: c.buttonColor,
      backgroundColor: c.buttonBackground,
      padding: { x: 26, y: 12 },
    })
    .setOrigin(0.5)
    .setInteractive({ useHandCursor: true });

  text.on('pointerover', () => { text.setColor(c.buttonHoverColor).setScale(1.05); });
  text.on('pointerout', () => { text.setColor(c.buttonColor).setScale(1); });
  text.on('pointerdown', onTap);
  return text;
}

export interface SliderSpec {
  /** Центр дорожки в координатах сцены (слайдер кладётся прямо в сцену, без контейнера). */
  x: number;
  y: number;
  value: number; // 0..1
  width: number;
  onChange: (value: number) => void;
}

/**
 * Ползунок: дорожка, ручка, процент. Возвращает созданные объекты,
 * чтобы вызывающий мог их удалить/перекрасить.
 */
export function makeSlider(
  scene: Phaser.Scene,
  spec: SliderSpec,
): Phaser.GameObjects.GameObject[] {
  const depth = c.panelDepth + 1;
  const left = spec.x - spec.width / 2;

  const track = scene.add.graphics().setDepth(depth);
  const knob = scene.add.circle(0, spec.y, 12, c.panelStroke).setDepth(depth + 1);
  const valueText = scene.add
    .text(0, spec.y + 20, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      color: c.accentColor,
    })
    .setOrigin(0.5)
    .setDepth(depth + 1);

  // Невидимая зона поверх дорожки — по ней и тянем.
  const zone = scene.add
    .zone(spec.x, spec.y, spec.width + 24, 40)
    .setDepth(depth + 2)
    .setInteractive({ useHandCursor: true });

  const draw = (v: number) => {
    track.clear();
    track.fillStyle(0x536b43, 1);
    track.fillRect(left, spec.y - 4, spec.width, 8);
    track.fillStyle(c.panelStroke, 1);
    track.fillRect(left, spec.y - 4, spec.width * v, 8);
    knob.x = left + spec.width * v;
    valueText.setPosition(knob.x, spec.y + 22);
    valueText.setText(`${Math.round(v * 100)}%`);
  };

  const apply = (worldX: number) => {
    const v = Math.max(0, Math.min(1, (worldX - left) / spec.width));
    draw(v);
    spec.onChange(v);
  };

  zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    apply(pointer.x);
    const move = (p: Phaser.Input.Pointer) => apply(p.x);
    const stop = () => {
      scene.input.off('pointermove', move);
      scene.input.off('pointerup', stop);
    };
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', stop);
  });

  draw(spec.value);
  return [track, knob, valueText, zone];
}

export interface PanelButton {
  label: string;
  /** Если не задан — кнопка рисуется как некликабельная акцентная надпись. */
  onTap?: () => void;
}

/**
 * Модальное окно поверх мира: затемнение + плашка + заголовок + подпись + кнопки.
 * Координаты детей — пиксели от центра контейнера.
 * Вызывающий обязан: 1) вызвать camera.ignore(panel) для каждого слоя; 2)
 * приклеить контейнер к центру камеры (pinToCamera) каждый кадр.
 */
export function makePanel(
  scene: Phaser.Scene,
  title: string,
  subtitle: string,
  buttons: PanelButton[],
  dimAlpha = c.dimAlpha,
  subtitleColor = c.accentColor,
  offsetY = 0,
): Phaser.GameObjects.Container {
  const { width, height } = scene.scale;

  const panelHeight = c.panelTopGap + buttons.length * c.buttonStep + c.panelBottomGap;

  // Затемнение на весь экран
  const dim = scene.add.rectangle(0, 0, width, height, c.dimColor, dimAlpha).setInteractive();

  // Плашка (offsetY позволяет сдвинуть её, оставив затемнение на весь экран)
  const plate = scene.add
    .rectangle(0, offsetY, c.panelWidth, panelHeight, c.panelColor, 0.95)
    .setStrokeStyle(2, c.panelStroke);
  const innerBorder = scene.add
    .rectangle(0, offsetY, c.panelWidth - 12, panelHeight - 12, 0xffffff, 0)
    .setStrokeStyle(1, 0xc3a36a, 0.75);

  // Заголовок
  const titleText = scene.add
    .text(0, -panelHeight / 2 + c.titleOffset + offsetY, title, {
      fontFamily: FONT_FAMILY,
      fontSize: `${c.titleFontSize}px`,
      color: '#354632',
    })
    .setOrigin(0.5);

  // Подпись
  // Подпись: чем больше строк, тем ниже её центр (чтобы не налезать на заголовок).
  const subtitleLines = subtitle.split('\n').length;
  const subtitleY =
    -panelHeight / 2 + c.subtitleOffset + Math.max(0, subtitleLines - 2) * 11 + offsetY;

  const subtitleText = scene.add
    .text(0, subtitleY, subtitle, {
      fontFamily: FONT_FAMILY,
      fontSize: `${c.subtitleFontSize}px`,
      color: subtitleColor,
      align: 'center',
      wordWrap: { width: c.panelWidth - 60 },
    })
    .setOrigin(0.5);

  const children: Phaser.GameObjects.GameObject[] = [dim, plate, innerBorder, titleText, subtitleText];

  // Кнопки
  buttons.forEach((b, i) => {
    const y = -panelHeight / 2 + c.panelTopGap + c.buttonStep / 2 + i * c.buttonStep + offsetY;
    if (b.onTap) {
      const btn = makeButton(scene, b.label, b.onTap);
      btn.y = y;
      children.push(btn);
      return;
    }
    const label = scene.add
      .text(0, y, b.label, {
        fontFamily: FONT_FAMILY,
        fontSize: `${c.buttonFontSize}px`,
        fontStyle: 'bold',
        color: c.recordColor,
        align: 'center',
        wordWrap: { width: c.panelWidth - 40 },
      })
      .setOrigin(0.5);
    children.push(label);
  });

  return scene.add.container(0, 0, children).setDepth(c.panelDepth);
}
