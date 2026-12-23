import Phaser from 'phaser';
import { reachGoal, trackGameStart } from '../analytics';
import {
  Biome,
  DeathReason,
  GAME_CONFIG,
  Vec2,
  biomeForLevel,
  biomeIndexForLevel,
} from './GAME_CONFIG';
import { Boat } from './Boat';
import { Player } from './Player';
import { Level, LEVELS } from './Levels';
import { EndlessLevel } from './Endless';
import { createFallbackTextures } from './Textures';
import { formatTime, makePanel, PanelButton } from './Ui';
import { audio, type SfxName } from './audio';
import { controlsHint, loadSettings, type Settings } from './settings';
import {
  AchievementId,
  EndlessResult,
  LevelFinishResult,
  achievementTitle,
  addPlayTime,
  distanceInMeters,
  loadProgress,
  recordDeath,
  recordEndlessFinish,
  recordEndlessStage,
  recordLevelFinish,
} from './progress';
import type { Obstacle } from './Obstacles';
import type { PathSample, RiverPath } from './RiverPath';

type GameMode = 'level' | 'endless';

interface SceneData {
  levelIndex?: number;
  mode?: GameMode;
}

type TouchAction = 'left' | 'right' | 'kick';

const PLAY_TIME_FLUSH_INTERVAL = 5; // сек: как часто сохраняем наигранное время
const TOAST_DURATION_MS = 2600;

export class BoatScene extends Phaser.Scene {
  private mode: GameMode = 'level';
  private levelIndex = 0;
  private level: Level | null = null;
  private endless: EndlessLevel | null = null;
  private biome!: Biome;
  private biomeIndex = 0;
  private boat!: Boat;
  private player!: Player;
  private ending = false; // уровень завершён, показан экран результата
  private gameOver = false;
  private paused = false;
  private elapsed = 0; // игровое время уровня, сек (не растёт на паузе)
  private unflushedTime = 0; // время, ещё не добавленное в прогресс
  private stage = 1; // «этап» бесконечного режима (для достижения «Дальний рейс»)
  private lastMeters = 0;
  private settings!: Settings;
  /** Коды удерживаемых клавиш (ввод настраиваемый, поэтому не через Phaser Key). */
  private held = new Set<string>();
  private lastSound: Record<string, number> = {};
  private musicIntensity = 0;
  private wakeParticles: Phaser.GameObjects.GameObject[] = [];
  private wakeSpawnElapsed = 0;
  private hintPanel: Phaser.GameObjects.Container | null = null;
  private touchControls!: Phaser.GameObjects.Container;
  private touchPointers = new Map<number, TouchAction>();
  private refreshTouchButtons = new Map<TouchAction, () => void>();
  private hud!: Phaser.GameObjects.Container;
  private levelText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private progressGraphics!: Phaser.GameObjects.Graphics;
  private pausePanel: Phaser.GameObjects.Container | null = null;
  private overPanel: Phaser.GameObjects.Container | null = null;
  private resultPanel: Phaser.GameObjects.Container | null = null;
  private toast: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('BoatScene');
  }

  init(data?: SceneData): void {
    this.mode = data?.mode ?? 'level';
    this.levelIndex = Phaser.Math.Clamp(data?.levelIndex ?? 0, 0, LEVELS.length - 1);
    this.level = null;
    this.endless = null;
    this.ending = false;
    this.gameOver = false;
    this.paused = false;
    this.elapsed = 0;
    this.unflushedTime = 0;
    this.stage = 1;
    this.lastMeters = 0;
    this.pausePanel = null;
    this.overPanel = null;
    this.resultPanel = null;
    this.toast = null;
    this.held.clear();
    this.lastSound = {};
    this.wakeParticles = [];
    this.wakeSpawnElapsed = 0;
    this.hintPanel = null;
    this.touchPointers.clear();
    this.refreshTouchButtons.clear();

    this.settings = loadSettings();
  }

  preload(): void {
    this.load.crossOrigin = 'anonymous';
    for (const [key, url] of Object.entries(GAME_CONFIG.assets)) {
      if (url) this.load.image(key, url);
    }
  }

  /** Единый путь реки для текущего режима. */
  private get riverPath(): RiverPath {
    return this.level ? this.level.path : this.endless!.path;
  }

  /** Активные препятствия текущего режима. */
  private get activeObstacles(): Obstacle[] {
    return this.level ? this.level.obstacles : this.endless!.obstacles;
  }

  private get startSample(): PathSample {
    return this.level ? this.level.start : this.endless!.start;
  }

  create(): void {
    createFallbackTextures(this); // то, что не загрузилось, рисуется программно

    if (this.mode === 'level') {
      this.biomeIndex = biomeIndexForLevel(this.levelIndex + 1);
      this.biome = GAME_CONFIG.biomes[this.biomeIndex];
      this.level = new Level(LEVELS[this.levelIndex]);
      this.level.load();

      this.add
        .tileSprite(
          0,
          -this.level.path.length / 2,
          1400,
          this.level.path.length + 500,
          `forest-ground-${this.biomeIndex}`,
        )
        .setDepth(-1);
      this.level.path.draw(this, this.biome);
      this.drawFinishLine();
      for (const obstacle of this.level.obstacles) obstacle.draw(this);
    } else {
      this.biomeIndex = 0;
      this.biome = GAME_CONFIG.biomes[this.biomeIndex];
      const seed = (Math.random() * 0xffffffff) >>> 0;
      this.endless = new EndlessLevel(seed, this, this.biomeIndex);
    }

    const start = this.startSample;
    this.boat = new Boat(this, start, start.angle);
    this.player = new Player(this, this.boat);
    if (this.level) {
      for (const obstacle of this.level.obstacles) obstacle.bindBoat(this.boat);
    } else {
      this.endless?.attachBoat(this.boat);
    }

    const cam = this.cameras.main;
    const { zoom, followLerp } = GAME_CONFIG.camera;
    cam.setBackgroundColor(this.biome.groundColor);
    cam.setZoom(zoom);
    cam.centerOn(start.x, start.y);
    cam.startFollow(this.boat.sprite, true, followLerp, followLerp);

    if (!this.input.keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }
    // Клавиши настраиваемые, поэтому держим собственный набор кодов.
    this.input.keyboard.on('keydown', (event: KeyboardEvent) => {
      this.held.add(event.code);
      if (event.repeat) return;
      if (event.code === 'Escape' && !this.ending && !this.gameOver) {
        event.preventDefault();
        this.setPaused(!this.paused);
      }
      if (event.code === 'Enter' && this.overPanel) {
        event.preventDefault();
        this.restartRun();
      }
    });
    this.input.keyboard.on('keyup', (event: KeyboardEvent) => this.held.delete(event.code));

    this.createHud();
    this.createTouchControls();
    if (this.mode === 'level') {
      trackGameStart('level');
      reachGoal('level_start', { level: this.levelIndex + 1 });
    } else {
      trackGameStart('endless');
      reachGoal('endless_start');
    }

    const hint = this.level?.hint;
    if (this.mode === 'level' && hint && (this.levelIndex === 0 || this.settings.hints)) {
      const ui = GAME_CONFIG.ui;
      const hintTitle = this.add
        .text(
          0,
          -70,
          hint,
          {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '48px',
            fontStyle: 'bold',
            color: '#8f263b',
            align: 'center',
            wordWrap: { width: this.scale.width - 48 },
          },
        )
        .setOrigin(0.5)
        .setScale(0.55)
        .setAlpha(0)
        .setDepth(ui.hudDepth + 1);
      const controlHint = this.add
        .text(0, this.scale.height / 2 - 140, controlsHint(this.settings), {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '16px',
          color: '#fff3d6',
          backgroundColor: '#263d32e8',
          padding: { x: 12, y: 8 },
          align: 'center',
          wordWrap: { width: this.scale.width - 60 },
        })
        .setOrigin(0.5)
        .setDepth(ui.hudDepth + 1);
      this.hintPanel = this.add
        .container(0, 0, [hintTitle, controlHint])
        .setDepth(ui.hudDepth + 1);
      this.pinToCamera(this.hintPanel);
      this.tweens.add({
        targets: hintTitle,
        scale: 1,
        alpha: 1,
        duration: 550,
        ease: 'Back.Out',
      });
      this.tweens.add({
        targets: this.hintPanel,
        alpha: 0,
        delay: 3100,
        duration: 900,
        onComplete: () => {
          this.hintPanel?.destroy();
          this.hintPanel = null;
        },
      });
    }

    // Музыка: чем дальше по игре, тем бодрее.
    if (this.mode === 'level') {
      this.musicIntensity = LEVELS.length > 1 ? this.levelIndex / (LEVELS.length - 1) : 0;
    } else {
      this.musicIntensity = 0.6;
    }
    audio.startMusic(this.musicIntensity);
    this.events.once('shutdown', () => {
      this.flushPlayTime();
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
    if (this.resultPanel) this.pinToCamera(this.resultPanel);
    if (this.hintPanel) this.pinToCamera(this.hintPanel);
    if (this.toast) this.pinToCamera(this.toast);
    if (this.touchControls) this.pinToCamera(this.touchControls);

    if (this.paused || this.ending || this.gameOver) return;

    this.elapsed += dt;
    this.unflushedTime += dt;
    if (this.unflushedTime >= PLAY_TIME_FLUSH_INTERVAL) {
      const gained = this.flushPlayTime();
      if (gained.length > 0) this.showAchievementToast(gained);
    }
    this.timeText.setText(formatTime(this.elapsed));
    this.refreshTouchButtons.get('kick')?.();

    const path = this.riverPath;
    const boat = this.boat;

    this.handleInput(dt);

    // Лёгкое течение вдоль русла + физика плота.
    const flow = path.getFlowAt(boat.position.x, boat.position.y);
    boat.applyImpulse({ x: flow.x * dt, y: flow.y * dt });
    boat.update(dt);
    this.collideWithBanks();

    const obstacles = this.activeObstacles;
    // Движущиеся препятствия (брёвна, шипы, рыба, крокодилы, водовороты).
    for (const obstacle of obstacles) obstacle.update(dt);

    let inCurrent = false;
    for (const obstacle of obstacles) {
      if (boat.dead) break;
      if (!obstacle.checkCollision(boat)) continue;

      const wasDead = boat.dead;
      obstacle.applyEffect(boat, dt);
      // Звук гибели сыграет handleDeath, чтобы не накладывать два звука.
      if (!wasDead && boat.dead) break;

      if (obstacle.sound === 'current') inCurrent = true;
      else this.playSound(obstacle.sound);
    }
    audio.setCurrent(inCurrent);

    this.player.constrainToRiver(path);
    boat.syncSprite();
    this.player.syncSprite();

    if (boat.dead) {
      this.handleDeath();
      return;
    }

    // Ближайшая точка русла: доля пройденного пути для полосы прогресса и финиша.
    const hit = path.nearest(boat.position.x, boat.position.y);

    if (this.mode === 'level') {
      this.drawProgressBar(hit.s / path.length);
      if (hit.s >= path.length - GAME_CONFIG.finishMargin) {
        this.finishLevel();
      }
    } else {
      // Бесконечный режим: обновляем дистанцию и достраиваем реку впереди.
      this.updateEndlessProgress(hit.s);
      this.endless?.update(hit.s);
    }
  }

  private handleInput(dt: number): void {
    const { held, settings } = this;
    const left = held.has(settings.keys.left) || this.touchActionIsPressed('left') ? 1 : 0;
    const right = held.has(settings.keys.right) || this.touchActionIsPressed('right') ? 1 : 0;

    // ← →: игрок бежит по краю плота.
    this.player.run(left - right, dt, this.riverPath);

    // Space (или настроенная клавиша) и сенсорная кнопка гребут без ограничения по времени.
    const kicking = held.has(settings.keys.kick) || this.touchActionIsPressed('kick');
    if (kicking) {
      const dir = this.player.kickDirection();
      const force = GAME_CONFIG.boat.thrust * dt;
      this.boat.applyImpulse({ x: dir.x * force, y: dir.y * force }, this.player.worldPosition());

      // Плеск — с троттлингом (не чаще раза в 180 мс).
      this.playSound('splash', 180);

      this.wakeSpawnElapsed += dt;
      if (this.wakeSpawnElapsed >= 0.12) {
        this.wakeSpawnElapsed %= 0.12;
        this.spawnWake();
      }

      this.player.updateKickAnimation(true, dt);
    } else {
      this.wakeSpawnElapsed = 0;
      this.player.updateKickAnimation(false, dt);
    }
    this.refreshTouchButtons.get('kick')?.();
  }

  /** След на воде: белые волнистые барашки за кормой плота. */
  private spawnWake(): void {
    const feet = this.player.feetPosition();
    const legAngle = this.boat.angle + this.player.angleOnBoat;
    const perpAngle = legAngle + Math.PI / 2;
    const trailOffsets = [0];

    for (const distance of trailOffsets) {
      for (const spread of [-8, 8]) {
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
    while (this.wakeParticles.length > 32) {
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
    const path = this.riverPath;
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
    if (!this.level) return;
    const f = this.level.finish;
    const path = this.level.path;
    this.add
      .rectangle(f.x, f.y, 18, path.halfWidth * 2, GAME_CONFIG.finish.darkColor, 0.94)
      .setRotation(f.angle)
      .setDepth(2);

    let tile = 0;
    for (let lateral = -path.halfWidth + 10; lateral < path.halfWidth; lateral += 20) {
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

  // ── Прогресс, достижения, время ────────────────────────────────────────

  /** Добавить ещё не сохранённое игровое время. Возвращает новые достижения. */
  private flushPlayTime(): AchievementId[] {
    if (this.unflushedTime <= 0) return [];
    const seconds = this.unflushedTime;
    this.unflushedTime = 0;
    return addPlayTime(loadProgress(), seconds);
  }

  /** Пройденное расстояние в px от старта (для бесконечного режима). */
  private currentDistance(): number {
    const path = this.riverPath;
    const hit = path.nearest(this.boat.position.x, this.boat.position.y);
    return Math.max(0, hit.s - GAME_CONFIG.startOffset);
  }

  private showToast(text: string): void {
    this.toast?.destroy();
    const ui = GAME_CONFIG.ui;
    const label = this.add
      .text(0, -this.scale.height / 2 + 112, text, {
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: '20px',
        color: '#354632',
        backgroundColor: '#f2e2b8ee',
        padding: { x: 16, y: 10 },
        align: 'center',
        wordWrap: { width: this.scale.width - 80 },
      })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [label]).setDepth(ui.panelDepth + 1);
    this.toast = container;
    this.pinToCamera(container);
    this.tweens.add({
      targets: container,
      alpha: 0,
      delay: TOAST_DURATION_MS,
      duration: 500,
      onComplete: () => {
        if (this.toast === container) this.toast = null;
        container.destroy();
      },
    });
  }

  private showAchievementToast(ids: AchievementId[]): void {
    if (ids.length === 0) return;
    this.showToast(ids.map((id) => `★ Достижение: «${achievementTitle(id)}»`).join('\n'));
  }

  private updateEndlessProgress(s: number): void {
    const distance = Math.max(0, s - GAME_CONFIG.startOffset);
    const meters = distanceInMeters(distance);
    if (meters !== this.lastMeters) {
      this.lastMeters = meters;
      this.levelText.setText(this.hudLabel());
    }

    // «Этапы» нужны только для достижения «Дальний рейс» (каждые 1500 px).
    const stage = Math.floor(s / GAME_CONFIG.endless.stageLength) + 1;
    if (stage > this.stage) {
      this.stage = stage;
      const gained = recordEndlessStage(loadProgress(), stage);
      if (gained.length > 0) this.showAchievementToast(gained);
    }
  }

  // ── Финиш и результаты ─────────────────────────────────────────────────

  private finishLevel(): void {
    if (this.ending || this.mode !== 'level' || !this.level) return;
    this.ending = true;
    this.touchControls.setVisible(false);
    this.clearTouchPointers();
    audio.setCurrent(false);
    this.held.clear();

    const level = this.levelIndex + 1;
    reachGoal('level_complete', {
      level,
      time_sec: Math.round(this.elapsed),
    });
    if (level === LEVELS.length) {
      reachGoal('game_complete', {
        level,
        time_sec: Math.round(this.elapsed),
      });
    }

    const timeAchievements = this.flushPlayTime();
    const result = recordLevelFinish(loadProgress(), this.levelIndex, this.elapsed);
    const achievements = [...timeAchievements, ...result.achievements];
    this.time.delayedCall(GAME_CONFIG.nextLevelDelayMs, () =>
      this.showLevelResult(result, achievements),
    );
  }

  private showLevelResult(result: LevelFinishResult, achievements: AchievementId[]): void {
    const lines = [
      `Время: ${formatTime(this.elapsed)}`,
      result.newRecord
        ? `★ Новый рекорд: ${formatTime(result.bestTime)} ★`
        : `Рекорд: ${formatTime(result.bestTime)}`,
    ];

    const isLast = this.levelIndex >= LEVELS.length - 1;
    const buttons: PanelButton[] = [];
    if (isLast) {
      // После последнего уровня вместо «Далее» — надпись «Сплав пройден!».
      buttons.push({ label: 'Сплав пройден!' });
    } else {
      buttons.push({
        label: 'Далее',
        onTap: () => this.scene.start('BoatScene', { mode: 'level', levelIndex: this.levelIndex + 1 }),
      });
    }
    buttons.push({
      label: 'Заново',
      onTap: () => this.scene.restart({ mode: 'level', levelIndex: this.levelIndex }),
    });
    buttons.push({ label: 'Меню', onTap: () => this.gotoMenu() });

    this.resultPanel = makePanel(
      this,
      'ФИНИШ',
      lines.join('\n'),
      buttons,
      undefined,
      result.newRecord ? GAME_CONFIG.ui.recordColor : undefined,
    );
    this.pinToCamera(this.resultPanel);
    this.showAchievementToast(achievements);
  }

  private showEndlessResult(
    reason: DeathReason | null,
    distance: number,
    result: EndlessResult,
    achievements: AchievementId[],
  ): void {
    reachGoal('endless_end', {
      distance_m: distanceInMeters(distance),
      time_sec: Math.round(this.elapsed),
      reason: reason ?? 'finished',
      new_best: result.newBest,
    });

    const lines: string[] = [];
    if (reason) lines.push(GAME_CONFIG.messages[reason]);
    lines.push(`Дистанция: ${distanceInMeters(distance)} м`);
    lines.push(
      result.newBest
        ? `★ Новый рекорд: ${distanceInMeters(result.best)} м ★`
        : `Рекорд: ${distanceInMeters(result.best)} м`,
    );
    lines.push(`Время: ${formatTime(this.elapsed)} · Enter — заново`);

    const panel = makePanel(
      this,
      reason ? 'GAME OVER' : 'ФИНИШ',
      lines.join('\n'),
      [
        { label: 'Ещё раз', onTap: () => this.restartRun() },
        { label: 'Меню', onTap: () => this.gotoMenu() },
      ],
      undefined,
      result.newBest ? GAME_CONFIG.ui.recordColor : undefined,
    );
    if (reason) this.overPanel = panel;
    else this.resultPanel = panel;
    this.pinToCamera(panel);
    this.showAchievementToast(achievements);
  }

  private restartRun(): void {
    this.overPanel = null;
    if (this.mode === 'level') {
      this.scene.restart({ mode: 'level', levelIndex: this.levelIndex });
    } else {
      this.scene.restart({ mode: 'endless' });
    }
  }

  // ── Интерфейс: HUD, полоса прогресса, пауза, Game Over ─────────────────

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
    const top = -height / 2 + ui.hudTop;
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'system-ui, sans-serif',
      fontSize: `${ui.hudFontSize}px`,
      color: ui.hudColor,
      backgroundColor: ui.hudBackground,
      padding: { x: 10, y: 6 },
    };

    this.levelText = this.add
      .text(-width / 2 + ui.hudMargin, top, this.hudLabel(), style)
      .setOrigin(0, 0);

    const pauseButton = this.add
      .text(width / 2 - ui.hudMargin, top, ui.pauseLabel, style)
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    pauseButton.on('pointerover', () => pauseButton.setColor(ui.buttonHoverColor));
    pauseButton.on('pointerout', () => pauseButton.setColor(ui.hudColor));
    pauseButton.on('pointerdown', () => this.setPaused(true));

    // Таймер — слева от кнопки паузы.
    this.timeText = this.add
      .text(
        pauseButton.x - pauseButton.displayWidth - ui.hudGap,
        top,
        formatTime(0),
        style,
      )
      .setOrigin(1, 0);

    this.progressGraphics = this.add.graphics();

    this.hud = this.add
      .container(0, 0, [this.progressGraphics, this.levelText, this.timeText, pauseButton])
      .setDepth(ui.hudDepth);
    if (this.mode === 'level' && this.level) {
      this.drawProgressBar(GAME_CONFIG.startOffset / this.level.path.length);
    } else {
      // В бесконечном режиме конца реки нет — полоса прогресса не нужна.
      this.progressGraphics.setVisible(false);
    }
  }

  /** Тонкая полоса прогресса сверху экрана: заполнение = доля пройденного пути, справа флажок. */
  private drawProgressBar(fraction: number): void {
    const bar = GAME_CONFIG.ui.progressBar;
    const ui = GAME_CONFIG.ui;
    const { width, height } = this.scale;
    const left = -width / 2 + ui.hudMargin;
    const right = width / 2 - ui.hudMargin - bar.flagWidth;
    const fullWidth = right - left;
    const y = -height / 2 + bar.top;
    const f = Phaser.Math.Clamp(fraction, 0, 1);
    const g = this.progressGraphics;

    g.clear();
    g.fillStyle(bar.trackColor, bar.trackAlpha);
    g.fillRoundedRect(left, y, fullWidth, bar.height, bar.height / 2);
    if (f > 0) {
      const fillWidth = Math.min(fullWidth, Math.max(bar.height, fullWidth * f));
      g.fillStyle(bar.fillColor, 1);
      g.fillRoundedRect(left, y, fillWidth, bar.height, bar.height / 2);
    }

    // Флажок на правом конце полосы.
    const flagX = right + 6;
    g.lineStyle(2, bar.flagPoleColor, 1);
    g.lineBetween(flagX, y - 4, flagX, y + bar.height + 8);
    g.fillStyle(bar.flagColor, 1);
    g.fillTriangle(flagX, y - 4, flagX + 14, y + 1, flagX, y + 6);
  }

  /** Кнопки касания для управления на телефоне и планшете. */
  private createTouchControls(): void {
    const { width, height } = this.scale;
    const ui = GAME_CONFIG.ui;
    const arrowButtonWidth = 104;
    const arrowButtonHeight = 88;
    const gasButtonWidth = 164;
    const gasButtonHeight = 88;
    const y = height / 2 - 78;
    const controls = this.add.container(0, 0).setDepth(ui.hudDepth);
    this.touchControls = controls;

    const addButton = (
      x: number,
      label: string,
      action: TouchAction,
      width: number,
      height: number,
      fontSize: string,
    ): void => {
      const background = this.add.graphics();
      const text = this.add
        .text(x, y, label, {
          fontFamily: 'system-ui, sans-serif',
          fontSize,
          fontStyle: 'bold',
          color: '#fff3d6',
          align: 'center',
          lineSpacing: 3,
          shadow: { offsetX: 0, offsetY: 2, color: '#172b22', blur: 3, fill: true },
        })
        .setOrigin(0.5);

      const drawButton = (pressed: boolean): void => {
        background.clear();
        background.fillStyle(0x172b22, 0.38);
        background.fillRoundedRect(x - width / 2, y - height / 2 + 4, width, height, 14);
        background.fillStyle(pressed ? 0x8f263b : 0x344a39, 0.96);
        background.fillRoundedRect(x - width / 2, y - height / 2, width, height, 14);
        background.lineStyle(3, 0xe7ca91, 0.96);
        background.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 14);
      };

      const zone = this.add
        .zone(x, y, width, height)
        .setInteractive({ useHandCursor: true });

      const refresh = (): void => {
        const pressed = this.touchActionIsPressed(action);
        drawButton(pressed);
        text.setAlpha(pressed ? 0.8 : 1);
      };

      zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        this.touchPointers.set(pointer.id, action);
        refresh();
      });

      this.refreshTouchButtons.set(action, refresh);
      drawButton(false);
      controls.add([background, zone, text]);
    };

    addButton(
      -width / 2 + 68,
      '←',
      'left',
      arrowButtonWidth,
      arrowButtonHeight,
      '44px',
    );
    addButton(
      -width / 2 + 190,
      '→',
      'right',
      arrowButtonWidth,
      arrowButtonHeight,
      '44px',
    );
    addButton(
      width / 2 - 100,
      'Газ',
      'kick',
      gasButtonWidth,
      gasButtonHeight,
      '30px',
    );

    this.input.on('pointerup', this.releaseTouchPointer, this);
    this.events.once('shutdown', () => {
      this.input.off('pointerup', this.releaseTouchPointer, this);
    });
  }

  private releaseTouchPointer(pointer: Phaser.Input.Pointer): void {
    const action = this.touchPointers.get(pointer.id);
    if (!action) return;
    this.touchPointers.delete(pointer.id);
    this.refreshTouchButtons.get(action)?.();
  }

  private touchActionIsPressed(action: TouchAction): boolean {
    for (const pressedAction of this.touchPointers.values()) {
      if (pressedAction === action) return true;
    }
    return false;
  }

  private clearTouchPointers(): void {
    this.touchPointers.clear();
    this.refreshTouchButtons.forEach((refresh) => refresh());
  }

  /** Короткая подпись для HUD: номер уровня или дистанция в бесконечном режиме. */
  private hudLabel(): string {
    if (this.mode === 'level') return `Уровень ${this.levelIndex + 1}`;
    return `Бесконечный · ${this.lastMeters} м`;
  }

  /** Подпись для панели паузы. */
  private levelLabel(): string {
    if (this.mode === 'level') return `Уровень ${this.levelIndex + 1}`;
    return `Бесконечный режим · ${this.lastMeters} м`;
  }

  private setPaused(value: boolean): void {
    this.paused = value;
    this.hud.setVisible(!value);
    this.touchControls.setVisible(!value);

    if (!value) {
      this.pausePanel?.setVisible(false);
      audio.startMusic(this.musicIntensity);
      return;
    }

    audio.stopMusic();
    audio.setCurrent(false);
    this.held.clear(); // иначе после паузы плот продолжит «грести»
    this.clearTouchPointers();

    if (!this.pausePanel) {
      this.pausePanel = makePanel(
        this,
        'ПАУЗА',
        `${this.levelLabel()} · время ${formatTime(this.elapsed)}`,
        [
          { label: 'Продолжить', onTap: () => this.setPaused(false) },
          { label: 'Заново', onTap: () => this.restartRun() },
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
    this.touchControls.setVisible(false);
    this.clearTouchPointers();
    audio.setCurrent(false);
    const reason = this.boat.deadReason ?? 'spike';

    const timeAchievements = this.flushPlayTime();
    const progress = loadProgress();
    const deathAchievements = recordDeath(
      progress,
      reason,
      this.mode === 'level' ? this.levelIndex : null,
    );
    const achievements = [...timeAchievements, ...deathAchievements];
    reachGoal('player_death', {
      mode: this.mode,
      reason,
      time_sec: Math.round(this.elapsed),
      ...(this.mode === 'level'
        ? { level: this.levelIndex + 1 }
        : { distance_m: distanceInMeters(this.currentDistance()) }),
    });

    if (reason === 'gap') {
      audio.play('gap');
      this.playDrown(this.boat.deathPosition ?? this.boat.position);
    } else {
      audio.play('spike');
      this.boat.sprite.setVisible(false);
      this.player.sprite.setVisible(false);
      this.playExplosion({ x: this.boat.position.x, y: this.boat.position.y });
    }

    audio.stopMusic();
    this.time.delayedCall(GAME_CONFIG.deathDelayMs, () => this.showGameOver(reason, achievements));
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
  private playDrown(center: Vec2): void {
    for (const sprite of [this.boat.sprite, this.player.sprite]) {
      this.tweens.add({
        targets: sprite,
        x: center.x,
        y: center.y,
        scaleX: sprite.scaleX * 0.12,
        scaleY: sprite.scaleY * 0.12,
        alpha: 0,
        duration: GAME_CONFIG.deathDelayMs,
        ease: 'Cubic.easeIn',
      });
    }
  }

  private showGameOver(reason: DeathReason, achievements: AchievementId[]): void {
    if (this.mode !== 'level') {
      const distance = this.currentDistance();
      const result = recordEndlessFinish(loadProgress(), distance, this.stage);
      const all = [...achievements, ...result.achievements];
      this.showEndlessResult(reason, distance, result, all);
      return;
    }

    this.overPanel = makePanel(this, 'GAME OVER', [
      GAME_CONFIG.messages[reason],
      `Время попытки: ${formatTime(this.elapsed)}`,
      'Enter — заново',
    ].join('\n'), [
      { label: 'Заново', onTap: () => this.restartRun() },
      { label: 'Меню', onTap: () => this.gotoMenu() },
    ]);
    this.pinToCamera(this.overPanel);
    this.showAchievementToast(achievements);
  }

  private gotoMenu(): void {
    if (this.mode === 'endless' && !this.gameOver && !this.ending) {
      reachGoal('endless_end', {
        distance_m: distanceInMeters(this.currentDistance()),
        time_sec: Math.round(this.elapsed),
        reason: 'quit',
        new_best: false,
      });
    }
    this.flushPlayTime();
    this.scene.start('MenuScene');
  }
}
