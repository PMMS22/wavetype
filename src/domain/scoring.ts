import type { AccentMode, StorageAdapter } from '../types';

export const STREAK_MULTIPLIER_STEP = 0.1;
export const MAX_STREAK_BONUS_STEPS = 20; // caps multiplier at 3.0x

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
  readonly correctKeys: number;
  readonly totalGameKeys: number;
}

export interface Scoring {
  getSnapshot(elapsedMs: number): ScoringSnapshot;
  onCorrectChar(): void;
  onWordComplete(word: string, flawless: boolean): void;
  onMistake(): void;
  onRunEnded(accentMode: AccentMode, elapsedMs: number): void;
  reset(accentMode: AccentMode): void;
}

function highScoreKey(mode: AccentMode): string {
  return `${HIGH_SCORE_KEY_PREFIX}${mode}`;
}

function readHighScore(storage: StorageAdapter | undefined, mode: AccentMode): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(highScoreKey(mode));
    if (raw === null) return 0;
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return 0;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(
  storage: StorageAdapter | undefined,
  mode: AccentMode,
  value: number,
): void {
  if (!storage) return;
  try {
    storage.setItem(highScoreKey(mode), String(value));
  } catch {
    // Degrade gracefully when storage is unavailable
  }
}

export function getMultiplier(streak: number): number {
  const steps = Math.min(Math.max(0, streak), MAX_STREAK_BONUS_STEPS);
  return 1 + steps * STREAK_MULTIPLIER_STEP;
}

export function computeWpm(correctChars: number, elapsedMs: number): number {
  if (correctChars <= 0 || elapsedMs <= 0) return 0;
  const elapsedMinutes = elapsedMs / 60_000;
  const raw = correctChars / 5 / elapsedMinutes;
  return Number.isFinite(raw) ? Math.round(raw) : 0;
}

export function computeAccuracy(correctKeys: number, totalGameKeys: number): number {
  if (totalGameKeys <= 0) return 0;
  return Math.round((correctKeys / totalGameKeys) * 100);
}

export function createScoring(
  storage?: StorageAdapter,
  initialMode: AccentMode = 'strict',
): Scoring {
  let score = 0;
  let streak = 0;
  let maxStreak = 0;
  let correctChars = 0;
  let correctKeys = 0;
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
        accuracy: computeAccuracy(correctKeys, totalGameKeys),
        correctChars,
        correctKeys,
        totalGameKeys,
      };
    },
    onCorrectChar(): void {
      correctChars++;
      correctKeys++;
      totalGameKeys++;
    },
    onWordComplete(word: string, flawless: boolean): void {
      correctChars++;
      correctKeys++;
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
    onMistake(): void {
      totalGameKeys++;
      streak = 0;
    },
    onRunEnded(accentMode: AccentMode, _elapsedMs: number): void {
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
      correctKeys = 0;
      totalGameKeys = 0;
      highScore = readHighScore(storage, accentMode);
      isNewHighScore = false;
    },
  };
}
