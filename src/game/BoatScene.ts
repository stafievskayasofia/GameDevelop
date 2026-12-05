import Phaser from 'phaser';
import { GAME_CONFIG, DeathReason, Vec2 } from './GAME_CONFIG';
import { Boat } from './Boat';
import { Player } from './Player';
import { Level, LEVELS } from './Levels';
import { createFallbackTextures } from './Textures';
import { formatTime, makePanel } from './Ui';
import { audio, type SfxName } from './audio';
import { controlsHint, loadSettings, type Settings } from './settings';

interface SceneData {
  levelIndex?: number;
}

export class BoatScene extends Phaser.Scene {
  private levelIndex = 0;
  private level!: Level;
  private boat!: Boat;
  private player!: Player;
  private ending = false; // идём на следующий уровень
  private gameOver = false;
  private paused = false;
  private elapsed = 0; // игровое время уровня, сек (не растёт на паузе)
  private settings!: Settings;
  /** Коды удерживаемых клавиш (ввод настраиваемый, поэтому не через Phaser Key). */
  private held = new Set<string>();
  private lastSound: Record<string, number> = {};
  private musicIntensity = 0;
  private wakeParticles: Phaser.GameObjects.GameObject[] = [];
  private hintPanel: Phaser.GameObjects.Container | null = null;
  private hud!: Phaser.GameObjects.Container;
  private timeText!: Phaser.GameObjects.Text;
  private pausePanel: Phaser.GameObjects.Container | null = null;
  private overPanel: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('BoatScene');
  }

  init(data: SceneData): void {
    this.levelIndex = data.levelIndex ?? 0;
    this.ending = false;
    this.gameOver = false;
    this.paused = false;
    this.elapsed = 0;
    this.pausePanel = null;
    this.overPanel = null;
    this.held.clear();
    this.lastSound = {};
    this.wakeParticles = [];
    this.hintPanel = null;

    this.settings = loadSettings();
  }

  preload(): void {
    this.load.crossOrigin = 'anonymous';
    for (const [key, url] of Object.entries(GAME_CONFIG.assets)) {
      if (url) this.load.image(key, url);
    }
  }

  create(): void {
    createFallbackTextures(this); // то, что не загрузилось, рисуется программно

    this.level = new Level(LEVELS[this.levelIndex]);
    this.level.load();
    this.add
      .tileSprite(0, -this.level.path.length / 2, 1400, this.level.path.length + 500, 'forest-ground')
      .setDepth(-1);
    this.level.path.draw(this);
    this.drawFinishLine();
    for (const obstacle of this.level.obstacles) obstacle.draw(this);

    this.boat = new Boat(this, this.level.start, this.level.start.angle);
    this.player = new Player(this, this.boat);

    const cam = this.cameras.main;
    const { zoom, followLerp, backgroundColor } = GAME_CONFIG.camera;
    cam.setBackgroundColor(backgroundColor);
    cam.setZoom(zoom);
    cam.centerOn(this.level.start.x, this.level.start.y);
    cam.startFollow(this.boat.sprite, true, followLerp, followLerp);

    if (!this.input.keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }
    // Клавиши настраиваемые, поэтому держим собственный набор кодов.
    this.input.keyboard.on('keydown', (event: KeyboardEvent) => this.held.add(event.code));
    this.input.keyboard.on('keyup', (event: KeyboardEvent) => this.held.delete(event.code));

    this.createHud();

    if (this.level.hint && (this.levelIndex === 0 || this.settings.hints)) {
      const ui = GAME_CONFIG.ui;
      const hint = this.add
        .text(
          0,
          this.scale.height / 2 - 40,
          `${this.level.hint}\n${controlsHint(this.settings)}`,
          {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '17px',
            color: '#fff3d6',
            backgroundColor: '#263d32e8',
            padding: { x: 12, y: 8 },
            align: 'center',
            wordWrap: { width: this.scale.width - 60 },
          },
        )
        .setOrigin(0.5)
        .setDepth(ui.hudDepth + 1);
      this.hintPanel = this.add.container(0, 0, [hint]).setDepth(ui.hudDepth + 1);
      this.pinToCamera(this.hintPanel);
      this.tweens.add({
        targets: hint,
        alpha: 0,
        delay: 6000,
        duration: 800,
        onComplete: () => {
          this.hintPanel?.destroy();
          this.hintPanel = null;
        },
      });
    }

    // Музыка: чем дальше по игре, тем бодрее.
    this.musicIntensity = LEVELS.length > 1 ? this.levelIndex / (LEVELS.length - 1) : 0;
    audio.startMusic(this.musicIntensity);
    this.events.once('shutdown', () => {
      audio.stopMusic();
      audio.setCurrent(false);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, GAME_CONFIG.maxDt);

    // Интерфейс приклеен к центру камеры, поэтому его переставляем каждый кадр —
    // в том числе когда игра стоит на паузе или показан Game Over.
    this.pinToCamera(this.hud);
    if (this.pausePanel) this.pinToCamera(this.pausePanel);
    if (this.overPanel) this.pinToCamera(this.overPanel);
    if (this.hintPanel) this.pinToCamera(this.hintPanel);

    if (this.paused || this.ending || this.gameOver) return;

    this.elapsed += dt;
    this.timeText.setText(formatTime(this.elapsed));

    const { path } = this.level;
    const boat = this.boat;

    this.handleInput(dt);

    // Лёгкое течение вдоль русла + физика плота.
    const flow = path.getFlowAt(boat.position.x, boat.position.y);
    boat.applyImpulse({ x: flow.x * dt, y: flow.y * dt });
    boat.update(dt);
    this.collideWithBanks();

    let inCurrent = false;
    for (const obstacle of this.level.obstacles) {
      if (!obstacle.checkCollision(boat)) continue;

      const wasDead = boat.dead;
      obstacle.applyEffect(boat, dt);
      // Звук гибели сыграет handleDeath, чтобы не накладывать два звука.
      if (!wasDead && boat.dead) continue;

      if (obstacle.sound === 'current') inCurrent = true;
      else this.playSound(obstacle.sound);
    }
    audio.setCurrent(inCurrent);

    boat.syncSprite();
    this.player.syncSprite();

    if (boat.dead) {
      this.handleDeath();
      return;
    }

    if (path.nearest(boat.position.x, boat.position.y).s >= path.length - GAME_CONFIG.finishMargin) {
      this.finishLevel((this.levelIndex + 1) % LEVELS.length);
    }
  }

  private handleInput(dt: number): void {
    const { held, settings } = this;
    const left = held.has(settings.keys.left) ? 1 : 0;
    const right = held.has(settings.keys.right) ? 1 : 0;

    // ← →: игрок бежит по краю плота.
    this.player.run(left - right, dt);

    // Space (или настроенная клавиша): игрок гребёт ногами — толчок в точке, где он держится.
    if (held.has(settings.keys.kick)) {
      const dir = this.player.kickDirection();
      const force = GAME_CONFIG.boat.thrust * dt;
      this.boat.applyImpulse({ x: dir.x * force, y: dir.y * force }, this.player.worldPosition());

      // Плеск — с троттлингом (не чаще раза в 180 мс).
      this.playSound('splash', 180);

      // След на воде: белые барашки за кормой.
      this.spawnWake();
    }
  }

  /** След на воде: белые волнистые барашки за кормой плота. */
  private spawnWake(): void {
    const feet = this.player.feetPosition();
    const legAngle = this.boat.angle + this.player.angleOnBoat;
    const perpAngle = legAngle + Math.PI / 2;
    const trailOffsets = [0, 18];

    for (const distance of trailOffsets) {
      for (const spread of [-6, 6]) {
        const x =
          feet.x +
          Math.cos(legAngle) * distance +
          Math.cos(perpAngle) * spread;
        const y =
          feet.y +
          Math.sin(legAngle) * distance +
          Math.sin(perpAngle) * spread;

        const circle = this.add
          .circle(x, y, 4 + Math.random() * 3, 0xffffff, 0.35)
          .setDepth(4);
        this.wakeParticles.push(circle);

        this.tweens.add({
          targets: circle,
          scale: 2.5,
          alpha: 0,
          duration: 800 + Math.random() * 400,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            const idx = this.wakeParticles.indexOf(circle);
            if (idx !== -1) this.wakeParticles.splice(idx, 1);
            circle.destroy();
          },
        });
      }
    }

    // Поддерживаем разумное количество частиц.
    while (this.wakeParticles.length > 60) {
      const oldest = this.wakeParticles.shift();
      oldest?.destroy();
    }
  }

  /** Воспроизвести звук с троттлингом (не чаще gapMs). */
  private playSound(name: SfxName, gapMs = 120): void {
    const now = this.time.now;
    const last = this.lastSound[name] ?? -Infinity;
    if (now - last < gapMs) return;
    this.lastSound[name] = now;
    audio.play(name);
  }

  /** Берега — стенки: плот не выходит за воду и слегка отскакивает. */
  private collideWithBanks(): void {
    const { path } = this.level;
    const boat = this.boat;
    if (path.isOnPath(boat.position.x, boat.position.y, boat.radius)) return;

    // Отскок — мягкий шлёпок.
    this.playSound('bank', 200);

    const hit = path.nearest(boat.position.x, boat.position.y);
    const ox = (boat.position.x - hit.x) / hit.distance;
    const oy = (boat.position.y - hit.y) / hit.distance;
    const limit = path.halfWidth - boat.radius;
    boat.position.x = hit.x + ox * limit;
    boat.position.y = hit.y + oy * limit;

    const vn = boat.velocity.x * ox + boat.velocity.y * oy;
    if (vn > 0) {
      const k = 1 + GAME_CONFIG.river.bankRestitution;
      boat.velocity.x -= k * vn * ox;
      boat.velocity.y -= k * vn * oy;
    }
  }

  private drawFinishLine(): void {
    const f = this.level.finish;
    this.add
      .rectangle(f.x, f.y, 18, this.level.path.halfWidth * 2, GAME_CONFIG.finish.darkColor, 0.94)
      .setRotation(f.angle)
      .setDepth(2);

    let tile = 0;
    for (let lateral = -this.level.path.halfWidth + 10; lateral < this.level.path.halfWidth; lateral += 20) {
      const x = f.x - Math.sin(f.angle) * lateral;
      const y = f.y + Math.cos(f.angle) * lateral;
      this.add
        .rectangle(
          x,
          y,
          16,
          18,
          tile % 2 === 0 ? GAME_CONFIG.finish.color : GAME_CONFIG.finish.darkColor,
          1,
        )
        .setRotation(f.angle)
        .setDepth(3);
      tile++;
    }
  }

  private finishLevel(nextIndex: number): void {
    if (this.ending) return;
    this.ending = true;
    this.time.delayedCall(GAME_CONFIG.nextLevelDelayMs, () => {
      this.scene.restart({ levelIndex: nextIndex });
    });
  }

  // ── Интерфейс: HUD, пауза, Game Over ───────────────────────────────────

  /**
   * Интерфейс живёт в мировых координатах, но ставится в центр видимой области
   * и уменьшается на zoom камеры — так он выглядит экранным и при этом корректно
   * попадает кликами (в отличие от camera.ignore).
   */
  private pinToCamera(ui: Phaser.GameObjects.Container): void {
    const cam = this.cameras.main;
    // worldView — видимая область в мировых координатах, корректна при любом zoom.
    const view = cam.worldView;
    ui.setPosition(view.centerX, view.centerY).setScale(1 / cam.zoom);
  }

  private createHud(): void {
    const ui = GAME_CONFIG.ui;
    const { width, height } = this.scale;
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'system-ui, sans-serif',
      fontSize: `${ui.hudFontSize}px`,
      color: ui.hudColor,
      backgroundColor: ui.hudBackground,
      padding: { x: 10, y: 6 },
    };

    const levelText = this.add
      .text(-width / 2 + ui.hudMargin, -height / 2 + ui.hudMargin, this.levelLabel(), style)
      .setOrigin(0, 0);

    const pauseButton = this.add
      .text(width / 2 - ui.hudMargin, -height / 2 + ui.hudMargin, ui.pauseLabel, style)
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    pauseButton.on('pointerover', () => pauseButton.setColor(ui.buttonHoverColor));
    pauseButton.on('pointerout', () => pauseButton.setColor(ui.hudColor));
    pauseButton.on('pointerdown', () => this.setPaused(true));

    // Таймер — слева от кнопки паузы.
    this.timeText = this.add
      .text(
        pauseButton.x - pauseButton.displayWidth - ui.hudGap,
        -height / 2 + ui.hudMargin,
        formatTime(0),
        style,
      )
      .setOrigin(1, 0);

    this.hud = this.add
      .container(0, 0, [levelText, this.timeText, pauseButton])
      .setDepth(ui.hudDepth);
  }

  /** Подпись уровня в интерфейсе: без названия, только номер. */
  private levelLabel(): string {
    return `Уровень ${this.levelIndex + 1}`;
  }

  private setPaused(value: boolean): void {
    this.paused = value;
    this.hud.setVisible(!value);

    if (!value) {
      this.pausePanel?.setVisible(false);
      audio.startMusic(this.musicIntensity);
      return;
    }

    audio.stopMusic();
    audio.setCurrent(false);
    this.held.clear(); // иначе после паузы плот продолжит «грести»

    if (!this.pausePanel) {
      this.pausePanel = makePanel(
        this,
        'ПАУЗА',
        `${this.levelLabel()} · время ${formatTime(this.elapsed)}`,
        [
          { label: 'Продолжить', onTap: () => this.setPaused(false) },
          { label: 'Меню', onTap: () => this.gotoMenu() },
        ],
      );
      this.pinToCamera(this.pausePanel);
    }
    this.pausePanel.setVisible(true);
  }

  /** Плот погиб: сначала эффект и звук, потом окно Game Over. */
  private handleDeath(): void {
    this.gameOver = true;
    const reason = this.boat.deadReason ?? 'spike';

    if (reason === 'spike') {
      audio.play('spike');
      this.boat.sprite.setVisible(false);
      this.player.sprite.setVisible(false);
      this.playExplosion({ x: this.boat.position.x, y: this.boat.position.y });
    } else {
      audio.play('gap');
      this.playDrown();
    }

    audio.stopMusic();
    this.time.delayedCall(GAME_CONFIG.deathDelayMs, () => this.showGameOver(reason));
  }

  /** Плот лопается: вспышка + разлетающиеся осколки. */
  private playExplosion(at: Vec2): void {
    const e = GAME_CONFIG.explosion;

    const flash = this.add.circle(at.x, at.y, e.flashRadius, 0xffffff, 0.9).setDepth(7);
    this.tweens.add({
      targets: flash,
      scale: 2.4,
      alpha: 0,
      duration: e.durationMs,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });

    for (let i = 0; i < e.shardCount; i++) {
      const a = (i / e.shardCount) * Math.PI * 2;
      const shard = this.add
        .rectangle(at.x, at.y, e.shardSize, e.shardSize, i % 2 === 0 ? 0xef4444 : 0xf8fafc)
        .setDepth(7);
      this.tweens.add({
        targets: shard,
        x: at.x + Math.cos(a) * e.shardDistance,
        y: at.y + Math.sin(a) * e.shardDistance,
        angle: e.shardSpin,
        alpha: 0,
        duration: e.durationMs,
        ease: 'Cubic.easeOut',
        onComplete: () => shard.destroy(),
      });
    }
  }

  /** Плот уходит в дыру: тонет, уменьшаясь и растворяясь. */
  private playDrown(): void {
    for (const sprite of [this.boat.sprite, this.player.sprite]) {
      this.tweens.add({
        targets: sprite,
        scale: sprite.scale * 0.3,
        alpha: 0,
        duration: GAME_CONFIG.deathDelayMs,
        ease: 'Cubic.easeIn',
      });
    }
  }

  private showGameOver(reason: DeathReason): void {
    this.overPanel = makePanel(this, 'GAME OVER', GAME_CONFIG.messages[reason], [
      { label: 'Сначала', onTap: () => this.scene.restart({ levelIndex: this.levelIndex }) },
      { label: 'Меню', onTap: () => this.gotoMenu() },
    ]);
    this.pinToCamera(this.overPanel);
  }

  private gotoMenu(): void {
    this.scene.start('MenuScene', { levelIndex: this.levelIndex });
  }
}
