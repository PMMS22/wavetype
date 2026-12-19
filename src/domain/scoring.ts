import { readStorageItem, writeStorageItem } from '../adapters/browserStorage';
import type { AccentMode, FishRarity, StorageAdapter } from '../types';
import { FISH_RARITY_CONFIG } from './fishCatalog';

export const STREAK_MULTIPLIER_STEP = 0.1;
export const MAX_STREAK_BONUS_STEPS = 20; // caps multiplier at 3.0x
const MIN_WPM_ELAPSED_MS = 250;

const HIGH_SCORE_KEY_PREFIX = 'wavetype:highScore:';

export interface ScoringSnapshot {
  readonly score: number;
  readonly streak: number;
  readonly maxStreak: number;
  readonly multiplier: number;
  readonly highScore: number;
  readonly isNewHighScore: boolean;
  readonly wpm: number;
  readonly accuracy: number;
  readonly correctChars: number;
  readonly totalGameKeys: number;
}

export interface Scoring {
  getSnapshot(elapsedMs: number): ScoringSnapshot;
  onCorrectChar(): void;
  onWordComplete(word: string, flawless: boolean): void;
  onFishCatch(word: string, rarity: FishRarity): number;
  onMistake(): void;
  onRunEnded(accentMode: AccentMode): void;
  reset(accentMode: AccentMode): void;
}

function highScoreKey(mode: AccentMode): string {
  return `${HIGH_SCORE_KEY_PREFIX}${mode}`;
}

function readHighScore(storage: StorageAdapter | undefined, mode: AccentMode): number {
  const raw = readStorageItem(storage, highScoreKey(mode));
  if (raw === null) return 0;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 0;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function writeHighScore(
  storage: StorageAdapter | undefined,
  mode: AccentMode,
  value: number,
): void {
  writeStorageItem(storage, highScoreKey(mode), String(value));
}

export function getMultiplier(streak: number): number {
  const steps = Math.min(Math.max(0, streak), MAX_STREAK_BONUS_STEPS);
  return 1 + steps * STREAK_MULTIPLIER_STEP;
}

export function computeWpm(correctChars: number, elapsedMs: number): number {
  if (correctChars <= 0 || elapsedMs < MIN_WPM_ELAPSED_MS) return 0;
  const elapsedMinutes = elapsedMs / 60_000;
  const raw = correctChars / 5 / elapsedMinutes;
  return Number.isFinite(raw) ? Math.round(raw) : 0;
}

export function computeAccuracy(correctChars: number, totalGameKeys: number): number {
  if (totalGameKeys <= 0) return 0;
  return Math.round((correctChars / totalGameKeys) * 100);
}

export function createScoring(
  storage?: StorageAdapter,
  initialMode: AccentMode = 'strict',
): Scoring {
  let score = 0;
  let streak = 0;
  let maxStreak = 0;
  let correctChars = 0;
  let totalGameKeys = 0;
  let highScore = readHighScore(storage, initialMode);
  let isNewHighScore = false;

  return {
    getSnapshot(elapsedMs: number): ScoringSnapshot {
      return {
        score,
        streak,
        maxStreak,
        multiplier: getMultiplier(streak),
        highScore,
        isNewHighScore,
        wpm: computeWpm(correctChars, elapsedMs),
        accuracy: computeAccuracy(correctChars, totalGameKeys),
        correctChars,
        totalGameKeys,
      };
    },
    onCorrectChar(): void {
      correctChars++;
      totalGameKeys++;
    },
    onWordComplete(word: string, flawless: boolean): void {
      correctChars++;
      totalGameKeys++;

      const streakBeforeIncrement = flawless ? streak : 0;
      const multiplier = getMultiplier(streakBeforeIncrement);
      score += Math.round(10 * word.length * multiplier);

      if (flawless) {
        streak++;
        if (streak > maxStreak) {
          maxStreak = streak;
        }
      } else {
        streak = 0;
      }
    },
    onFishCatch(word: string, rarity: FishRarity): number {
      correctChars++;
      totalGameKeys++;

      const multiplier = getMultiplier(streak);
      const scorePerChar = FISH_RARITY_CONFIG[rarity].scorePerChar;
      const scoreAwarded = Math.round(scorePerChar * word.length * multiplier);
      score += scoreAwarded;

      streak++;
      if (streak > maxStreak) {
        maxStreak = streak;
      }

      return scoreAwarded;
    },
    onMistake(): void {
      totalGameKeys++;
      streak = 0;
    },
    onRunEnded(accentMode: AccentMode): void {
      const saved = readHighScore(storage, accentMode);
      if (score > saved) {
        highScore = score;
        isNewHighScore = true;
        writeHighScore(storage, accentMode, score);
      } else {
        highScore = saved;
        isNewHighScore = false;
      }
    },
    reset(accentMode: AccentMode): void {
      score = 0;
      streak = 0;
      maxStreak = 0;
      correctChars = 0;
      totalGameKeys = 0;
      highScore = readHighScore(storage, accentMode);
      isNewHighScore = false;
    },
  };
}
