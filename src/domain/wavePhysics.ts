export const WAVE_FLOOR = 0.15;
export const WAVE_MAX = 1.0;
export const WAVE_BASE_CLIMB_PER_SEC = 0.028;
export const WAVE_CLIMB_ACCEL_PER_SEC = 0.0006;
export const WAVE_CHAR_RECEDE = 0.014;
export const WAVE_WORD_COMPLETE_DIP = 0.045;
export const WAVE_MISTAKE_SURGE = 0.075;

export interface WavePhysics {
  getLevel(): number;
  getDanger(): number;
  isSubmerged(): boolean;
  tick(dtMs: number, elapsedMs: number): void;
  onCorrectChar(): void;
  onWordComplete(): void;
  onMistake(): void;
  reset(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createWavePhysics(): WavePhysics {
  let level = WAVE_FLOOR;

  return {
    getLevel: () => level,
    getDanger: () => clamp((level - WAVE_FLOOR) / (WAVE_MAX - WAVE_FLOOR), 0, 1),
    isSubmerged: () => level >= WAVE_MAX,
    tick(dtMs: number, elapsedMs: number): void {
      if (dtMs <= 0) return;
      const dtSec = dtMs / 1000;
      const elapsedSec = Math.max(0, elapsedMs / 1000);
      const climbRate = WAVE_BASE_CLIMB_PER_SEC + elapsedSec * WAVE_CLIMB_ACCEL_PER_SEC;
      level = clamp(level + climbRate * dtSec, WAVE_FLOOR, WAVE_MAX);
    },
    onCorrectChar(): void {
      level = clamp(level - WAVE_CHAR_RECEDE, WAVE_FLOOR, WAVE_MAX);
    },
    onWordComplete(): void {
      level = clamp(level - WAVE_WORD_COMPLETE_DIP, WAVE_FLOOR, WAVE_MAX);
    },
    onMistake(): void {
      level = clamp(level + WAVE_MISTAKE_SURGE, WAVE_FLOOR, WAVE_MAX);
    },
    reset(): void {
      level = WAVE_FLOOR;
    },
  };
}
