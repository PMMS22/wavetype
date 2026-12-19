import type { AudioAdapter, FishRarity } from '../types';

type AudioContextConstructor = new () => AudioContext;

const MASTER_VOLUME = 0.85;
const NOISE_DURATION_SEC = 1;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const frameCount = Math.max(1, Math.floor(ctx.sampleRate * NOISE_DURATION_SEC));
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Zero-asset procedural Web Audio adapter synthesizing subtle water and
 * keystroke cues. Initializes AudioContext lazily on the first user gesture
 * and degrades gracefully when Web Audio is unavailable.
 */
export function createWebAudioAdapter(): AudioAdapter {
  let muted = false;
  let disposed = false;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let unavailable = false;
  let keystrokeCounter = 0;

  const syncMasterGain = (): void => {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const target = muted ? 0 : MASTER_VOLUME;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(target, now);
  };

  const ensureContext = (): AudioContext | null => {
    if (disposed || unavailable) {
      return null;
    }
    if (!ctx) {
      const Ctor = getAudioContextConstructor();
      if (!Ctor) {
        unavailable = true;
        return null;
      }
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime);
        masterGain.connect(ctx.destination);
      } catch {
        ctx = null;
        masterGain = null;
        unavailable = true;
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try {
        const result = ctx.resume();
        if (result && typeof result.catch === 'function') {
          result.catch(() => {});
        }
      } catch {
        // Ignore resume errors on restricted browsers
      }
    }
    return ctx;
  };

  const getNoiseBuffer = (audioCtx: AudioContext): AudioBuffer => {
    if (!noiseBuffer) {
      noiseBuffer = createNoiseBuffer(audioCtx);
    }
    return noiseBuffer;
  };

  const canPlay = (): { audioCtx: AudioContext; destination: GainNode } | null => {
    if (muted || disposed) return null;
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return null;
    return { audioCtx, destination: masterGain };
  };

  return {
    playKeystroke(): void {
      const target = canPlay();
      if (!target) return;
      const { audioCtx, destination } = target;
      const now = audioCtx.currentTime;

      // Subtle pitch alternation prevents ear fatigue during fast typing
      const pitchShift = ((keystrokeCounter++ % 5) - 2) * 18;
      const startFreq = 510 + pitchShift;

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.038);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      osc.connect(gain);
      gain.connect(destination);

      osc.start(now);
      osc.stop(now + 0.05);
    },

    playMistake(): void {
      const target = canPlay();
      if (!target) return;
      const { audioCtx, destination } = target;
      const now = audioCtx.currentTime;

      // Filtered water splash / surge burst
      const noise = audioCtx.createBufferSource();
      noise.buffer = getNoiseBuffer(audioCtx);

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.1;
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.19);

      const noiseGain = audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(destination);

      noise.start(now);
      noise.stop(now + 0.22);

      // Soft low muffled thump underneath the splash
      const thump = audioCtx.createOscillator();
      const thumpGain = audioCtx.createGain();

      thump.type = 'sine';
      thump.frequency.setValueAtTime(165, now);
      thump.frequency.exponentialRampToValueAtTime(72, now + 0.14);

      thumpGain.gain.setValueAtTime(0.0001, now);
      thumpGain.gain.linearRampToValueAtTime(0.08, now + 0.008);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

      thump.connect(thumpGain);
      thumpGain.connect(destination);

      thump.start(now);
      thump.stop(now + 0.16);
    },

    playWordComplete(): void {
      const target = canPlay();
      if (!target) return;
      const { audioCtx, destination } = target;
      const now = audioCtx.currentTime;

      // Primary water-droplet upward chime
      const drop = audioCtx.createOscillator();
      const dropGain = audioCtx.createGain();

      drop.type = 'sine';
      drop.frequency.setValueAtTime(430, now);
      drop.frequency.exponentialRampToValueAtTime(880, now + 0.11);

      dropGain.gain.setValueAtTime(0.0001, now);
      dropGain.gain.linearRampToValueAtTime(0.065, now + 0.01);
      dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      drop.connect(dropGain);
      dropGain.connect(destination);

      drop.start(now);
      drop.stop(now + 0.2);

      // Delicate harmonic shimmer
      const shimmer = audioCtx.createOscillator();
      const shimmerGain = audioCtx.createGain();

      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(645, now + 0.03);
      shimmer.frequency.exponentialRampToValueAtTime(1290, now + 0.14);

      shimmerGain.gain.setValueAtTime(0.0001, now + 0.03);
      shimmerGain.gain.linearRampToValueAtTime(0.025, now + 0.045);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      shimmer.connect(shimmerGain);
      shimmerGain.connect(destination);

      shimmer.start(now + 0.03);
      shimmer.stop(now + 0.24);
    },

    playDefeat(): void {
      const target = canPlay();
      if (!target) return;
      const { audioCtx, destination } = target;
      const now = audioCtx.currentTime;

      // Low-pass filtered underwater rush
      const noise = audioCtx.createBufferSource();
      noise.buffer = getNoiseBuffer(audioCtx);

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(780, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.72);

      const noiseGain = audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.12, now + 0.06);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(destination);

      noise.start(now);
      noise.stop(now + 0.82);

      // Gentle descending submersion tone
      const tone = audioCtx.createOscillator();
      const toneGain = audioCtx.createGain();

      tone.type = 'sine';
      tone.frequency.setValueAtTime(220, now);
      tone.frequency.exponentialRampToValueAtTime(64, now + 0.75);

      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(0.09, now + 0.05);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);

      tone.connect(toneGain);
      toneGain.connect(destination);

      tone.start(now);
      tone.stop(now + 0.85);
    },

    playFishCatch(rarity: FishRarity): void {
      const target = canPlay();
      if (!target) return;
      const { audioCtx, destination } = target;
      const now = audioCtx.currentTime;

      const notesByRarity: Readonly<Record<FishRarity, readonly number[]>> = {
        common: [523.25, 659.25],
        rare: [523.25, 659.25, 783.99],
        epic: [523.25, 659.25, 783.99, 1046.5],
        legendary: [523.25, 659.25, 783.99, 987.77, 1318.51],
      };

      const notes = notesByRarity[rarity];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.055;
        const duration = rarity === 'legendary' ? 0.34 : 0.22;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = rarity === 'legendary' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.015, start + duration);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.065, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      });
    },

    playFishFlee(): void {
      const target = canPlay();
      if (!target) return;
      const { audioCtx, destination } = target;
      const now = audioCtx.currentTime;

      // Soft descending water swoosh
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(now);
      osc.stop(now + 0.18);
    },

    setMuted(next: boolean): void {
      muted = next;
      syncMasterGain();
    },

    isMuted(): boolean {
      return muted;
    },

    unlock(): void {
      if (muted || disposed) return;
      ensureContext();
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (ctx) {
        try {
          const result = ctx.close();
          if (result && typeof result.catch === 'function') {
            result.catch(() => {});
          }
        } catch {
          // Ignore close errors during teardown
        }
      }
      ctx = null;
      masterGain = null;
      noiseBuffer = null;
    },
  };
}
