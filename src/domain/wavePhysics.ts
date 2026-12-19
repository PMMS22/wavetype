import type { FishRarity } from '../types';
import { FISH_RARITY_CONFIG } from './fishCatalog';
import { clamp } from './math';

export const WAVE_FLOOR = 0.15;
export const WAVE_MAX = 1.0;
export const WAVE_BASE_CLIMB_PER_SEC = 0.028;
export const WAVE_MAX_CLIMB_PER_SEC = 0.12;
export const WAVE_CLIMB_TIME_CONSTANT_SEC = 100;
export const WAVE_CLIMB_WORD_EQUIV_SEC = 1.25;
export const WAVE_CHAR_RECEDE = 0.014;
export const WAVE_WORD_COMPLETE_DIP = 0.045;
export const WAVE_MISTAKE_SURGE = 0.075;

export interface WavePhysics {
  getLevel(): number;
  getDanger(): number;
  isSubmerged(): boolean;
  tick(dtMs: number, elapsedMs: number, wordsCompleted?: number): void;
  onCorrectChar(): void;
  onWordComplete(): void;
  onFishCatch(rarity: FishRarity): void;
  onMistake(): void;
  reset(): void;
}

function computeClimbRatePerSec(elapsedMs: number, wordsCompleted: number): number {
  const elapsedSec = Math.max(0, elapsedMs / 1000);
  const completedCount = Math.max(0, wordsCompleted);
  const driveSec = elapsedSec + completedCount * WAVE_CLIMB_WORD_EQUIV_SEC;
  const span = WAVE_MAX_CLIMB_PER_SEC - WAVE_BASE_CLIMB_PER_SEC;
  return WAVE_BASE_CLIMB_PER_SEC + span * (1 - Math.exp(-driveSec / WAVE_CLIMB_TIME_CONSTANT_SEC));
}

export function createWavePhysics(): WavePhysics {
  let level = WAVE_FLOOR;

  return {
    getLevel: () => level,
    getDanger: () => clamp((level - WAVE_FLOOR) / (WAVE_MAX - WAVE_FLOOR), 0, 1),
    isSubmerged: () => level >= WAVE_MAX,
    tick(dtMs: number, elapsedMs: number, wordsCompleted = 0): void {
      if (dtMs <= 0) return;
      const dtSec = dtMs / 1000;
      const climbRate = computeClimbRatePerSec(elapsedMs, wordsCompleted);
      level = clamp(level + climbRate * dtSec, WAVE_FLOOR, WAVE_MAX);
    },
    onCorrectChar(): void {
      level = clamp(level - WAVE_CHAR_RECEDE, WAVE_FLOOR, WAVE_MAX);
    },
    onWordComplete(): void {
      level = clamp(level - WAVE_WORD_COMPLETE_DIP, WAVE_FLOOR, WAVE_MAX);
    },
    onFishCatch(rarity: FishRarity): void {
      const dip = FISH_RARITY_CONFIG[rarity].waveDip;
      level = clamp(level - dip, WAVE_FLOOR, WAVE_MAX);
    },
    onMistake(): void {
      level = clamp(level + WAVE_MISTAKE_SURGE, WAVE_FLOOR, WAVE_MAX);
    },
    reset(): void {
      level = WAVE_FLOOR;
    },
  };
}
