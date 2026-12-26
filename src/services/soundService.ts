/**
 * Synthesized Web Audio SFX & Built-in Upbeat Lounge Music Engine.
 * Works immediately out of the box with zero external audio assets required.
 * Includes automatic call ducking so background music never drowns out live voice.
 */

type SynthPatternId = 'midnight-groove' | 'amber-lounge' | 'emerald-rush' | 'violet-drift';

interface PatternDef {
  bpm: number;
  bass: number[]; // midi notes (0 = rest)
  chords: number[][]; // midi chord voicings per bar (4 beats)
  lead: number[]; // 16-step melody midi notes (0 = rest)
  wave: OscillatorType;
}

const PATTERNS: Record<SynthPatternId, PatternDef> = {
  'midnight-groove': {
    bpm: 112,
    bass: [45, 0, 45, 48, 43, 0, 43, 45, 41, 0, 41, 43, 40, 0, 43, 47],
    chords: [
      [57, 60, 64],
      [55, 59, 62],
      [53, 57, 60],
      [52, 55, 59],
    ],
    lead: [72, 0, 69, 0, 67, 69, 0, 72, 74, 0, 72, 0, 69, 0, 67, 64],
    wave: 'triangle',
  },
  'amber-lounge': {
    bpm: 98,
    bass: [50, 0, 50, 0, 48, 0, 48, 0, 46, 0, 46, 0, 45, 0, 48, 0],
    chords: [
      [62, 65, 69],
      [60, 64, 67],
      [58, 62, 65],
      [57, 60, 64],
    ],
    lead: [74, 0, 0, 72, 69, 0, 72, 0, 74, 77, 0, 74, 72, 0, 69, 0],
    wave: 'sine',
  },
  'emerald-rush': {
    bpm: 122,
    bass: [48, 48, 0, 55, 50, 50, 0, 57, 45, 45, 0, 52, 43, 43, 0, 50],
    chords: [
      [60, 64, 67],
      [62, 65, 69],
      [57, 60, 64],
      [55, 59, 62],
    ],
    lead: [76, 0, 74, 72, 0, 74, 76, 0, 79, 0, 76, 74, 72, 0, 67, 0],
    wave: 'triangle',
  },
  'violet-drift': {
    bpm: 106,
    bass: [40, 0, 40, 47, 43, 0, 43, 50, 45, 0, 45, 52, 47, 0, 45, 43],
    chords: [
      [52, 55, 59],
      [55, 59, 62],
      [57, 60, 64],
      [59, 62, 66],
    ],
    lead: [71, 0, 74, 0, 76, 0, 74, 71, 69, 0, 71, 0, 74, 0, 71, 0],
    wave: 'sine',
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private step = 0;
  private currentPattern: SynthPatternId | null = null;
  private volume = 0.45;
  private callDucked = false;

  private getEffectiveMusicGain(): number {
    const base = this.volume * 0.2;
    return Math.max(0.0001, this.callDucked ? base * 0.28 : base);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  setMusicVolume(vol: number): void {
    this.volume = Math.min(1, Math.max(0, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicGain(), this.ctx.currentTime, 0.05);
    }
  }

  /**
   * Automatically ducks background music volume during live voice/video calls
   * so teammate voices remain loud, clear, and lag-free.
   */
  setCallDucking(active: boolean): void {
    this.callDucked = active;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicGain(), this.ctx.currentTime, 0.08);
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainAmt: number,
    delay = 0,
    slideTo?: number
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const duckFactor = this.callDucked ? 0.55 : 1;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainAmt * duckFactor, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  sfxClick(): void {
    this.playTone(540, 0.055, 'triangle', 0.06, 0, 420);
  }

  sfxDiceRoll(): void {
    for (let i = 0; i < 4; i++) {
      this.playTone(260 + Math.random() * 240, 0.04, 'triangle', 0.045, i * 0.065, 190);
    }
  }

  sfxTokenStep(): void {
    this.playTone(480, 0.075, 'triangle', 0.075, 0, 660);
  }

  sfxCapture(): void {
    this.playTone(520, 0.12, 'sawtooth', 0.055, 0, 180);
    this.playTone(760, 0.14, 'triangle', 0.07, 0.09, 980);
  }

  sfxCardSnap(): void {
    this.playTone(680, 0.05, 'triangle', 0.055, 0, 290);
  }

  sfxChip(): void {
    this.playTone(1320, 0.06, 'sine', 0.045, 0, 1520);
    this.playTone(1680, 0.08, 'sine', 0.035, 0.035, 1820);
  }

  sfxOnuAlert(): void {
    this.playTone(660, 0.1, 'triangle', 0.09, 0);
    this.playTone(880, 0.14, 'triangle', 0.09, 0.1);
  }

  sfxPenalty(): void {
    this.playTone(260, 0.16, 'sawtooth', 0.055, 0, 160);
    this.playTone(200, 0.22, 'sawtooth', 0.05, 0.14, 120);
  }

  sfxTick(): void {
    this.playTone(900, 0.025, 'sine', 0.04);
  }

  sfxWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.28, 'triangle', 0.085, i * 0.09);
    });
  }

  sfxLose(): void {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, 0.24, 'triangle', 0.06, i * 0.1);
    });
  }

  startSynthMusic(patternId: SynthPatternId, volume: number): void {
    this.stopSynthMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.volume = volume;
    this.currentPattern = patternId;
    this.step = 0;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.setValueAtTime(this.getEffectiveMusicGain(), ctx.currentTime);
    this.musicGain.connect(ctx.destination);

    const def = PATTERNS[patternId];
    const stepMs = (60 / def.bpm / 2) * 1000;

    const playStep = () => {
      if (!this.ctx || !this.musicGain || !this.currentPattern) return;
      const now = this.ctx.currentTime;
      const s = this.step % 16;

      // Soft kick on 0, 4, 8, 12
      if (s % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
        g.gain.setValueAtTime(0.42, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.15);
      }

      // Warm bass line
      const bassNote = def.bass[s];
      if (bassNote > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(bassNote), now);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.22);
      }

      // Lightweight chord pad every 8 steps (reduced oscillator churn)
      if (s % 8 === 0) {
        const chordIdx = Math.floor(s / 4) % def.chords.length;
        def.chords[chordIdx].forEach((midi) => {
          if (!this.ctx || !this.musicGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(midiToFreq(midi), now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.06, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + (stepMs / 1000) * 7.2);
          osc.connect(g);
          g.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + (stepMs / 1000) * 7.5);
        });
      }

      // Gentle lead pluck (skipped on offbeats while voice call is active)
      const leadNote = def.lead[s];
      if (leadNote > 0 && (!this.callDucked || s % 2 === 0)) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = def.wave;
        osc.frequency.setValueAtTime(midiToFreq(leadNote), now);
        g.gain.setValueAtTime(0.095, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.2);
      }

      this.step += 1;
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, stepMs);
  }

  stopSynthMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain && this.ctx) {
      try {
        this.musicGain.disconnect();
      } catch {
        // ignore
      }
      this.musicGain = null;
    }
    this.currentPattern = null;
  }
}

export const soundEngine = new AudioEngine();
