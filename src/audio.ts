import { Howl, Howler } from 'howler';
import type { GravityWellMode } from './types';

export type SfxName =
  | 'squish'
  | 'merge'
  | 'shatter'
  | 'sticky'
  | 'pass'
  | 'crystal'
  | 'gravity_pull'
  | 'gravity_push'
  | 'levelup'
  | 'gameover'
  | 'ui_click';

export type AnnouncerClipKey =
  | 'announcer_merge_1'
  | 'announcer_merge_2'
  | 'announcer_super'
  | 'announcer_boss_1'
  | 'announcer_boss_2'
  | 'announcer_victory'
  | 'announcer_twin_boss'
  | 'announcer_core_break';

interface ContinuousGravitySynth {
  oscMain: OscillatorNode;
  oscSub: OscillatorNode;
  noiseSrc: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  noiseFilter: BiquadFilterNode;
  masterGain: GainNode;
  noiseGain: GainNode;
}

export class AudioManager {
  private bgm: Howl | null = null;
  private sfx: Partial<Record<SfxName, Howl>> = {};
  private announcerClips: Partial<Record<AnnouncerClipKey, Howl>> = {};
  private announcerFailed = new Set<AnnouncerClipKey>();
  private activeAnnouncerClip: Howl | null = null;
  private bgmDuckTimeout: number | null = null;
  private readonly bgmBaseVolume = 0.34;
  private unlocked = false;
  private muted = false;
  private userMuted = false;
  private systemAudioEnabled = true;
  private pausedBySystem = false;
  public lastAnnouncerClip: AnnouncerClipKey | null = null;
  public announcerPlayCount = 0;
  public crowdCheerCount = 0;

  // Dynamic Web Audio synthesizer for pitch-bending gravity well whoosh & warp
  private noiseBuffer: AudioBuffer | null = null;
  private gravSynth: ContinuousGravitySynth | null = null;
  private activeGravMode: 'none' | GravityWellMode = 'none';

  constructor(initialMuted = false, systemAudioEnabled = true) {
    this.userMuted = initialMuted;
    this.systemAudioEnabled = systemAudioEnabled;
    this.applyEffectiveMute();
  }

  private getAudioContext(): AudioContext | null {
    const ctx = Howler.ctx as AudioContext | null | undefined;
    if (!ctx) return null;
    if (ctx.state === 'suspended' && !this.pausedBySystem && this.systemAudioEnabled && !this.muted) {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private ensureGravitySynth(ctx: AudioContext): ContinuousGravitySynth {
    if (this.gravSynth) return this.gravSynth;

    const now = ctx.currentTime;
    const oscMain = ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(220, now);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(110, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.Q.setValueAtTime(4.2, now);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.35, now);

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensureNoiseBuffer(ctx);
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(700, now);
    noiseFilter.Q.setValueAtTime(3.0, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.28, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);

    oscMain.connect(filter);
    oscSub.connect(filter);
    filter.connect(oscGain);
    oscGain.connect(masterGain);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);

    masterGain.connect(ctx.destination);

    oscMain.start(now);
    oscSub.start(now);
    noiseSrc.start(now);

    this.gravSynth = {
      oscMain,
      oscSub,
      noiseSrc,
      filter,
      noiseFilter,
      masterGain,
      noiseGain,
    };
    return this.gravSynth;
  }

  public unlockAndStartBgm(): void {
    if (this.unlocked) {
      if (this.bgm && !this.bgm.playing() && !this.muted) {
        this.bgm.play();
      }
      this.getAudioContext();
      return;
    }
    this.unlocked = true;

    this.bgm = new Howl({
      src: ['assets/audio/bgm.mp3'],
      loop: true,
      volume: 0.34,
      html5: false,
    });

    const defs: Array<[SfxName, string, number]> = [
      ['squish', 'assets/audio/squish.wav', 0.65],
      ['merge', 'assets/audio/merge.wav', 0.78],
      ['shatter', 'assets/audio/shatter.wav', 0.72],
      ['sticky', 'assets/audio/sticky.wav', 0.75],
      ['pass', 'assets/audio/pass.wav', 0.65],
      ['crystal', 'assets/audio/crystal.wav', 0.7],
      ['gravity_pull', 'assets/audio/gravity_pull.wav', 0.56],
      ['gravity_push', 'assets/audio/gravity_push.wav', 0.56],
      ['levelup', 'assets/audio/levelup.wav', 0.82],
      ['gameover', 'assets/audio/gameover.wav', 0.8],
      ['ui_click', 'assets/audio/ui_click.wav', 0.55],
    ];

    for (const [key, src, volume] of defs) {
      this.sfx[key] = new Howl({ src: [src], volume });
    }

    const announcerDefs: Array<[AnnouncerClipKey, string]> = [
      ['announcer_merge_1', 'assets/audio/announcer_merge_1.mp3'],
      ['announcer_merge_2', 'assets/audio/announcer_merge_2.mp3'],
      ['announcer_super', 'assets/audio/announcer_super.mp3'],
      ['announcer_boss_1', 'assets/audio/announcer_boss_1.mp3'],
      ['announcer_boss_2', 'assets/audio/announcer_boss_2.mp3'],
      ['announcer_victory', 'assets/audio/announcer_victory.mp3'],
      ['announcer_twin_boss', 'assets/audio/announcer_twin_boss.mp3'],
      ['announcer_core_break', 'assets/audio/announcer_core_break.mp3'],
    ];
    for (const [key, src] of announcerDefs) {
      this.announcerClips[key] = new Howl({
        src: [src],
        volume: 1.0,
        html5: false,
        preload: true,
        onloaderror: () => {
          this.announcerFailed.add(key);
        },
      });
    }

    if (!this.muted) {
      this.bgm.play();
      this.getAudioContext();
    }
  }

  public play(name: SfxName, rate = 1.0): void {
    if (!this.unlocked || this.muted) return;
    const h = this.sfx[name];
    if (!h) return;
    const id = h.play();
    if (rate !== 1.0) {
      h.rate(rate, id);
    }
  }

  /**
   * Dynamically bends pitch and filter resonance in real time as slimes
   * pass through violet (pull -> downward/inward) or cyan (push -> upward/outward) gravity wells.
   * @param mode Active nearest gravity well mode or 'none'
   * @param proximity 0 (edge of field) to 1 (dead center of well)
   * @param signedProgress -1 (approaching) through 0 (center) to +1 (exiting)
   */
  public updateGravityWellPitch(
    mode: 'none' | GravityWellMode,
    proximity: number,
    signedProgress = 0
  ): void {
    if (!this.unlocked || this.muted || mode === 'none' || proximity <= 0.01) {
      this.stopGravityWellPitch();
      return;
    }

    const ctx = this.getAudioContext();
    if (!ctx) return;

    const synth = this.ensureGravitySynth(ctx);
    const now = ctx.currentTime;
    const p = Math.max(0, Math.min(1, proximity));
    // Smooth passage parameter 0..1 across the well from entry (-1) to exit (+1)
    const sweep = Math.max(0, Math.min(1, (signedProgress + 1) * 0.5));

    if (mode === 'pull') {
      // Violet pull well: pitch bends downward & inward as slimes are sucked toward center
      const mainFreq = 460 * Math.pow(0.26, sweep * 0.72 + p * 0.28);
      const subFreq = mainFreq * 0.5;
      const filterFreq = 1350 * Math.pow(0.22, sweep * 0.65 + p * 0.35);
      const noiseFreq = 1800 * Math.pow(0.25, sweep);
      if (this.activeGravMode !== 'pull') {
        synth.oscMain.type = 'sawtooth';
      }
      synth.oscMain.frequency.setTargetAtTime(mainFreq, now, 0.03);
      synth.oscSub.frequency.setTargetAtTime(subFreq, now, 0.03);
      synth.filter.frequency.setTargetAtTime(filterFreq, now, 0.035);
      synth.filter.Q.setTargetAtTime(3.2 + p * 5.0, now, 0.04);
      synth.noiseFilter.frequency.setTargetAtTime(noiseFreq, now, 0.035);
    } else {
      // Cyan push well: pitch bends upward & outward as slimes are repulsed apart
      const mainFreq = 155 * Math.pow(4.6, sweep * 0.7 + p * 0.3);
      const subFreq = mainFreq * 0.5;
      const filterFreq = 320 * Math.pow(6.2, sweep * 0.68 + p * 0.32);
      const noiseFreq = 480 * Math.pow(5.0, sweep);
      if (this.activeGravMode !== 'push') {
        synth.oscMain.type = 'triangle';
      }
      synth.oscMain.frequency.setTargetAtTime(mainFreq, now, 0.03);
      synth.oscSub.frequency.setTargetAtTime(subFreq, now, 0.03);
      synth.filter.frequency.setTargetAtTime(filterFreq, now, 0.035);
      synth.filter.Q.setTargetAtTime(2.6 + p * 4.5, now, 0.04);
      synth.noiseFilter.frequency.setTargetAtTime(noiseFreq, now, 0.035);
    }

    this.activeGravMode = mode;
    const targetGain = 0.02 + p * 0.22;
    synth.masterGain.gain.setTargetAtTime(targetGain, now, 0.04);
  }

  public stopGravityWellPitch(): void {
    if (!this.gravSynth || this.activeGravMode === 'none') return;
    const ctx = Howler.ctx as AudioContext | null | undefined;
    if (ctx) {
      this.gravSynth.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    }
    this.activeGravMode = 'none';
  }

  /**
   * Plays a punchy, one-shot Web Audio pitch-bending warp whoosh when crossing
   * a gravity well's core, layered on top of the .wav sample.
   */
  public playGravityWarpBurst(mode: GravityWellMode): void {
    if (!this.unlocked || this.muted) return;
    this.play(mode === 'pull' ? 'gravity_pull' : 'gravity_push', mode === 'pull' ? 0.96 : 1.06);

    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.42;

    const osc = ctx.createOscillator();
    const oscHarmonic = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    filter.type = 'bandpass';
    filter.Q.setValueAtTime(5.5, now);

    if (mode === 'pull') {
      // Dramatic inward/downward gravity suction bend
      osc.type = 'sawtooth';
      oscHarmonic.type = 'sine';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + duration);
      oscHarmonic.frequency.setValueAtTime(280, now);
      oscHarmonic.frequency.exponentialRampToValueAtTime(48, now + duration);
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    } else {
      // Crisp outward/upward cyan repulsor warp bend
      osc.type = 'triangle';
      oscHarmonic.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + duration);
      oscHarmonic.frequency.setValueAtTime(290, now);
      oscHarmonic.frequency.exponentialRampToValueAtTime(1280, now + duration);
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(2800, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(filter);
    oscHarmonic.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    oscHarmonic.start(now);
    osc.stop(now + duration + 0.03);
    oscHarmonic.stop(now + duration + 0.03);
  }

  private createSaturationCurve(drive = 3.2): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive);
    }
    return curve;
  }

  /**
   * Punchy sub-bass drop + crystalline shimmer riser when the dual slimes merge
   * into their giant Prism Rampage form.
   */
  public playMergeBassDrop(): void {
    if (!this.unlocked || this.muted) return;
    this.play('merge', 0.98);

    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Crystalline shimmer riser (quick 0.14s upward sweep into the drop)
    const riserNoise = ctx.createBufferSource();
    riserNoise.buffer = this.ensureNoiseBuffer(ctx);
    const riserFilter = ctx.createBiquadFilter();
    riserFilter.type = 'bandpass';
    riserFilter.Q.setValueAtTime(4.5, now);
    riserFilter.frequency.setValueAtTime(520, now);
    riserFilter.frequency.exponentialRampToValueAtTime(5200, now + 0.14);
    const riserGain = ctx.createGain();
    riserGain.gain.setValueAtTime(0.001, now);
    riserGain.gain.linearRampToValueAtTime(0.22, now + 0.11);
    riserGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    riserNoise.connect(riserFilter);
    riserFilter.connect(riserGain);
    riserGain.connect(ctx.destination);
    riserNoise.start(now);
    riserNoise.stop(now + 0.26);

    // 2. Massive sub-bass drop (pitch envelope 150 Hz -> 52 Hz -> 29 Hz with soft saturation)
    const dropStart = now + 0.06;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(150, dropStart);
    subOsc.frequency.exponentialRampToValueAtTime(54, dropStart + 0.09);
    subOsc.frequency.exponentialRampToValueAtTime(29, dropStart + 0.72);

    const subHarm = ctx.createOscillator();
    subHarm.type = 'triangle';
    subHarm.frequency.setValueAtTime(220, dropStart);
    subHarm.frequency.exponentialRampToValueAtTime(58, dropStart + 0.45);

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.createSaturationCurve(2.4);

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(360, dropStart);
    subLp.frequency.exponentialRampToValueAtTime(115, dropStart + 0.65);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, dropStart);
    subGain.gain.linearRampToValueAtTime(0.54, dropStart + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.28, dropStart + 0.28);
    subGain.gain.exponentialRampToValueAtTime(0.0008, dropStart + 0.82);

    subOsc.connect(shaper);
    subHarm.connect(shaper);
    shaper.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(ctx.destination);

    subOsc.start(dropStart);
    subHarm.start(dropStart);
    subOsc.stop(dropStart + 0.86);
    subHarm.stop(dropStart + 0.86);

    // 3. Crystalline shimmer chord cascade (iridescent high chimes)
    const shimmerNotes = [587.33, 880, 1174.66, 1760, 2349.32];
    shimmerNotes.forEach((freq, idx) => {
      const t = dropStart + idx * 0.032;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, t + 0.34);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /**
   * Heavy, crunchy, resonant impact + glass/jelly shatter sound effect when
   * smashing through crystal walls or sliding/rotating barriers.
   */
  public playSmashImpact(heavy = false): void {
    if (!this.unlocked || this.muted) return;
    this.play('shatter', heavy ? 0.78 + Math.random() * 0.1 : 0.92 + Math.random() * 0.16);

    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const scale = heavy ? 1.25 : 1.0;

    // 1. Resonant low-end thump / sub punch
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(heavy ? 128 : 112, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(heavy ? 30 : 38, now + (heavy ? 0.34 : 0.24));

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(Math.min(0.52, 0.38 * scale), now + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.38 : 0.27));

    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.4);

    // 2. Crunchy mid-low distorted impact burst
    const crunchSrc = ctx.createBufferSource();
    crunchSrc.buffer = this.ensureNoiseBuffer(ctx);
    const crunchFilter = ctx.createBiquadFilter();
    crunchFilter.type = 'bandpass';
    crunchFilter.frequency.setValueAtTime(heavy ? 680 : 880, now);
    crunchFilter.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    crunchFilter.Q.setValueAtTime(2.0, now);

    const crunchShaper = ctx.createWaveShaper();
    crunchShaper.curve = this.createSaturationCurve(4.2);

    const crunchGain = ctx.createGain();
    crunchGain.gain.setValueAtTime(0.001, now);
    crunchGain.gain.linearRampToValueAtTime(heavy ? 0.32 : 0.24, now + 0.008);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    crunchSrc.connect(crunchFilter);
    crunchFilter.connect(crunchShaper);
    crunchShaper.connect(crunchGain);
    crunchGain.connect(ctx.destination);
    crunchSrc.start(now);
    crunchSrc.stop(now + 0.22);

    // 3. Glass / crystal shatter pings + subtle jelly wobble
    const pingCount = heavy ? 5 : 3;
    for (let i = 0; i < pingCount; i++) {
      const t = now + i * 0.022;
      const pingOsc = ctx.createOscillator();
      pingOsc.type = 'triangle';
      const baseF = 1850 + Math.random() * 2400;
      pingOsc.frequency.setValueAtTime(baseF, t);
      pingOsc.frequency.exponentialRampToValueAtTime(baseF * 0.72, t + 0.14);

      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.001, t);
      pGain.gain.linearRampToValueAtTime(0.09, t + 0.006);
      pGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);

      pingOsc.connect(pGain);
      pGain.connect(ctx.destination);
      pingOsc.start(t);
      pingOsc.stop(t + 0.18);
    }

    // Wet jelly bounce overtone
    const jellyOsc = ctx.createOscillator();
    jellyOsc.type = 'sine';
    jellyOsc.frequency.setValueAtTime(310, now + 0.02);
    jellyOsc.frequency.exponentialRampToValueAtTime(165, now + 0.15);
    const jGain = ctx.createGain();
    jGain.gain.setValueAtTime(0.001, now + 0.02);
    jGain.gain.linearRampToValueAtTime(0.11, now + 0.035);
    jGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    jellyOsc.connect(jGain);
    jGain.connect(ctx.destination);
    jellyOsc.start(now + 0.02);
    jellyOsc.stop(now + 0.2);
  }

  /**
   * Distinct shimmering Web Audio API sound effects for Prism Powerups:
   * - 'triplet' (Tri-Prism): bright crystalline arpeggiated shimmer / triple-chime + split sparkle
   * - 'invulnerability' (Golden Prism): warm radiant harmonic shield-up swell + ethereal halo shimmer
   */
  public playPowerupPickup(kind: 'triplet' | 'invulnerability'): void {
    if (!this.unlocked || this.muted) return;

    const ctx = this.getAudioContext();
    if (!ctx) {
      this.play('crystal', kind === 'triplet' ? 1.22 : 0.96);
      return;
    }

    const now = ctx.currentTime;

    if (kind === 'triplet') {
      // 1. Bright crystalline triple-chime arpeggio (3 staggered sparkling triads for x3 split)
      const chimeNotes = [
        { freq: 783.99, delay: 0.0, peak: 0.12 },   // G5
        { freq: 1046.5, delay: 0.042, peak: 0.13 }, // C6
        { freq: 1318.51, delay: 0.084, peak: 0.13 }, // E6
        { freq: 1567.98, delay: 0.135, peak: 0.125 }, // G6
        { freq: 2093.0, delay: 0.185, peak: 0.11 }, // C7
        { freq: 2637.02, delay: 0.235, peak: 0.095 }, // E7
      ];

      for (const n of chimeNotes) {
        const t = now + n.delay;
        // Primary crystalline bell voice (triangle)
        const oscMain = ctx.createOscillator();
        oscMain.type = 'triangle';
        oscMain.frequency.setValueAtTime(n.freq, t);
        oscMain.frequency.exponentialRampToValueAtTime(n.freq * 1.012, t + 0.34);

        // Detuned shimmer harmonic overtone (+1 octave + slight chorus detune)
        const oscSparkle = ctx.createOscillator();
        oscSparkle.type = 'sine';
        oscSparkle.frequency.setValueAtTime(n.freq * 2.006, t);
        oscSparkle.frequency.exponentialRampToValueAtTime(n.freq * 2.02, t + 0.3);

        const gMain = ctx.createGain();
        gMain.gain.setValueAtTime(0.0008, t);
        gMain.gain.linearRampToValueAtTime(n.peak, t + 0.01);
        gMain.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);

        const gSparkle = ctx.createGain();
        gSparkle.gain.setValueAtTime(0.0006, t);
        gSparkle.gain.linearRampToValueAtTime(n.peak * 0.42, t + 0.008);
        gSparkle.gain.exponentialRampToValueAtTime(0.0006, t + 0.28);

        oscMain.connect(gMain);
        gMain.connect(ctx.destination);
        oscSparkle.connect(gSparkle);
        gSparkle.connect(ctx.destination);

        oscMain.start(t);
        oscSparkle.start(t);
        oscMain.stop(t + 0.4);
        oscSparkle.stop(t + 0.32);
      }

      // 2. Crisp triple-pop split chirps (3 rapid upward jelly-prism pops)
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.055;
        const popOsc = ctx.createOscillator();
        popOsc.type = 'sine';
        const base = 620 + i * 240;
        popOsc.frequency.setValueAtTime(base, t);
        popOsc.frequency.exponentialRampToValueAtTime(base * 1.65, t + 0.065);

        const popGain = ctx.createGain();
        popGain.gain.setValueAtTime(0.001, t);
        popGain.gain.linearRampToValueAtTime(0.09, t + 0.01);
        popGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);

        popOsc.connect(popGain);
        popGain.connect(ctx.destination);
        popOsc.start(t);
        popOsc.stop(t + 0.095);
      }

      // 3. Airy high-frequency crystalline prism sparkle sweep
      const sparkleNoise = ctx.createBufferSource();
      sparkleNoise.buffer = this.ensureNoiseBuffer(ctx);
      const sparkleFilter = ctx.createBiquadFilter();
      sparkleFilter.type = 'bandpass';
      sparkleFilter.Q.setValueAtTime(5.5, now);
      sparkleFilter.frequency.setValueAtTime(3200, now);
      sparkleFilter.frequency.exponentialRampToValueAtTime(7800, now + 0.32);

      const sparkleGain = ctx.createGain();
      sparkleGain.gain.setValueAtTime(0.0008, now);
      sparkleGain.gain.linearRampToValueAtTime(0.11, now + 0.06);
      sparkleGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

      sparkleNoise.connect(sparkleFilter);
      sparkleFilter.connect(sparkleGain);
      sparkleGain.connect(ctx.destination);
      sparkleNoise.start(now);
      sparkleNoise.stop(now + 0.38);
      return;
    }

    // Golden Prism (Invulnerability Shield): warm, radiant harmonic shield-up shimmer
    // 1. Warm sub-harmonic anchor locking the shield in place
    const warmSub = ctx.createOscillator();
    warmSub.type = 'sine';
    warmSub.frequency.setValueAtTime(146.83, now); // D3
    warmSub.frequency.exponentialRampToValueAtTime(220.0, now + 0.55); // Swell up to A3
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.18, now + 0.1);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
    warmSub.connect(subGain);
    subGain.connect(ctx.destination);
    warmSub.start(now);
    warmSub.stop(now + 0.75);

    // 2. Radiant golden Dmaj9 harmonic chord swell (chorused sine + triangle pairs through warm lowpass sweep)
    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.Q.setValueAtTime(2.4, now);
    chordFilter.frequency.setValueAtTime(520, now);
    chordFilter.frequency.exponentialRampToValueAtTime(4200, now + 0.28);
    chordFilter.frequency.exponentialRampToValueAtTime(1900, now + 0.78);
    chordFilter.connect(ctx.destination);

    const radiantChord = [293.66, 440.0, 554.37, 659.25, 880.0]; // D4, A4, C#5, E5, A5
    radiantChord.forEach((freq, idx) => {
      const t = now + idx * 0.032;
      for (const detuneCents of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = detuneCents < 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime(detuneCents, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.008, t + 0.62);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0008, t);
        g.gain.linearRampToValueAtTime(0.068, t + 0.085);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);

        osc.connect(g);
        g.connect(chordFilter);
        osc.start(t);
        osc.stop(t + 0.75);
      }
    });

    // 3. Ethereal high golden halo bell shimmer ringing out on top
    const haloNotes = [1174.66, 1760.0, 2217.46]; // D6, A6, C#7
    haloNotes.forEach((freq, idx) => {
      const t = now + 0.09 + idx * 0.055;
      const haloOsc = ctx.createOscillator();
      haloOsc.type = 'sine';
      haloOsc.frequency.setValueAtTime(freq, t);
      haloOsc.frequency.exponentialRampToValueAtTime(freq * 1.015, t + 0.52);

      const haloGain = ctx.createGain();
      haloGain.gain.setValueAtTime(0.0006, t);
      haloGain.gain.linearRampToValueAtTime(0.075, t + 0.04);
      haloGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.58);

      haloOsc.connect(haloGain);
      haloGain.connect(ctx.destination);
      haloOsc.start(t);
      haloOsc.stop(t + 0.62);
    });
  }

  /**
   * Menacing mechanical prism boss entrance alarm + sub swell.
   */
  public playBossWarning(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Two-pulse mechanical prism siren
    for (let p = 0; p < 2; p++) {
      const t = now + p * 0.36;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.linearRampToValueAtTime(340, t + 0.16);
      osc.frequency.linearRampToValueAtTime(165, t + 0.3);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, t);
      filter.Q.setValueAtTime(5.0, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    }

    // Deep ominous sub boom under the swoop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(88, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.9);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.36, now + 0.12);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.98);
  }

  /**
   * High-energy prism laser discharge when the Mechanical Prism Boss fires on lanes.
   */
  public playBossBeamFire(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.34);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.34);
    filter.Q.setValueAtTime(3.2, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /**
   * Twin crisscrossing sweeping laser beam discharge & resonant plasma sweep.
   */
  public playBossSweepFire(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.85;

    // Dual detuned sawtooth sweep voices
    const freqs: Array<[number, number]> = [
      [320, 740],
      [680, 290],
    ];
    for (const [fStart, fEnd] of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(4.8, now);
      filter.frequency.setValueAtTime(fStart * 2.2, now);
      filter.frequency.exponentialRampToValueAtTime(fEnd * 2.4, now + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.04);
      g.gain.setValueAtTime(0.12, now + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    }
  }

  /**
   * Massive mechanical prism smash + bass explosion when the player merge-smashes the boss!
   */
  public playBossHit(): void {
    if (!this.unlocked || this.muted) return;
    this.playSmashImpact(true);
    this.play('levelup', 1.15);
  }

  /**
   * Boss powering down & ascending after the encounter ends.
   */
  public playBossRetreat(): void {
    if (!this.unlocked || this.muted) return;
    this.play('pass', 1.25);

    const ctx = this.getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  /**
   * Bright celebratory candy-prism fanfare when both players survive a boss chase in 2P Co-op.
   */
  public playCoopVictoryFanfare(): void {
    if (!this.unlocked || this.muted) return;
    this.play('levelup', 1.08);

    const ctx = this.getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sparkly major-9th ascending fanfare arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = idx >= 4 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, t + 0.36);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.18 : 0.13, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (idx === notes.length - 1 ? 0.65 : 0.32));

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  /**
   * Dual-harmony sparkling prism chime when Slime A & Slime B collect crystals in sync!
   */
  public playSyncBonusChime(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.getAudioContext();
    if (!ctx) {
      this.play('crystal', 1.32);
      return;
    }
    const now = ctx.currentTime;
    const freqs = [880, 1108.73, 1318.51, 1760];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.036;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.02, t + 0.24);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /**
   * Massive synchronized rainbow-prism energy beam blast for Team Super (~4.6s).
   */
  public playTeamSuperBeam(): void {
    if (!this.unlocked || this.muted) return;
    this.play('merge', 1.08);
    this.play('shatter', 0.92);

    const ctx = this.getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 4.55;

    // 1. Sub-bass power core roar with heavy initial shockwave drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(54, now + 0.26);
    sub.frequency.linearRampToValueAtTime(46, now + dur - 0.5);
    sub.frequency.exponentialRampToValueAtTime(26, now + dur);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.56, now + 0.04);
    subGain.gain.setValueAtTime(0.42, now + dur - 0.55);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + dur + 0.05);

    // 2. Dual detuned sawtooth plasma beam through sweeping resonant filter
    const beamFilter = ctx.createBiquadFilter();
    beamFilter.type = 'bandpass';
    beamFilter.Q.setValueAtTime(3.2, now);
    beamFilter.frequency.setValueAtTime(460, now);
    beamFilter.frequency.exponentialRampToValueAtTime(3200, now + 0.24);
    beamFilter.frequency.linearRampToValueAtTime(2050, now + dur - 0.5);
    beamFilter.frequency.exponentialRampToValueAtTime(380, now + dur);

    const beamShaper = ctx.createWaveShaper();
    beamShaper.curve = this.createSaturationCurve(3.2);

    const beamGain = ctx.createGain();
    beamGain.gain.setValueAtTime(0.001, now);
    beamGain.gain.linearRampToValueAtTime(0.28, now + 0.05);
    beamGain.gain.setValueAtTime(0.22, now + dur - 0.5);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    beamFilter.connect(beamShaper);
    beamShaper.connect(beamGain);
    beamGain.connect(ctx.destination);

    for (const freq of [196.0, 293.66, 392.0, 587.33]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((Math.random() - 0.5) * 20, now);
      osc.connect(beamFilter);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    // 3. Rainbow harmonic shimmer cascade
    const shimmer = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0, 2637.02];
    shimmer.forEach((f, idx) => {
      const t = now + 0.03 + idx * 0.052;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.035, t + 1.05);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.12);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.16);
    });
  }

  /**
   * Rising dual-core charge siren when the Twin-Core Prism Warden opens its Team Super Interrupt window.
   */
  public playCoreChargeWarning(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.getAudioContext();
    if (!ctx) {
      this.play('levelup', 0.85);
      return;
    }
    const now = ctx.currentTime;
    const dur = 1.65;

    for (const ratio of [1.0, 1.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220 * ratio, now);
      osc.frequency.exponentialRampToValueAtTime(880 * ratio, now + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600 * ratio, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + dur);
      filter.Q.setValueAtTime(3.2, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.15);
      g.gain.setValueAtTime(0.14, now + dur - 0.2);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }

  /**
   * Explosive crystalline shatter + resonant bass shockwave when Team Super interrupts the Twin-Core Boss!
   */
  public playCoreBreakShatter(): void {
    if (!this.unlocked || this.muted) return;
    this.play('shatter', 0.82);
    this.play('levelup', 1.15);

    const ctx = this.getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Heavy bass boom
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.55, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.7);

    // Sparkling prismatic glass-shatter arpeggio
    const notes = [1046.5, 1318.51, 1567.98, 2093.0, 2637.02];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.032;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /**
   * Upbeat stage transition chime when entering a new Co-op Stage.
   */
  public playStageTransitionFanfare(): void {
    if (!this.unlocked || this.muted) return;
    this.play('levelup', 1.08);
  }

  /**
   * Synthesized stadium crowd cheering (multi-band formant-filtered noise + harmonic swell + claps).
   */
  public playCrowdCheer(durationSec = 1.65, intensity = 1.0): void {
    if (!this.unlocked || this.muted) return;
    this.crowdCheerCount++;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.8, durationSec);
    const vol = Math.max(0.3, Math.min(1.35, intensity));
    const noiseBuf = this.ensureNoiseBuffer(ctx);

    // 1. Multi-band formant crowd roar (3 vocal-like bandpass layers)
    const formants: Array<{ freq: number; q: number; gain: number; sweepTo: number }> = [
      { freq: 680, q: 2.1, gain: 0.18 * vol, sweepTo: 940 },
      { freq: 1450, q: 2.6, gain: 0.15 * vol, sweepTo: 1880 },
      { freq: 2750, q: 2.3, gain: 0.10 * vol, sweepTo: 3250 },
    ];

    for (const f of formants) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(f.q, now);
      filter.frequency.setValueAtTime(f.freq, now);
      filter.frequency.linearRampToValueAtTime(f.sweepTo, now + dur * 0.4);
      filter.frequency.linearRampToValueAtTime(f.freq * 0.92, now + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(f.gain, now + dur * 0.22);
      g.gain.setValueAtTime(f.gain * 0.92, now + dur * 0.62);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now, Math.random() * 0.8);
      src.stop(now + dur + 0.05);
    }

    // 2. Warm harmonic stadium cheer swell (major triad choir shimmer)
    const chord = [392.0, 493.88, 587.33, 783.99];
    for (const freq of chord) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 1.012, now + dur * 0.55);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(0.036 * vol, now + dur * 0.28);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    // 3. Staggered applause clap bursts
    const clapCount = Math.min(16, Math.floor(dur * 8));
    for (let i = 0; i < clapCount; i++) {
      const t = now + 0.06 + (i / clapCount) * (dur * 0.72) + Math.random() * 0.05;
      const clapSrc = ctx.createBufferSource();
      clapSrc.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750 + Math.random() * 900, t);
      bp.Q.setValueAtTime(3.2, t);

      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(0.085 * vol, t + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);

      clapSrc.connect(bp);
      bp.connect(cg);
      cg.connect(ctx.destination);
      clapSrc.start(t, Math.random() * 0.5);
      clapSrc.stop(t + 0.11);
    }
  }

  private duckBgmForAnnouncer(restoreMs = 2400): void {
    if (!this.bgm || this.muted) return;
    if (this.bgmDuckTimeout !== null) {
      window.clearTimeout(this.bgmDuckTimeout);
      this.bgmDuckTimeout = null;
    }
    try {
      const currentVol = this.bgm.volume();
      this.bgm.fade(currentVol, 0.13, 120);
    } catch {
      // Ignore fade errors
    }
    this.bgmDuckTimeout = window.setTimeout(() => {
      this.restoreBgmVolume();
    }, restoreMs);
  }

  private restoreBgmVolume(): void {
    if (this.bgmDuckTimeout !== null) {
      window.clearTimeout(this.bgmDuckTimeout);
      this.bgmDuckTimeout = null;
    }
    if (!this.bgm || this.muted) return;
    try {
      const currentVol = this.bgm.volume();
      this.bgm.fade(currentVol, this.bgmBaseVolume, 320);
    } catch {
      // Ignore fade errors
    }
  }

  private speakFallback(fallbackText: string): void {
    if (this.muted || this.pausedBySystem || !this.systemAudioEnabled) return;
    try {
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(fallbackText);
        utter.lang = 'en-US';
        utter.pitch = 1.24;
        utter.rate = 1.22;
        utter.volume = 1.0;
        utter.onend = () => this.restoreBgmVolume();
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Ignore Web Speech API errors in headless browsers
    }
  }

  /**
   * Energetic arcade announcer voice callout with crisp generated voice clip,
   * Web Speech API fallback, BGM ducking, and punchy Web Audio arcade brass/synth stinger.
   */
  public playAnnouncer(clip: AnnouncerClipKey, fallbackText: string): void {
    if (!this.unlocked || this.muted) return;
    this.lastAnnouncerClip = clip;
    this.announcerPlayCount++;

    // Stop any previous overlapping announcer line
    if (this.activeAnnouncerClip) {
      try {
        this.activeAnnouncerClip.stop();
      } catch {
        // Ignore stop errors
      }
      this.activeAnnouncerClip = null;
    }

    // Duck BGM briefly so the arcade announcer voice cuts cleanly through the mix
    this.duckBgmForAnnouncer(2800);

    // Layer a quick punchy arcade brass/chime stinger
    const ctx = this.getAudioContext();
    if (ctx) {
      const now = ctx.currentTime;
      const stingerNotes = [523.25, 659.25, 783.99, 1046.5];
      stingerNotes.forEach((f, idx) => {
        const t = now + idx * 0.032;
        const osc = ctx.createOscillator();
        osc.type = idx === stingerNotes.length - 1 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, t);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2800, t);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(idx === stingerNotes.length - 1 ? 0.075 : 0.095, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);

        osc.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    }

    const howl = this.announcerClips[clip];
    if (howl && !this.announcerFailed.has(clip)) {
      this.activeAnnouncerClip = howl;
      howl.volume(1.0);
      howl.once('end', () => {
        if (this.activeAnnouncerClip === howl) {
          this.activeAnnouncerClip = null;
        }
        this.restoreBgmVolume();
      });
      howl.once('playerror', () => {
        this.speakFallback(fallbackText);
      });
      if (howl.state() === 'unloaded') {
        howl.load();
      }
      howl.play();
      return;
    }

    this.speakFallback(fallbackText);
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public setSystemAudioEnabled(enabled: boolean): void {
    this.systemAudioEnabled = enabled;
    this.applyEffectiveMute();
  }

  public suspendForPause(): void {
    this.pausedBySystem = true;
    this.applyEffectiveMute();
    try {
      const ctx = Howler.ctx as AudioContext | null | undefined;
      if (ctx && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      }
    } catch {
      // Ignore WebAudio suspend errors
    }
  }

  public resumeFromPause(): void {
    this.pausedBySystem = false;
    this.applyEffectiveMute();
    if (!this.muted) {
      try {
        const ctx = Howler.ctx as AudioContext | null | undefined;
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore WebAudio resume errors
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    this.applyEffectiveMute();
  }

  private applyEffectiveMute(): void {
    const effectiveMuted = this.userMuted || !this.systemAudioEnabled || this.pausedBySystem;
    this.muted = effectiveMuted;
    Howler.mute(effectiveMuted);
    if (effectiveMuted) {
      this.stopGravityWellPitch();
      if (this.bgmDuckTimeout !== null) {
        window.clearTimeout(this.bgmDuckTimeout);
        this.bgmDuckTimeout = null;
      }
      if (this.activeAnnouncerClip) {
        try {
          this.activeAnnouncerClip.stop();
        } catch {
          // Ignore
        }
        this.activeAnnouncerClip = null;
      }
      if (this.bgm && this.bgm.playing() && (this.pausedBySystem || !this.systemAudioEnabled)) {
        try {
          this.bgm.pause();
        } catch {
          // Ignore
        }
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore
      }
    } else if (this.unlocked && this.bgm) {
      this.bgm.volume(this.bgmBaseVolume);
      if (!this.bgm.playing()) {
        this.bgm.play();
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.userMuted);
    return this.userMuted;
  }
}
