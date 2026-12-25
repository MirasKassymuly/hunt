/**
 * Lightweight WebAudio procedural retro SFX synthesizer (ZzFX-inspired).
 * Features:
 * - Zero external audio files
 * - Polyphony / rate limiting so 50 simultaneous hits never clip audio
 * - Dynamic pitch shifting for kill streaks & XP gem chains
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

interface SfxOptions {
  pitchSemitones?: number;
  volume?: number;
}

import { userSettings } from '../state/Settings';

const MUTE_STORAGE_KEY = 'hunt_sfx_muted';

class SoundFXManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private activeVoices = 0;
  private readonly maxVoices = 12;
  private readonly lastPlayedAt = new Map<SfxName, number>();

  // Subtle dark-fantasy ambient bass pulse loop
  private ambientTimerId: number | null = null;
  private ambientStep = 0;
  private readonly ambientNotesHz = [73.42, 73.42, 87.31, 65.41, 73.42, 82.41, 65.41, 55.0]; // D2 minor crypt pulse

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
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
    if (!this.muted) {
      this.play('toggle', { pitchSemitones: 3 });
    }
    return this.muted;
  }

  public startAmbient(): void {
    if (this.ambientTimerId !== null || typeof window === 'undefined') return;
    this.ambientStep = 0;
    this.ambientTimerId = window.setInterval(() => {
      if (this.muted || !userSettings.current.ambientMusic) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const freq = this.ambientNotesHz[this.ambientStep % this.ambientNotesHz.length];
      this.ambientStep++;
      this.playAmbientPulse(ctx, freq);
    }, 640);
  }

  public stopAmbient(): void {
    if (this.ambientTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.ambientTimerId);
      this.ambientTimerId = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(name: SfxName, opts: SfxOptions = {}): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.activeVoices >= this.maxVoices) return;
    const nowMs = performance.now();
    const minGapMs =
      name === 'hit' || name === 'xp' || name === 'blade' || name === 'shieldBlock' ? 40 : 24;
    const last = this.lastPlayedAt.get(name) ?? 0;
    if (nowMs - last < minGapMs) return;
    this.lastPlayedAt.set(name, nowMs);

    const pitchMult = Math.pow(2, (opts.pitchSemitones ?? 0) / 12);
    const vol = opts.volume ?? 1;

    switch (name) {
      case 'bolt':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: (520 + (Math.random() - 0.5) * 60) * pitchMult,
          freqEnd: 190 * pitchMult,
          duration: 0.085,
          gain: 0.1 * vol,
        });
        break;

      case 'dash':
        this.playNoise(ctx, { duration: 0.14, gain: 0.13 * vol, highpass: 900 });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 220 * pitchMult,
          freqEnd: 520 * pitchMult,
          duration: 0.11,
          gain: 0.09 * vol,
        });
        break;

      case 'impact':
        this.playNoise(ctx, { duration: 0.055, gain: 0.07 * vol, highpass: 1400 });
        this.playTone(ctx, {
          type: 'square',
          freqStart: 240 * pitchMult,
          freqEnd: 95 * pitchMult,
          duration: 0.05,
          gain: 0.05 * vol,
        });
        break;

      case 'toggle':
        this.playTone(ctx, {
          type: 'square',
          freqStart: 420 * pitchMult,
          freqEnd: 640 * pitchMult,
          duration: 0.06,
          gain: 0.07 * vol,
        });
        break;

      case 'hit':
        this.playTone(ctx, {
          type: 'square',
          freqStart: 205 * pitchMult,
          freqEnd: 78 * pitchMult,
          duration: 0.06,
          gain: 0.085 * vol,
        });
        break;

      case 'crit':
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 640 * pitchMult,
          freqEnd: 260 * pitchMult,
          duration: 0.11,
          gain: 0.12 * vol,
        });
        this.playNoise(ctx, { duration: 0.08, gain: 0.08 * vol, highpass: 850 });
        break;

      case 'kill':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 175 * pitchMult,
          freqEnd: 52 * pitchMult,
          duration: 0.13,
          gain: 0.125 * vol,
        });
        break;

      case 'xp':
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 640 * pitchMult,
          freqEnd: 880 * pitchMult,
          duration: 0.07,
          gain: 0.08 * vol,
        });
        break;

      case 'coin':
        this.playTone(ctx, {
          type: 'square',
          freqStart: 980 * pitchMult,
          freqEnd: 1340 * pitchMult,
          duration: 0.08,
          gain: 0.075 * vol,
        });
        break;

      case 'hurt':
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 170,
          freqEnd: 56,
          duration: 0.2,
          gain: 0.16 * vol,
        });
        this.playNoise(ctx, { duration: 0.11, gain: 0.1 * vol, highpass: 500 });
        break;

      case 'levelup':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 440,
          freqEnd: 880,
          duration: 0.24,
          gain: 0.14 * vol,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 660,
          freqEnd: 1100,
          duration: 0.26,
          gain: 0.09 * vol,
        });
        break;

      case 'spit':
        this.playNoise(ctx, { duration: 0.09, gain: 0.09 * vol, highpass: 1200 });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 360 * pitchMult,
          freqEnd: 160 * pitchMult,
          duration: 0.1,
          gain: 0.08 * vol,
        });
        break;

      case 'boss':
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 110,
          freqEnd: 42,
          duration: 0.48,
          gain: 0.18 * vol,
        });
        this.playNoise(ctx, { duration: 0.3, gain: 0.09 * vol, highpass: 240 });
        break;

      case 'death':
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 240,
          freqEnd: 40,
          duration: 0.55,
          gain: 0.18 * vol,
        });
        break;

      case 'fireball':
        this.playNoise(ctx, { duration: 0.22, gain: 0.16 * vol, highpass: 220 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 150 * pitchMult,
          freqEnd: 42 * pitchMult,
          duration: 0.24,
          gain: 0.14 * vol,
        });
        break;

      case 'lightning':
        this.playNoise(ctx, { duration: 0.12, gain: 0.13 * vol, highpass: 1800 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 1150 * pitchMult,
          freqEnd: 320 * pitchMult,
          duration: 0.11,
          gain: 0.1 * vol,
        });
        break;

      case 'frost':
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 920 * pitchMult,
          freqEnd: 1480 * pitchMult,
          duration: 0.19,
          gain: 0.11 * vol,
        });
        this.playNoise(ctx, { duration: 0.15, gain: 0.08 * vol, highpass: 2200 });
        break;

      case 'blade':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 520 * pitchMult,
          freqEnd: 280 * pitchMult,
          duration: 0.055,
          gain: 0.065 * vol,
        });
        break;

      case 'cardPick':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 520,
          freqEnd: 940,
          duration: 0.13,
          gain: 0.12 * vol,
        });
        break;

      case 'nova':
        this.playNoise(ctx, { duration: 0.28, gain: 0.18 * vol, highpass: 300 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 420 * pitchMult,
          freqEnd: 58 * pitchMult,
          duration: 0.34,
          gain: 0.16 * vol,
        });
        break;

      case 'whirlwind':
        this.playNoise(ctx, { duration: 0.16, gain: 0.12 * vol, highpass: 1000 });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 320 * pitchMult,
          freqEnd: 620 * pitchMult,
          duration: 0.15,
          gain: 0.11 * vol,
        });
        break;

      case 'thorns':
        this.playTone(ctx, {
          type: 'square',
          freqStart: 340 * pitchMult,
          freqEnd: 120 * pitchMult,
          duration: 0.14,
          gain: 0.13 * vol,
        });
        this.playNoise(ctx, { duration: 0.1, gain: 0.1 * vol, highpass: 1400 });
        break;

      case 'bow':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 780 * pitchMult,
          freqEnd: 240 * pitchMult,
          duration: 0.065,
          gain: 0.11 * vol,
        });
        this.playNoise(ctx, { duration: 0.045, gain: 0.07 * vol, highpass: 1800 });
        break;

      case 'claw':
        this.playNoise(ctx, { duration: 0.075, gain: 0.11 * vol, highpass: 1500 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 460 * pitchMult,
          freqEnd: 160 * pitchMult,
          duration: 0.07,
          gain: 0.08 * vol,
        });
        break;

      case 'swarm':
        this.playNoise(ctx, { duration: 0.24, gain: 0.14 * vol, highpass: 700 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 280 * pitchMult,
          freqEnd: 140 * pitchMult,
          duration: 0.26,
          gain: 0.12 * vol,
        });
        break;

      case 'heal':
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 520 * pitchMult,
          freqEnd: 820 * pitchMult,
          duration: 0.11,
          gain: 0.08 * vol,
        });
        break;

      case 'summon':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 180 * pitchMult,
          freqEnd: 460 * pitchMult,
          duration: 0.18,
          gain: 0.12 * vol,
        });
        this.playNoise(ctx, { duration: 0.12, gain: 0.07 * vol, highpass: 900 });
        break;

      case 'flask':
        this.playNoise(ctx, { duration: 0.14, gain: 0.12 * vol, highpass: 2100 });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 720 * pitchMult,
          freqEnd: 260 * pitchMult,
          duration: 0.11,
          gain: 0.08 * vol,
        });
        break;

      case 'corpseBlast':
        this.playNoise(ctx, { duration: 0.25, gain: 0.17 * vol, highpass: 350 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 240 * pitchMult,
          freqEnd: 48 * pitchMult,
          duration: 0.3,
          gain: 0.16 * vol,
        });
        break;

      case 'bone':
        this.playTone(ctx, {
          type: 'square',
          freqStart: 320 * pitchMult,
          freqEnd: 135 * pitchMult,
          duration: 0.075,
          gain: 0.085 * vol,
        });
        this.playNoise(ctx, { duration: 0.04, gain: 0.055 * vol, highpass: 1900 });
        break;

      case 'flaskThrow':
        this.playNoise(ctx, { duration: 0.09, gain: 0.085 * vol, highpass: 1300 });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 340 * pitchMult,
          freqEnd: 560 * pitchMult,
          duration: 0.08,
          gain: 0.06 * vol,
        });
        break;

      case 'toadBlast':
        this.playNoise(ctx, { duration: 0.24, gain: 0.16 * vol, highpass: 260 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 220 * pitchMult,
          freqEnd: 46 * pitchMult,
          duration: 0.26,
          gain: 0.15 * vol,
        });
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 420 * pitchMult,
          freqEnd: 110 * pitchMult,
          duration: 0.12,
          gain: 0.09 * vol,
        });
        break;

      case 'shieldBlock':
        this.playTone(ctx, {
          type: 'square',
          freqStart: 880 * pitchMult,
          freqEnd: 520 * pitchMult,
          duration: 0.075,
          gain: 0.095 * vol,
        });
        this.playNoise(ctx, { duration: 0.05, gain: 0.08 * vol, highpass: 2000 });
        break;

      case 'wraithPhase':
        this.playNoise(ctx, { duration: 0.2, gain: 0.09 * vol, highpass: 1700 });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 760 * pitchMult,
          freqEnd: 310 * pitchMult,
          duration: 0.22,
          gain: 0.1 * vol,
        });
        break;

      case 'cultChant':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 146.8 * pitchMult,
          freqEnd: 130.8 * pitchMult,
          duration: 0.34,
          gain: 0.12 * vol,
        });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 220 * pitchMult,
          freqEnd: 196 * pitchMult,
          duration: 0.32,
          gain: 0.065 * vol,
        });
        break;

      case 'bellToll':
        this.playTone(ctx, {
          type: 'triangle',
          freqStart: 196 * pitchMult,
          freqEnd: 191 * pitchMult,
          duration: 0.68,
          gain: 0.17 * vol,
        });
        this.playTone(ctx, {
          type: 'sine',
          freqStart: 468 * pitchMult,
          freqEnd: 460 * pitchMult,
          duration: 0.52,
          gain: 0.085 * vol,
        });
        this.playNoise(ctx, { duration: 0.06, gain: 0.07 * vol, highpass: 2400 });
        break;

      case 'stagCharge':
        this.playNoise(ctx, { duration: 0.32, gain: 0.16 * vol, highpass: 300 });
        this.playTone(ctx, {
          type: 'sawtooth',
          freqStart: 138 * pitchMult,
          freqEnd: 62 * pitchMult,
          duration: 0.36,
          gain: 0.16 * vol,
        });
        this.playTone(ctx, {
          type: 'square',
          freqStart: 210 * pitchMult,
          freqEnd: 92 * pitchMult,
          duration: 0.24,
          gain: 0.08 * vol,
        });
        break;
    }
  }

  private playTone(
    ctx: AudioContext,
    p: {
      type: OscillatorType;
      freqStart: number;
      freqEnd: number;
      duration: number;
      gain: number;
    }
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = p.type;
    osc.frequency.setValueAtTime(Math.max(30, p.freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, p.freqEnd), now + p.duration);

    gainNode.gain.setValueAtTime(p.gain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + p.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    this.activeVoices++;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      osc.disconnect();
      gainNode.disconnect();
    };

    osc.start(now);
    osc.stop(now + p.duration + 0.01);
  }

  private playAmbientPulse(ctx: AudioContext, freq: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };

    osc.start(now);
    osc.stop(now + 0.58);
  }

  private playNoise(
    ctx: AudioContext,
    p: { duration: number; gain: number; highpass?: number }
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * p.duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = p.highpass ?? 600;

    const gainNode = ctx.createGain();
    const now = ctx.currentTime;
    gainNode.gain.setValueAtTime(p.gain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + p.duration);

    src.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      filter.disconnect();
      gainNode.disconnect();
    };

    src.start(now);
  }
}

export const soundFX = new SoundFXManager();
