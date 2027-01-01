/**
 * Warm Dark-Fantasy WebAudio Procedural Synthesizer for Hunt.
 * Features:
 * - Zero external audio files, zero-GC pre-allocated white & pink noise buffers
 * - Master dynamics bus (masterGain -> DynamicsCompressor -> warm highshelf -> destination)
 * - Lightweight Cathedral Room delay/reverb send for spacious bells, spells, & ambient
 * - Click-free envelopes and filtered oscillators on every voice (zero raw buzzing)
 * - Musical D-minor pentatonic XP chime progression & Gothic Crypt ambient soundscape
 */

export type SfxName =
  | 'bolt'
  | 'dash'
  | 'impact'
  | 'toggle'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'xp'
  | 'coin'
  | 'hurt'
  | 'levelup'
  | 'spit'
  | 'boss'
  | 'death'
  | 'fireball'
  | 'lightning'
  | 'frost'
  | 'blade'
  | 'cardPick'
  | 'nova'
  | 'whirlwind'
  | 'thorns'
  | 'bow'
  | 'claw'
  | 'swarm'
  | 'heal'
  | 'summon'
  | 'flask'
  | 'corpseBlast'
  | 'bone'
  | 'flaskThrow'
  | 'toadBlast'
  | 'shieldBlock'
  | 'wraithPhase'
  | 'cultChant'
  | 'bellToll'
  | 'stagCharge';

export interface SfxOptions {
  pitchSemitones?: number;
  volume?: number;
}

interface ToneParams {
  type: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  duration: number;
  gain: number;
  attack?: number;
  delay?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
  filterEndFreq?: number;
  filterQ?: number;
  reverbSend?: number;
  detuneCents?: number;
  bus?: 'sfx' | 'ambient';
}

interface NoiseParams {
  duration: number;
  gain: number;
  color?: 'pink' | 'white';
  attack?: number;
  delay?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
  filterEndFreq?: number;
  filterQ?: number;
  reverbSend?: number;
  bus?: 'sfx' | 'ambient';
}

import { userSettings } from '../state/Settings';

const MUTE_STORAGE_KEY = 'hunt_sfx_muted';
const MASTER_VOLUME = 0.92;

// D-minor pentatonic crystal chime scale for XP pickups: D5, F5, G5, A5, C6, D6
const XP_PENTATONIC_HZ = [587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66] as const;

// Gothic Crypt ambient pad chords (low warm fifths in D minor): [root, fifth]
const AMBIENT_PAD_CHORDS_HZ: ReadonlyArray<readonly [number, number]> = [
  [73.42, 110.0],  // D2 + A2
  [73.42, 110.0],  // D2 + A2
  [65.41, 98.0],   // C2 + G2
  [58.27, 87.31],  // Bb1 + F2
];

// Sparse cathedral harp/bell arpeggio notes: D3, F3, A3, C4, D4, E4, A4
const AMBIENT_HARP_NOTES_HZ = [146.83, 174.61, 220.0, 261.63, 293.66, 329.63, 440.0] as const;
// Curated moody motif indices (-1 = gentle breathing rest)
const AMBIENT_HARP_PATTERN: ReadonlyArray<number> = [0, 2, 4, -1, 3, 2, 5, -1, 1, 2, 6, 4, 2, -1, 0, -1];

const PRIORITY_SFX = new Set<SfxName>([
  'toggle',
  'cardPick',
  'levelup',
  'death',
  'boss',
  'bellToll',
  'hurt',
]);

class SoundFXManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientReverbGate: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private activeVoices = 0;
  private readonly maxVoices = 16;
  private readonly lastPlayedAt = new Map<SfxName, number>();

  // XP chain melodic progression state
  private xpChainStep = 0;
  private xpLastPickupMs = 0;

  // Gothic Crypt ambient soundscape scheduler
  private ambientTimerId: number | null = null;
  private ambientTick = 0;
  private ambientPadIndex = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }

    if (typeof window !== 'undefined') {
      const unlockAudio = () => {
        if (!this.muted) {
          this.ensureContext();
        }
        window.removeEventListener('touchstart', unlockAudio);
        window.removeEventListener('pointerdown', unlockAudio);
      };
      window.addEventListener('touchstart', unlockAudio, { passive: true, once: true });
      window.addEventListener('pointerdown', unlockAudio, { passive: true, once: true });
    }
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const g = this.masterGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(this.muted ? 0.0001 : MASTER_VOLUME, now + 0.025);
    }

    if (!this.muted) {
      this.play('toggle', { pitchSemitones: 3 });
    }
    return this.muted;
  }

  public startAmbient(): void {
    if (this.ambientTimerId !== null || typeof window === 'undefined') return;
    this.ambientTick = 0;
    this.ambientPadIndex = 0;

    if (this.ctx && !this.muted && userSettings.current.ambientMusic) {
      if (this.ambientGain) this.rampGain(this.ctx, this.ambientGain.gain, 1.0, 0.25);
      if (this.ambientReverbGate) this.rampGain(this.ctx, this.ambientReverbGate.gain, 1.0, 0.25);
      if (this.ctx.state === 'running') {
        this.stepAmbient();
      }
    }

    this.ambientTimerId = window.setInterval(() => {
      this.stepAmbient();
    }, 1600);
  }

  public stopAmbient(): void {
    if (this.ambientTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.ambientTimerId);
      this.ambientTimerId = null;
    }
    if (this.ctx) {
      if (this.ambientGain) this.rampGain(this.ctx, this.ambientGain.gain, 0.0001, 0.22);
      if (this.ambientReverbGate) {
        this.rampGain(this.ctx, this.ambientReverbGate.gain, 0.0001, 0.22);
      }
    }
  }

  private stepAmbient(): void {
    if (this.muted) return;
    if (!userSettings.current.ambientMusic) {
      if (this.ctx) {
        if (this.ambientGain) this.rampGain(this.ctx, this.ambientGain.gain, 0.0001, 0.18);
        if (this.ambientReverbGate) {
          this.rampGain(this.ctx, this.ambientReverbGate.gain, 0.0001, 0.18);
        }
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    if (this.ambientGain) {
      this.rampGain(ctx, this.ambientGain.gain, 1.0, 0.2);
    }
    if (this.ambientReverbGate) {
      this.rampGain(ctx, this.ambientReverbGate.gain, 1.0, 0.2);
    }

    // Every 2 ticks (~3.2s): warm, slowly breathing D-minor crypt pad bed
    if (this.ambientTick % 2 === 0) {
      const [rootHz, fifthHz] =
        AMBIENT_PAD_CHORDS_HZ[this.ambientPadIndex % AMBIENT_PAD_CHORDS_HZ.length];
      this.ambientPadIndex++;
      this.playAmbientPad(ctx, rootHz, fifthHz);
    }

    // Every tick (~1.6s): sparse, gentle cathedral harp/bell arpeggio note
    const patternIdx = AMBIENT_HARP_PATTERN[this.ambientTick % AMBIENT_HARP_PATTERN.length];
    if (patternIdx >= 0) {
      const noteHz = AMBIENT_HARP_NOTES_HZ[patternIdx];
      this.playAmbientHarpNote(ctx, noteHz);
    }

    this.ambientTick++;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.setupAudioGraph(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupAudioGraph(ctx: AudioContext): void {
    // Master Bus: masterGain -> DynamicsCompressor -> warm highshelf -> destination
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.muted ? 0.0001 : MASTER_VOLUME, ctx.currentTime);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.004, ctx.currentTime);
    compressor.release.setValueAtTime(0.16, ctx.currentTime);

    const warmShelf = ctx.createBiquadFilter();
    warmShelf.type = 'highshelf';
    warmShelf.frequency.setValueAtTime(5200, ctx.currentTime);
    warmShelf.gain.setValueAtTime(-4, ctx.currentTime);

    masterGain.connect(compressor);
    compressor.connect(warmShelf);
    warmShelf.connect(ctx.destination);

    // Ambient sub-bus for smooth fade in/out independent of SFX
    const ambientGain = ctx.createGain();
    ambientGain.gain.setValueAtTime(1.0, ctx.currentTime);
    ambientGain.connect(masterGain);

    // Cathedral Room Delay/Reverb Send:
    // reverbInput -> DelayNode(0.115s) -> lowpass(1500Hz) -> feedbackGain(0.26) -> DelayNode
    // plus subtle early reflection tap (0.067s) into lowpass for smooth cathedral diffusion,
    // routed via wetGain(0.16) -> masterGain
    const reverbInput = ctx.createGain();
    reverbInput.gain.setValueAtTime(1.0, ctx.currentTime);

    const mainDelay = ctx.createDelay(0.5);
    mainDelay.delayTime.setValueAtTime(0.115, ctx.currentTime);

    const earlyDelay = ctx.createDelay(0.25);
    earlyDelay.delayTime.setValueAtTime(0.067, ctx.currentTime);

    const earlyGain = ctx.createGain();
    earlyGain.gain.setValueAtTime(0.38, ctx.currentTime);

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.setValueAtTime(1500, ctx.currentTime);
    reverbFilter.Q.setValueAtTime(0.65, ctx.currentTime);

    const feedbackGain = ctx.createGain();
    feedbackGain.gain.setValueAtTime(0.26, ctx.currentTime);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.16, ctx.currentTime);

    reverbInput.connect(mainDelay);
    mainDelay.connect(reverbFilter);
    reverbFilter.connect(feedbackGain);
    feedbackGain.connect(mainDelay);

    reverbInput.connect(earlyDelay);
    earlyDelay.connect(earlyGain);
    earlyGain.connect(reverbFilter);

    reverbFilter.connect(wetGain);
    wetGain.connect(masterGain);

    const ambientReverbGate = ctx.createGain();
    ambientReverbGate.gain.setValueAtTime(1.0, ctx.currentTime);
    ambientReverbGate.connect(reverbInput);

    this.masterGain = masterGain;
    this.ambientGain = ambientGain;
    this.ambientReverbGate = ambientReverbGate;
    this.reverbInput = reverbInput;

    // Pre-allocate reusable 1.5s white & soft pink noise buffers once (Zero-GC)
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 1.5));

    const whiteBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const whiteData = whiteBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    const pinkBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const pinkData = pinkBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      pinkData[i] = Math.max(-1, Math.min(1, sample));
    }

    this.whiteNoiseBuffer = whiteBuffer;
    this.pinkNoiseBuffer = pinkBuffer;
  }

  private getMinGapMs(name: SfxName): number {
    switch (name) {
      case 'xp':
      case 'shieldBlock':
      case 'bolt':
      case 'bow':
      case 'bone':
        return 55;
      case 'blade':
      case 'claw':
        return 52;
      case 'hit':
      case 'impact':
        return 48;
      case 'kill':
      case 'coin':
        return 44;
      case 'toggle':
      case 'cardPick':
      case 'levelup':
      case 'death':
      case 'boss':
      case 'bellToll':
        return 20;
      default:
        return 28;
    }
  }

  private humanize(maxSemitones = 0.25): number {
    const semitones = (Math.random() * 2 - 1) * maxSemitones;
    return Math.pow(2, semitones / 12);
  }

  private rampGain(ctx: AudioContext, param: AudioParam, target: number, seconds: number): void {
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(0.0001, param.value), now);
    param.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.005, seconds));
  }

  public play(name: SfxName, opts: SfxOptions = {}): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running' || !this.masterGain) return;

    const isPriority = PRIORITY_SFX.has(name);
    if (this.activeVoices >= (isPriority ? this.maxVoices + 6 : this.maxVoices)) return;

    const nowMs = performance.now();
    const minGapMs = this.getMinGapMs(name);
    const last = this.lastPlayedAt.get(name) ?? 0;
    if (nowMs - last < minGapMs) return;
    this.lastPlayedAt.set(name, nowMs);

    const pitchMult = Math.pow(2, (opts.pitchSemitones ?? 0) / 12);
    const vol = opts.volume ?? 1;

    switch (name) {
      // --- XP & PICKUPS ---
      case 'xp': {
        if (nowMs - this.xpLastPickupMs > 650) {
          this.xpChainStep = 0;
        } else {
          this.xpChainStep = Math.min(this.xpChainStep + 1, XP_PENTATONIC_HZ.length - 1);
        }
        this.xpLastPickupMs = nowMs;

        // Gentle pentatonic progression with subtle caller pitch blend (capped so it never pierces)
        const gentleCallerMult =
          opts.pitchSemitones !== undefined
            ? Math.pow(2, Math.max(-3, Math.min(3, opts.pitchSemitones * 0.25)) / 12)
            : 1;
        const baseHz = XP_PENTATONIC_HZ[this.xpChainStep] * gentleCallerMult * this.humanize(0.12);

        // Warm marimba / kalimba crystal pluck
        this.playTone(ctx, {
          type: 'sine',
          freqStart: baseHz,
          freqEnd: baseHz * 1.004,
          duration: 0.16,
          gain: 0.085 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 3400,
          reverbSend: 0.3,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: baseHz * 2,
          freqEnd: baseHz * 1.98,
          duration: 0.06,
          gain: 0.028 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 2800,
          reverbSend: 0.22,
        });
        break;
      }

      case 'coin': {
        const b5 = 987.77 * pitchMult * this.humanize(0.12);
        const e6 = 1318.51 * pitchMult * this.humanize(0.12);
        this.playTone(ctx, {
          type: 'sine',
          freqStart: b5,
          duration: 0.15,
          gain: 0.075 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 4000,
          reverbSend: 0.34,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: b5 * 2,
          duration: 0.055,
          gain: 0.02 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 3800,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: e6,
          duration: 0.2,
          gain: 0.08 * vol,
          attack: 0.005,
          delay: 0.035,
          filterType: 'lowpass',
          filterFreq: 4200,
          reverbSend: 0.42,
        });
        break;
      }

      case 'heal': {
        const triad = [440.0, 554.37, 659.25]; // A4, C#5, E5 warm shimmer
        for (let i = 0; i < triad.length; i++) {
          const hz = triad[i] * pitchMult;
          this.playTone(ctx, {
            type: i === 1 ? 'triangle' : 'sine',
            freqStart: hz,
            freqEnd: hz * 1.008,
            duration: 0.26,
            gain: (0.062 - i * 0.006) * vol,
            attack: 0.012,
            delay: i * 0.045,
            filterType: 'lowpass',
            filterFreq: 3000,
            reverbSend: 0.45,
          });
        }
        break;
      }

      // --- UI & PROGRESSION ---
      case 'toggle': {
        // Soft tactile wood/stone click (no harsh square beep)
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 320 * pitchMult,
          freqEnd: 185 * pitchMult,
          duration: 0.044,
          gain: 0.072 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 1350,
          reverbSend: 0.1,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.026,
          gain: 0.04 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 1650 * pitchMult,
          filterQ: 2.2,
        });
        break;
      }

      case 'cardPick': {
        // Lush warm harp confirm: D4 -> A4 -> D5
        const notes = [293.66, 440.0, 587.33];
        for (let i = 0; i < notes.length; i++) {
          const hz = notes[i] * pitchMult;
          this.playTone(ctx, {
            type: 'triangle',
            freqStart: hz,
            duration: 0.28 + i * 0.05,
            gain: 0.08 * vol,
            attack: 0.007,
            delay: i * 0.04,
            filterType: 'lowpass',
            filterFreq: 2800,
            reverbSend: 0.46,
          });
        }
        break;
      }

      case 'levelup': {
        // Radiant dark-fantasy cathedral arpeggio: D4, F4, A4, D5, F5 + warm D3 foundation
        const arp = [293.66, 349.23, 440.0, 587.33, 698.46];
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 146.83 * pitchMult,
          duration: 0.62,
          gain: 0.085 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 650,
          reverbSend: 0.45,
        });
        for (let i = 0; i < arp.length; i++) {
          const hz = arp[i] * pitchMult;
          this.playTone(ctx, {
            type: i % 2 === 0 ? 'triangle' : 'sine',
            freqStart: hz,
            duration: 0.36 + i * 0.06,
            gain: (0.082 - i * 0.004) * vol,
            attack: 0.008,
            delay: i * 0.055,
            filterType: 'lowpass',
            filterFreq: 3400,
            reverbSend: 0.56,
          });
        }
        break;
      }

      // --- COMBAT FEEDBACK ---
      case 'hit': {
        const h = pitchMult * this.humanize(0.25);
        // Warm punchy low-mid thud + short soft bandpass pop
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 165 * h,
          freqEnd: 62 * h,
          duration: 0.075,
          gain: 0.11 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 900,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.032,
          gain: 0.05 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 860 * h,
          filterQ: 1.8,
        });
        break;
      }

      case 'crit': {
        const h = pitchMult * this.humanize(0.2);
        // Meaty sub thump + crisp crystalline harmonic ring
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 185 * h,
          freqEnd: 52 * h,
          duration: 0.125,
          gain: 0.145 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 560,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 880 * h,
          freqEnd: 740 * h,
          duration: 0.15,
          gain: 0.072 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 3400,
          reverbSend: 0.32,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 1318.5 * h,
          freqEnd: 1180 * h,
          duration: 0.13,
          gain: 0.045 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 3800,
          reverbSend: 0.34,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.045,
          gain: 0.06 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 1750,
          filterQ: 1.6,
        });
        break;
      }

      case 'kill': {
        const h = pitchMult * this.humanize(0.25);
        // Satisfying warm hollow pop + gentle low resonance
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 215 * h,
          freqEnd: 72 * h,
          duration: 0.115,
          gain: 0.12 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 1050,
          reverbSend: 0.14,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 128 * h,
          freqEnd: 48 * h,
          duration: 0.155,
          gain: 0.095 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 500,
          reverbSend: 0.16,
        });
        break;
      }

      case 'impact': {
        const h = pitchMult * this.humanize(0.25);
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 185 * h,
          freqEnd: 76 * h,
          duration: 0.058,
          gain: 0.08 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 1000,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.038,
          gain: 0.048 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 1150 * h,
          filterQ: 1.5,
        });
        break;
      }

      case 'hurt': {
        // Deep cushioned body impact
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 110 * pitchMult,
          freqEnd: 42 * pitchMult,
          duration: 0.22,
          gain: 0.19 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 380,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 150 * pitchMult,
          freqEnd: 56 * pitchMult,
          duration: 0.16,
          gain: 0.1 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 520,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.13,
          gain: 0.11 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 480,
        });
        break;
      }

      case 'death': {
        // Somber gothic low toll + descending dark D-minor chord
        const chord = [146.83, 174.61, 220.0]; // D3, F3, A3 -> sinking slowly
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 73.42,
          freqEnd: 55.0,
          duration: 0.95,
          gain: 0.18 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 280,
          reverbSend: 0.45,
        });
        for (let i = 0; i < chord.length; i++) {
          this.playTone(ctx, {
            type: i === 0 ? 'sawtooth' : 'triangle',
            freqStart: chord[i],
            freqEnd: chord[i] * 0.86,
            duration: 0.85,
            gain: (i === 0 ? 0.075 : 0.06) * vol,
            attack: 0.014,
            delay: i * 0.045,
            filterType: 'lowpass',
            filterFreq: 560,
            filterEndFreq: 220,
            reverbSend: 0.55,
          });
        }
        break;
      }

      case 'shieldBlock': {
        const h = pitchMult * this.humanize(0.22);
        // Resonant dull stone-and-iron clank (bandpass resonance, never piercing)
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 420 * h,
          freqEnd: 310 * h,
          duration: 0.095,
          gain: 0.095 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 860,
          filterQ: 2.2,
          reverbSend: 0.2,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 675 * h,
          freqEnd: 530 * h,
          duration: 0.08,
          gain: 0.055 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 1150,
          filterQ: 2.0,
          reverbSend: 0.22,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.045,
          gain: 0.065 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 1350,
          filterQ: 2.4,
        });
        break;
      }

      // --- HERO WEAPONS & SPELLS ---
      case 'bolt': {
        const h = pitchMult * this.humanize(0.25);
        // Silky arcane whoosh + soft resonant bell-like harmonic
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.09,
          gain: 0.055 * vol,
          attack: 0.007,
          filterType: 'bandpass',
          filterFreq: 1450 * h,
          filterEndFreq: 720 * h,
          filterQ: 1.5,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 480 * h,
          freqEnd: 240 * h,
          duration: 0.095,
          gain: 0.082 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 1850,
          reverbSend: 0.18,
        });
        break;
      }

      case 'bow': {
        const h = pitchMult * this.humanize(0.22);
        // Crisp wooden bowstring pluck + delicate high-passed air whisper
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 295 * h,
          freqEnd: 118 * h,
          duration: 0.075,
          gain: 0.105 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 1650,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.055,
          gain: 0.06 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 2400 * h,
          filterEndFreq: 1450 * h,
          filterQ: 1.2,
        });
        break;
      }

      case 'claw': {
        const h = pitchMult * this.humanize(0.25);
        // Smooth silky steel swish + gentle metallic shimmer
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.085,
          gain: 0.088 * vol,
          attack: 0.006,
          filterType: 'bandpass',
          filterFreq: 1950 * h,
          filterEndFreq: 880 * h,
          filterQ: 1.6,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 520 * h,
          freqEnd: 230 * h,
          duration: 0.075,
          gain: 0.06 * vol,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: 1250,
          filterQ: 1.6,
          reverbSend: 0.12,
        });
        break;
      }

      case 'blade': {
        const h = pitchMult * this.humanize(0.25);
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.068,
          gain: 0.068 * vol,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: 2100 * h,
          filterEndFreq: 1120 * h,
          filterQ: 1.8,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 740 * h,
          freqEnd: 430 * h,
          duration: 0.06,
          gain: 0.048 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 2200,
          reverbSend: 0.12,
        });
        break;
      }

      case 'bone': {
        const h = pitchMult * this.humanize(0.25);
        // Dry tactile bone clack + gentle rattle
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 360 * h,
          freqEnd: 165 * h,
          duration: 0.055,
          gain: 0.085 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 920 * h,
          filterQ: 2.3,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 485 * h,
          freqEnd: 240 * h,
          duration: 0.04,
          gain: 0.048 * vol,
          attack: 0.004,
          delay: 0.032,
          filterType: 'bandpass',
          filterFreq: 1320 * h,
          filterQ: 2.2,
        });
        this.playNoise(ctx, {
          color: 'white',
          duration: 0.028,
          gain: 0.038 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 1850,
          filterQ: 2.4,
        });
        break;
      }

      case 'flaskThrow': {
        const h = pitchMult * this.humanize(0.2);
        // Airy spinning bottle whoosh
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.11,
          gain: 0.072 * vol,
          attack: 0.01,
          filterType: 'bandpass',
          filterFreq: 950 * h,
          filterEndFreq: 1750 * h,
          filterQ: 1.6,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 340 * h,
          freqEnd: 540 * h,
          duration: 0.095,
          gain: 0.045 * vol,
          attack: 0.008,
          filterType: 'lowpass',
          filterFreq: 1600,
        });
        break;
      }

      case 'flask': {
        const h = pitchMult * this.humanize(0.18);
        // Bright crystalline glass clink + soft fizzy splash
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 1680 * h,
          freqEnd: 1420 * h,
          duration: 0.1,
          gain: 0.055 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 3800,
          reverbSend: 0.3,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 2360 * h,
          freqEnd: 2080 * h,
          duration: 0.085,
          gain: 0.038 * vol,
          attack: 0.004,
          delay: 0.014,
          filterType: 'lowpass',
          filterFreq: 4200,
          reverbSend: 0.32,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.16,
          gain: 0.088 * vol,
          attack: 0.008,
          filterType: 'bandpass',
          filterFreq: 2100,
          filterEndFreq: 1050,
          filterQ: 1.0,
          reverbSend: 0.16,
        });
        break;
      }

      case 'fireball': {
        const h = pitchMult * this.humanize(0.15);
        // Lush warm low fire bloom + gentle crackling sweep
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 135 * h,
          freqEnd: 44 * h,
          duration: 0.28,
          gain: 0.16 * vol,
          attack: 0.01,
          filterType: 'lowpass',
          filterFreq: 360,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.28,
          gain: 0.15 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 980,
          filterEndFreq: 280,
          reverbSend: 0.22,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.18,
          gain: 0.062 * vol,
          attack: 0.01,
          delay: 0.02,
          filterType: 'bandpass',
          filterFreq: 1600,
          filterEndFreq: 700,
          filterQ: 1.3,
        });
        break;
      }

      case 'lightning': {
        const h = pitchMult * this.humanize(0.2);
        // Clean filtered electric crackle + warm resonant hum (never ear-piercing)
        this.playNoise(ctx, {
          color: 'white',
          duration: 0.12,
          gain: 0.088 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 2400 * h,
          filterEndFreq: 1050 * h,
          filterQ: 1.4,
          reverbSend: 0.22,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 460 * h,
          freqEnd: 175 * h,
          duration: 0.145,
          gain: 0.088 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 1650,
          reverbSend: 0.26,
        });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 230 * h,
          freqEnd: 105 * h,
          duration: 0.15,
          gain: 0.052 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 950,
          reverbSend: 0.2,
        });
        break;
      }

      case 'frost': {
        const h = pitchMult * this.humanize(0.15);
        // Delicate icy crystal chime chord + frosty air sweep
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 880 * h,
          freqEnd: 900 * h,
          duration: 0.24,
          gain: 0.072 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 3600,
          reverbSend: 0.45,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 1318.5 * h,
          freqEnd: 1350 * h,
          duration: 0.26,
          gain: 0.055 * vol,
          attack: 0.007,
          delay: 0.03,
          filterType: 'lowpass',
          filterFreq: 3900,
          reverbSend: 0.48,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.18,
          gain: 0.068 * vol,
          attack: 0.012,
          filterType: 'bandpass',
          filterFreq: 2600,
          filterEndFreq: 1550,
          filterQ: 1.4,
          reverbSend: 0.25,
        });
        break;
      }

      case 'dash': {
        // Silky velvet wind gust + subtle rising breath
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.16,
          gain: 0.105 * vol,
          attack: 0.012,
          filterType: 'bandpass',
          filterFreq: 680 * pitchMult,
          filterEndFreq: 1480 * pitchMult,
          filterQ: 1.1,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 215 * pitchMult,
          freqEnd: 440 * pitchMult,
          duration: 0.125,
          gain: 0.062 * vol,
          attack: 0.01,
          filterType: 'lowpass',
          filterFreq: 1450,
          reverbSend: 0.16,
        });
        break;
      }

      case 'nova': {
        // Expansive warm arcane chord bloom + deep sub pulse
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 115 * pitchMult,
          freqEnd: 38 * pitchMult,
          duration: 0.36,
          gain: 0.17 * vol,
          attack: 0.01,
          filterType: 'lowpass',
          filterFreq: 320,
        });
        const chord = [146.83, 220.0, 349.23]; // D3, A3, F4
        for (let i = 0; i < chord.length; i++) {
          this.playTone(ctx, {
            type: i === 2 ? 'sine' : 'triangle',
            freqStart: chord[i] * pitchMult,
            freqEnd: chord[i] * 0.94 * pitchMult,
            duration: 0.42,
            gain: (0.07 - i * 0.008) * vol,
            attack: 0.014,
            filterType: 'lowpass',
            filterFreq: 1800,
            filterEndFreq: 680,
            reverbSend: 0.5,
          });
        }
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.28,
          gain: 0.095 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 950,
          filterEndFreq: 340,
          reverbSend: 0.25,
        });
        break;
      }

      case 'whirlwind': {
        const h = pitchMult * this.humanize(0.2);
        // Smooth rhythmic whooshing steel vortex
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.18,
          gain: 0.098 * vol,
          attack: 0.012,
          filterType: 'bandpass',
          filterFreq: 860 * h,
          filterEndFreq: 1750 * h,
          filterQ: 1.7,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 265 * h,
          freqEnd: 445 * h,
          duration: 0.16,
          gain: 0.072 * vol,
          attack: 0.01,
          filterType: 'lowpass',
          filterFreq: 1400,
          reverbSend: 0.15,
        });
        break;
      }

      case 'thorns': {
        const h = pitchMult * this.humanize(0.2);
        // Crisp metallic burst
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 480 * h,
          freqEnd: 190 * h,
          duration: 0.13,
          gain: 0.095 * vol,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: 1350,
          filterQ: 1.6,
          reverbSend: 0.18,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 940 * h,
          freqEnd: 510 * h,
          duration: 0.1,
          gain: 0.048 * vol,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 2600,
          reverbSend: 0.2,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.1,
          gain: 0.078 * vol,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: 1900,
          filterEndFreq: 980,
          filterQ: 1.6,
        });
        break;
      }

      case 'swarm': {
        const h = pitchMult * this.humanize(0.18);
        // Fluttering soft dark wings + moody harmonic shimmer
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.13,
          gain: 0.078 * vol,
          attack: 0.012,
          filterType: 'bandpass',
          filterFreq: 1150 * h,
          filterEndFreq: 680 * h,
          filterQ: 1.8,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.14,
          gain: 0.068 * vol,
          attack: 0.012,
          delay: 0.075,
          filterType: 'bandpass',
          filterFreq: 1050 * h,
          filterEndFreq: 620 * h,
          filterQ: 1.8,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 220 * h,
          freqEnd: 165 * h,
          duration: 0.26,
          gain: 0.068 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 1100,
          reverbSend: 0.3,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 329.63 * h,
          freqEnd: 246.94 * h,
          duration: 0.24,
          gain: 0.042 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 1400,
          reverbSend: 0.32,
        });
        break;
      }

      case 'summon': {
        // Mystical dark fifth (D3 + A3) + delicate bell sparkle
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 146.83 * pitchMult,
          freqEnd: 148.0 * pitchMult,
          duration: 0.36,
          gain: 0.095 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 980,
          reverbSend: 0.45,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 220.0 * pitchMult,
          freqEnd: 222.0 * pitchMult,
          duration: 0.34,
          gain: 0.072 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 1150,
          reverbSend: 0.45,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 587.33 * pitchMult,
          duration: 0.22,
          gain: 0.048 * vol,
          attack: 0.006,
          delay: 0.045,
          filterType: 'lowpass',
          filterFreq: 3000,
          reverbSend: 0.5,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 880.0 * pitchMult,
          duration: 0.24,
          gain: 0.038 * vol,
          attack: 0.006,
          delay: 0.095,
          filterType: 'lowpass',
          filterFreq: 3200,
          reverbSend: 0.52,
        });
        break;
      }

      case 'corpseBlast': {
        const h = pitchMult * this.humanize(0.15);
        // Deep satisfying arcane detonation (warm sub + filtered crack)
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 145 * h,
          freqEnd: 40 * h,
          duration: 0.32,
          gain: 0.175 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 360,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.24,
          gain: 0.135 * vol,
          attack: 0.006,
          filterType: 'bandpass',
          filterFreq: 900,
          filterEndFreq: 260,
          filterQ: 1.0,
          reverbSend: 0.24,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 220 * h,
          freqEnd: 78 * h,
          duration: 0.24,
          gain: 0.088 * vol,
          attack: 0.007,
          filterType: 'lowpass',
          filterFreq: 900,
          reverbSend: 0.28,
        });
        break;
      }

      // --- ENEMIES & BOSSES ---
      case 'spit': {
        const h = pitchMult * this.humanize(0.25);
        // Soft wet bubble pop
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 240 * h,
          freqEnd: 465 * h,
          duration: 0.068,
          gain: 0.07 * vol,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 1650,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.055,
          gain: 0.052 * vol,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: 1400 * h,
          filterEndFreq: 860 * h,
          filterQ: 2.2,
        });
        break;
      }

      case 'toadBlast': {
        const h = pitchMult * this.humanize(0.18);
        // Juicy bassy pop + warm fizz
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 165 * h,
          freqEnd: 44 * h,
          duration: 0.26,
          gain: 0.165 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 460,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 340 * h,
          freqEnd: 108 * h,
          duration: 0.14,
          gain: 0.088 * vol,
          attack: 0.006,
          filterType: 'lowpass',
          filterFreq: 1100,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.24,
          gain: 0.11 * vol,
          attack: 0.008,
          filterType: 'bandpass',
          filterFreq: 1200,
          filterEndFreq: 420,
          filterQ: 1.1,
          reverbSend: 0.2,
        });
        break;
      }

      case 'wraithPhase': {
        // Ethereal ghostly breath sweep + soft sine glide
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.26,
          gain: 0.075 * vol,
          attack: 0.014,
          filterType: 'bandpass',
          filterFreq: 1800 * pitchMult,
          filterEndFreq: 740 * pitchMult,
          filterQ: 2.2,
          reverbSend: 0.46,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 620 * pitchMult,
          freqEnd: 293.66 * pitchMult,
          duration: 0.28,
          gain: 0.072 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 2000,
          reverbSend: 0.5,
        });
        break;
      }

      case 'cultChant': {
        // Atmospheric low hooded choir fifth (D3 + A3 filtered saw/triangle)
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 146.83 * pitchMult,
          freqEnd: 138.59 * pitchMult,
          duration: 0.48,
          gain: 0.105 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 620,
          filterQ: 1.4,
          reverbSend: 0.48,
        });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 220.0 * pitchMult,
          freqEnd: 207.65 * pitchMult,
          duration: 0.46,
          gain: 0.055 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 640,
          filterQ: 1.5,
          detuneCents: -6,
          reverbSend: 0.5,
        });
        break;
      }

      case 'boss': {
        // Ominous gothic cathedral brass horn + deep rolling sub rumble
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 73.42 * pitchMult,
          freqEnd: 65.41 * pitchMult,
          duration: 0.72,
          gain: 0.125 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 580,
          filterEndFreq: 340,
          filterQ: 1.3,
          reverbSend: 0.5,
        });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 110.0 * pitchMult,
          freqEnd: 98.0 * pitchMult,
          duration: 0.68,
          gain: 0.075 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 640,
          filterEndFreq: 360,
          filterQ: 1.2,
          detuneCents: 7,
          reverbSend: 0.52,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 68 * pitchMult,
          freqEnd: 38 * pitchMult,
          duration: 0.65,
          gain: 0.16 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 220,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.46,
          gain: 0.09 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 280,
          reverbSend: 0.3,
        });
        break;
      }

      case 'bellToll': {
        // Authentic bronze cathedral bell with classic partial ratios: 1.0, 2.0, 2.4, 3.0, 4.2
        const root = 196.0 * pitchMult;
        const partials: ReadonlyArray<readonly [number, number, number]> = [
          [1.0, 1.2, 0.135],
          [2.0, 0.92, 0.075],
          [2.4, 0.74, 0.062],
          [3.0, 0.54, 0.04],
          [4.2, 0.34, 0.024],
        ];
        for (const [ratio, dur, amp] of partials) {
          this.playTone(ctx, {
            type: 'sine',
            freqStart: root * ratio,
            freqEnd: root * ratio * 0.996,
            duration: dur,
            gain: amp * vol,
            attack: 0.005,
            filterType: 'lowpass',
            filterFreq: 3200,
            reverbSend: 0.62,
          });
        }
        // Metallic bronze clapper strike transient
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: root * 4.8,
          freqEnd: root * 3.1,
          duration: 0.045,
          gain: 0.042 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 2100,
          filterQ: 2.0,
          reverbSend: 0.4,
        });
        this.playNoise(ctx, {
          color: 'white',
          duration: 0.036,
          gain: 0.042 * vol,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 2400,
          filterQ: 2.4,
          reverbSend: 0.35,
        });
        break;
      }

      case 'stagCharge': {
        // Thunderous deep hoof/earth rumble + resonant dark hunting horn
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 90 * pitchMult,
          freqEnd: 36 * pitchMult,
          duration: 0.42,
          gain: 0.175 * vol,
          attack: 0.008,
          filterType: 'lowpass',
          filterFreq: 260,
        });
        this.playNoise(ctx, {
          color: 'pink',
          duration: 0.38,
          gain: 0.135 * vol,
          attack: 0.012,
          filterType: 'lowpass',
          filterFreq: 390,
          filterEndFreq: 180,
          reverbSend: 0.2,
        });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 146.83 * pitchMult,
          freqEnd: 110.0 * pitchMult,
          duration: 0.46,
          gain: 0.092 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 780,
          filterEndFreq: 420,
          filterQ: 1.5,
          reverbSend: 0.42,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 220.0 * pitchMult,
          freqEnd: 164.81 * pitchMult,
          duration: 0.4,
          gain: 0.058 * vol,
          attack: 0.014,
          filterType: 'lowpass',
          filterFreq: 900,
          reverbSend: 0.42,
        });
        break;
      }
    }
  }

  private playAmbientPad(ctx: AudioContext, rootHz: number, fifthHz: number): void {
    // Slowly breathing D-minor pad bed (1.2s attack, 2.0s release, ultra-warm lowpass)
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: rootHz,
      freqEnd: rootHz * 1.003,
      duration: 3.2,
      gain: 0.026,
      attack: 1.2,
      filterType: 'lowpass',
      filterFreq: 240,
      reverbSend: 0.25,
      bus: 'ambient',
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: fifthHz,
      freqEnd: fifthHz * 0.997,
      duration: 3.2,
      gain: 0.018,
      attack: 1.2,
      filterType: 'lowpass',
      filterFreq: 300,
      reverbSend: 0.28,
      bus: 'ambient',
    });
  }

  private playAmbientHarpNote(ctx: AudioContext, freqHz: number): void {
    // Gentle cathedral harp/bell pluck with soft lowpass & spacious room tail
    const velocity = 0.85 + Math.random() * 0.3;
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: freqHz,
      duration: 1.35,
      gain: 0.022 * velocity,
      attack: 0.024,
      filterType: 'lowpass',
      filterFreq: 1350,
      reverbSend: 0.58,
      bus: 'ambient',
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: freqHz * 2,
      duration: 0.75,
      gain: 0.007 * velocity,
      attack: 0.018,
      filterType: 'lowpass',
      filterFreq: 1800,
      reverbSend: 0.55,
      bus: 'ambient',
    });
  }

  private playTone(ctx: AudioContext, p: ToneParams): void {
    const targetBus = p.bus === 'ambient' ? this.ambientGain : this.masterGain;
    if (!targetBus) return;

    const startTime = ctx.currentTime + (p.delay ?? 0);
    const duration = Math.max(0.02, p.duration);
    const attack = Math.min(Math.max(0.004, p.attack ?? 0.006), duration * 0.48);
    const safeGain = Math.max(0.0002, Math.min(0.65, p.gain));
    const maxFilterHz = Math.min(18000, ctx.sampleRate * 0.45);

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gainNode = ctx.createGain();

    osc.type = p.type;
    const fStart = Math.max(24, p.freqStart);
    const fEnd = Math.max(24, p.freqEnd ?? p.freqStart);
    osc.frequency.setValueAtTime(fStart, startTime);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(fEnd, startTime + duration);
    }
    if (p.detuneCents !== undefined) {
      osc.detune.setValueAtTime(p.detuneCents, startTime);
    }

    // Every tone is routed through a warm BiquadFilterNode (never raw unfiltered osc)
    filter.type = p.filterType ?? 'lowpass';
    const defaultCutoff = p.type === 'sawtooth' || p.type === 'square' ? 1400 : 2800;
    const cutoffStart = Math.max(60, Math.min(maxFilterHz, p.filterFreq ?? defaultCutoff));
    filter.frequency.setValueAtTime(cutoffStart, startTime);
    if (p.filterEndFreq !== undefined) {
      const cutoffEnd = Math.max(60, Math.min(maxFilterHz, p.filterEndFreq));
      filter.frequency.exponentialRampToValueAtTime(cutoffEnd, startTime + duration);
    }
    filter.Q.setValueAtTime(p.filterQ ?? 0.85, startTime);

    // Click-free envelope
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.linearRampToValueAtTime(safeGain, startTime + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(targetBus);

    const reverbTarget = p.bus === 'ambient' ? this.ambientReverbGate : this.reverbInput;
    let sendNode: GainNode | null = null;
    if (p.reverbSend && p.reverbSend > 0 && reverbTarget) {
      sendNode = ctx.createGain();
      sendNode.gain.setValueAtTime(p.reverbSend, startTime);
      gainNode.connect(sendNode);
      sendNode.connect(reverbTarget);
    }

    const trackVoice = p.bus !== 'ambient';
    if (trackVoice) {
      this.activeVoices++;
    }

    osc.onended = () => {
      if (trackVoice) {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      }
      osc.disconnect();
      filter.disconnect();
      gainNode.disconnect();
      if (sendNode) {
        sendNode.disconnect();
      }
    };

    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private playNoise(ctx: AudioContext, p: NoiseParams): void {
    const targetBus = p.bus === 'ambient' ? this.ambientGain : this.masterGain;
    const buffer = p.color === 'white' ? this.whiteNoiseBuffer : this.pinkNoiseBuffer;
    if (!targetBus || !buffer) return;

    const startTime = ctx.currentTime + (p.delay ?? 0);
    const duration = Math.max(0.018, p.duration);
    const attack = Math.min(Math.max(0.004, p.attack ?? 0.006), duration * 0.45);
    const safeGain = Math.max(0.0002, Math.min(0.65, p.gain));
    const maxFilterHz = Math.min(18000, ctx.sampleRate * 0.45);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = p.filterType ?? 'bandpass';
    const cutoffStart = Math.max(60, Math.min(maxFilterHz, p.filterFreq ?? 1200));
    filter.frequency.setValueAtTime(cutoffStart, startTime);
    if (p.filterEndFreq !== undefined) {
      const cutoffEnd = Math.max(60, Math.min(maxFilterHz, p.filterEndFreq));
      filter.frequency.exponentialRampToValueAtTime(cutoffEnd, startTime + duration);
    }
    filter.Q.setValueAtTime(p.filterQ ?? 1.0, startTime);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.linearRampToValueAtTime(safeGain, startTime + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(targetBus);

    const reverbTarget = p.bus === 'ambient' ? this.ambientReverbGate : this.reverbInput;
    let sendNode: GainNode | null = null;
    if (p.reverbSend && p.reverbSend > 0 && reverbTarget) {
      sendNode = ctx.createGain();
      sendNode.gain.setValueAtTime(p.reverbSend, startTime);
      gainNode.connect(sendNode);
      sendNode.connect(reverbTarget);
    }

    const trackVoice = p.bus !== 'ambient';
    if (trackVoice) {
      this.activeVoices++;
    }

    src.onended = () => {
      if (trackVoice) {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      }
      src.disconnect();
      filter.disconnect();
      gainNode.disconnect();
      if (sendNode) {
        sendNode.disconnect();
      }
    };

    const playDur = duration + 0.015;
    if (playDur < buffer.duration - 0.04) {
      const offset = Math.random() * (buffer.duration - playDur - 0.02);
      src.start(startTime, offset, playDur);
    } else {
      src.loop = true;
      src.start(startTime);
      src.stop(startTime + playDur);
    }
  }
}

export const soundFX = new SoundFXManager();
