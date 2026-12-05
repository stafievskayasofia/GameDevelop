/**
 * Звук игры. Файлов с аудио в проекте нет, поэтому все звуки и музыка
 * синтезируются процедурно через Web Audio API: шум + осцилляторы с огибающими.
 *
 * Два независимых канала громкости: music (фоновая музыка) и sfx (эффекты).
 */

export type SfxName = 'splash' | 'spike' | 'spring' | 'rock' | 'bank' | 'gap';
/** Звук, который может издавать объект. 'current' — непрерывный шум течения. */
export type SoundName = SfxName | 'current';

/** Ноты для генеративной музыки (ля-минорная пентатоника). */
const MELODY = [220, 261.63, 293.66, 329.63, 392, 329.63, 293.66, 261.63];
const BASS = 110;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private sfxGain!: GainNode;
  private noiseBuffer!: AudioBuffer;

  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private intensity = 0;
  private musicVolume = 0.6;
  private sfxVolume = 0.8;

  private currentSound: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  /** Контекст создаётся лениво: браузеры разрешают звук только после действия пользователя. */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined' || !window.AudioContext) return null;

    const ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.master);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.master);

    // Буфер белого шума на 2 секунды — основа всех «водных» звуков.
    const length = ctx.sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    this.ctx = ctx;
    return ctx;
  }

  /** Вызывать на первом действии пользователя (клик/клавиша), иначе браузер блокирует звук. */
  resume(): void {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  setMusicVolume(value: number): void {
    this.musicVolume = Math.max(0, Math.min(1, value));
    if (this.ctx) this.musicGain.gain.value = this.musicVolume;
  }

  setSfxVolume(value: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, value));
    if (this.ctx) this.sfxGain.gain.value = this.sfxVolume;
  }

  // ── Одноразовые эффекты ────────────────────────────────────────────────

  play(name: SfxName): void {
    const ctx = this.ensure();
    if (!ctx || this.sfxVolume === 0) return;

    switch (name) {
      case 'splash':
        this.splash(ctx);
        break;
      case 'spike':
        this.spike(ctx);
        break;
      case 'spring':
        this.spring(ctx);
        break;
      case 'rock':
        this.rock(ctx);
        break;
      case 'bank':
        this.bank(ctx);
        break;
      case 'gap':
        this.gap(ctx);
        break;
    }
  }
  /** Гребок: журчание воды с пузырьками. */
/** Гребок: мягкий плеск из нескольких перекрывающихся всплесков шума. */
private splash(ctx: AudioContext): void {
  const t = ctx.currentTime;
  const swells = 5;

  for (let i = 0; i < swells; i++) {
    const start = t + i * 0.07 + Math.random() * 0.04;
    const dur = 0.28 + Math.random() * 0.12;
    const center = 500 + Math.random() * 500; // у каждого всплеска своя высота

    const noise = this.noise(ctx);

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(center, start);
    band.frequency.exponentialRampToValueAtTime(center * 0.7, start + dur);
    band.Q.value = 0.6;

    const soften = ctx.createBiquadFilter(); // срезает резкий верх
    soften.type = 'lowpass';
    soften.frequency.value = 1300;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.07, start + dur * 0.4); // плавный вход
    gain.gain.linearRampToValueAtTime(0.0001, start + dur);     // плавный выход

    noise.connect(band).connect(soften).connect(gain).connect(this.sfxGain);
    noise.start(start);
    noise.stop(start + dur + 0.02);
  }
}
  /** Гребок: короткое журчание и несколько пузырьков воды. */
  

  /** Шипы: резкий хлопок + шипение воздуха. */
  private spike(ctx: AudioContext): void {
    const t = ctx.currentTime;

    const hit = this.noise(ctx);
    const hitFilter = ctx.createBiquadFilter();
    hitFilter.type = 'lowpass';
    hitFilter.frequency.value = 1200;
    const hitGain = ctx.createGain();
    hitGain.gain.setValueAtTime(0.9, t);
    hitGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    hit.connect(hitFilter).connect(hitGain).connect(this.sfxGain);
    hit.start(t);
    hit.stop(t + 0.15);

    const hiss = this.noise(ctx);
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'highpass';
    hissFilter.frequency.value = 3500;
    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.0001, t);
    hissGain.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
    hissGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    hiss.connect(hissFilter).connect(hissGain).connect(this.sfxGain);
    hiss.start(t);
    hiss.stop(t + 0.75);
  }

  /** Пружина: «бдынь» — затухающий тон с лёгким подъёмом частоты. */
  private spring(ctx: AudioContext): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.08);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.45, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

    osc.connect(gain).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.6);
  }

  /** Камень: глухой стук — низкий короткий тон + приглушённый шум. */
  private rock(ctx: AudioContext): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.1);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.6, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);

    const thud = this.noise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.35, t);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    thud.connect(filter).connect(thudGain).connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.12);
  }

  /** Берег: мягкий шлёпок. */
  private bank(ctx: AudioContext): void {
    const t = ctx.currentTime;
    const src = this.noise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.exponentialRampToValueAtTime(250, t + 0.12);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    src.connect(filter).connect(gain).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.18);
  }

  /** Дыра: всплеск и бульканье (несколько нисходящих тонов). */
  private gap(ctx: AudioContext): void {
    const t = ctx.currentTime;

    const src = this.noise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, t);
    filter.frequency.exponentialRampToValueAtTime(300, t + 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.55, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(filter).connect(gain).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.45);

    // Бульканье
    for (let i = 0; i < 4; i++) {
      const start = t + 0.1 + i * 0.12;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400 - i * 40, start);
      osc.frequency.exponentialRampToValueAtTime(120, start + 0.1);

      const bubble = ctx.createGain();
      bubble.gain.setValueAtTime(0.0001, start);
      bubble.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      bubble.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);

      osc.connect(bubble).connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.14);
    }
  }

  // ── Непрерывное течение ────────────────────────────────────────────────

  /** Включает/выключает шум быстрой воды, пока плот в зоне течения. */
  setCurrent(on: boolean): void {
    if (on) {
      const ctx = this.ensure();
      if (!ctx || this.currentSound || this.sfxVolume === 0) return;

      const source = this.noise(ctx, true);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 600;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.25);

      source.connect(filter).connect(gain).connect(this.sfxGain);
      source.start();
      this.currentSound = { source, gain };
      return;
    }

    if (!this.currentSound || !this.ctx) return;
    const { source, gain } = this.currentSound;
    const t = this.ctx.currentTime;
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    source.stop(t + 0.25);
    this.currentSound = null;
  }

  // ── Музыка ─────────────────────────────────────────────────────────────

  /**
   * Запускает генеративную фоновую музыку.
   * intensity 0..1 — чем выше, тем бодрее (быстрее темп, плотнее арпеджио).
   * Громкость регулируется musicGain, поэтому ползунок работает без перезапуска.
   */
  startMusic(intensity = 0): void {
    this.stopMusic();
    const ctx = this.ensure();
    if (!ctx) return;

    this.intensity = Math.max(0, Math.min(1, intensity));
    this.stepIndex = 0;
    this.nextNoteTime = ctx.currentTime + 0.1;

    // Планировщик с упреждением: планируем ноты чуть вперёд, а не в момент звучания.
    this.musicTimer = setInterval(() => this.scheduleMusic(), 50);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const stepDuration = 0.42 - this.intensity * 0.14; // 0.42с (спокойно) .. 0.28с (бодрее)
    const lookahead = 0.2;

    // Если контекст был приостановлен, планировщик мог отстать — догоняем без «пачки» нот.
    if (this.nextNoteTime < ctx.currentTime) this.nextNoteTime = ctx.currentTime + 0.05;

    while (this.nextNoteTime < ctx.currentTime + lookahead) {
      const t = this.nextNoteTime;
      const note = MELODY[this.stepIndex % MELODY.length];

      // Арпеджио
      this.note(ctx, note, t, 0.5, 'sine', 0.12);
      // Тихий обертон для «воздуха»
      this.note(ctx, note * 2, t, 0.25, 'sine', 0.04);

      // Бас в начале каждой фразы
      if (this.stepIndex % MELODY.length === 0) {
        this.note(ctx, BASS, t, 1.6, 'triangle', 0.16);
      }

      // На высокой сложности добавляем редкий «капель»
      if (this.intensity > 0.5 && this.stepIndex % 4 === 2) {
        this.note(ctx, note * 3, t + 0.02, 0.12, 'sine', 0.05);
      }

      this.nextNoteTime += stepDuration;
      this.stepIndex++;
    }
  }

  private note(
    ctx: AudioContext,
    frequency: number,
    start: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain).connect(this.musicGain);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  private noise(ctx: AudioContext, loop = false): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = loop;
    return src;
  }
}

export const audio = new AudioEngine();
