import type {
  AccentMode,
  FishDirection,
  FishPhase,
  FishRarity,
  FishRenderState,
  FishSpeciesId,
  RandomAdapter,
} from '../types';
import { FISH_RARITIES, FISH_RARITY_CONFIG, getSpeciesByRarity } from './fishCatalog';
import { clamp } from './math';
import { charsMatch } from './orthography';
import type { WordBank } from './wordBank';
import type { WordTarget, WordTargetInputResult } from './wordTarget';

export const FIRST_FISH_SPAWN_MIN_MS = 4000;
export const FIRST_FISH_SPAWN_MAX_MS = 6000;
export const FISH_COOLDOWN_MIN_MS = 6000;
export const FISH_COOLDOWN_MAX_MS = 11000;
export const FISH_LOCKED_SPEED_MULTIPLIER = 0.7;
export const FISH_FLEE_DURATION_MS = 850;
export const FISH_RARITY_TIME_HORIZON_MS = 90_000;
export const FISH_RARITY_WORDS_HORIZON = 45;

const FISH_ENTRY_X_LEFT = -0.06;
const FISH_EXIT_X_RIGHT = 1.08;
const FISH_ENTRY_X_RIGHT = 1.06;
const FISH_EXIT_X_LEFT = -0.08;
const FISH_SPAN_X = FISH_EXIT_X_RIGHT - FISH_ENTRY_X_LEFT; // 1.14

export interface FishSnapshot {
  readonly id: string;
  readonly speciesId: FishSpeciesId;
  readonly rarity: FishRarity;
  readonly word: string;
  readonly cursorIndex: number;
  readonly xNorm: number;
  readonly depthNorm: number;
  readonly direction: FishDirection;
  readonly isLocked: boolean;
  readonly phase: FishPhase;
}

export interface FishSpawnProgress {
  readonly elapsedMs: number;
  readonly wordsCompleted: number;
  readonly accentMode: AccentMode;
}

export type FishTickEvent =
  | {
      type: 'spawned';
      speciesId: FishSpeciesId;
      rarity: FishRarity;
      word: string;
    }
  | {
      type: 'escaped';
      speciesId: FishSpeciesId;
      rarity: FishRarity;
    };

export interface FishTarget extends WordTarget {
  readonly kind: 'fish';
  readonly speciesId: FishSpeciesId;
  readonly rarity: FishRarity;
}

export interface FishSpawner {
  getSnapshot(): FishSnapshot | null;
  getRenderState(): FishRenderState | null;
  getTarget(): FishTarget | null;
  setLocked(locked: boolean): void;
  markCaught(): void;
  spook(): void;
  tick(dtMs: number, progress: FishSpawnProgress): FishTickEvent | null;
  reset(): void;
}

export function computeFishRarityWeights(normalizedProgress: number): number[] {
  const p = clamp(normalizedProgress, 0, 1);
  return FISH_RARITIES.map((rarity) => {
    const cfg = FISH_RARITY_CONFIG[rarity];
    return cfg.startWeight + (cfg.endWeight - cfg.startWeight) * p;
  });
}

function selectRarity(progress: FishSpawnProgress, roll: number): FishRarity {
  if (progress.accentMode === 'relaxed') {
    return 'common';
  }
  const normalized = Math.max(
    clamp(progress.elapsedMs / FISH_RARITY_TIME_HORIZON_MS, 0, 1),
    clamp(progress.wordsCompleted / FISH_RARITY_WORDS_HORIZON, 0, 1),
  );
  const weights = computeFishRarityWeights(normalized);
  const clampedRoll = clamp(roll, 0, 0.999999999);
  let cumulative = 0;
  for (let i = 0; i < FISH_RARITIES.length; i++) {
    cumulative += weights[i];
    if (clampedRoll < cumulative) {
      return FISH_RARITIES[i];
    }
  }
  return 'common';
}

function randomBetween(random: RandomAdapter, min: number, max: number): number {
  return min + clamp(random.next(), 0, 0.999999999) * (max - min);
}

interface ActiveFishState {
  id: string;
  speciesId: FishSpeciesId;
  rarity: FishRarity;
  word: string;
  cursorIndex: number;
  xNorm: number;
  depthNorm: number;
  direction: FishDirection;
  speedNormPerMs: number;
  isLocked: boolean;
  phase: FishPhase;
}

/**
 * Manages at most one active swimming Fish target.
 * Lazily schedules the first spawn delay inside tick() so random.next() is never
 * called during engine construction or reset(), preserving deterministic v1 Word Stream tests.
 */
export function createFishSpawner(random: RandomAdapter, wordBank: WordBank): FishSpawner {
  let fishSeq = 0;
  let activeFish: ActiveFishState | null = null;
  let cooldownRemainingMs: number | null = null;

  const scheduleCooldown = (isFirst: boolean): void => {
    cooldownRemainingMs = isFirst
      ? randomBetween(random, FIRST_FISH_SPAWN_MIN_MS, FIRST_FISH_SPAWN_MAX_MS)
      : randomBetween(random, FISH_COOLDOWN_MIN_MS, FISH_COOLDOWN_MAX_MS);
  };

  const spawnFish = (progress: FishSpawnProgress): ActiveFishState => {
    fishSeq++;
    const rarity = selectRarity(progress, random.next());
    const speciesList = getSpeciesByRarity(rarity);
    const speciesIdx = Math.floor(clamp(random.next(), 0, 0.999999999) * speciesList.length);
    const species = speciesList[speciesIdx];
    const word = wordBank.nextFishWord(rarity);
    const cfg = FISH_RARITY_CONFIG[rarity];
    const crossDurationMs = randomBetween(random, cfg.crossDurationMinMs, cfg.crossDurationMaxMs);
    const direction: FishDirection = random.next() < 0.5 ? 1 : -1;
    const depthNorm = randomBetween(random, 0.22, 0.72);

    return {
      id: `fish-${fishSeq}`,
      speciesId: species.id,
      rarity,
      word,
      cursorIndex: 0,
      xNorm: direction === 1 ? FISH_ENTRY_X_LEFT : FISH_ENTRY_X_RIGHT,
      depthNorm,
      direction,
      speedNormPerMs: FISH_SPAN_X / crossDurationMs,
      isLocked: false,
      phase: 'swimming',
    };
  };

  const clearFishAndCooldown = (): void => {
    activeFish = null;
    scheduleCooldown(false);
  };

  const fishTarget: FishTarget = {
    kind: 'fish',
    get id() {
      return activeFish?.id ?? '';
    },
    get speciesId() {
      return activeFish?.speciesId ?? 'sardina';
    },
    get rarity() {
      return activeFish?.rarity ?? 'common';
    },
    get word() {
      return activeFish?.word ?? '';
    },
    get cursorIndex() {
      return activeFish?.cursorIndex ?? 0;
    },
    get isAtWordEnd() {
      return activeFish ? activeFish.cursorIndex >= activeFish.word.length : false;
    },
    get expectedChar() {
      if (!activeFish) return '';
      return activeFish.word[activeFish.cursorIndex] ?? '';
    },
    get hadMistake() {
      return false;
    },
    get fishRarity() {
      return activeFish?.rarity;
    },
    handleInput(input: string, accentMode: AccentMode): WordTargetInputResult {
      if (activeFish?.phase !== 'swimming') {
        return { kind: 'ignored' };
      }

      const expected = activeFish.word[activeFish.cursorIndex];
      if (!expected) {
        return { kind: 'ignored' };
      }

      if (charsMatch(expected, input, accentMode)) {
        activeFish.cursorIndex++;
        if (activeFish.cursorIndex >= activeFish.word.length) {
          return { kind: 'wordComplete', word: activeFish.word, flawless: true };
        }
        return { kind: 'charMatch' };
      }

      // Wrong keystroke on a locked Fish spooks it immediately with zero Mistake penalty
      return { kind: 'fishSpooked' };
    },
  };

  const isOutOfBounds = (fish: ActiveFishState): boolean =>
    fish.direction === 1 ? fish.xNorm >= FISH_EXIT_X_RIGHT : fish.xNorm <= FISH_EXIT_X_LEFT;

  return {
    getSnapshot(): FishSnapshot | null {
      if (!activeFish) return null;
      return {
        id: activeFish.id,
        speciesId: activeFish.speciesId,
        rarity: activeFish.rarity,
        word: activeFish.word,
        cursorIndex: activeFish.cursorIndex,
        xNorm: activeFish.xNorm,
        depthNorm: activeFish.depthNorm,
        direction: activeFish.direction,
        isLocked: activeFish.isLocked,
        phase: activeFish.phase,
      };
    },
    getRenderState(): FishRenderState | null {
      if (!activeFish) return null;
      return {
        id: activeFish.id,
        speciesId: activeFish.speciesId,
        rarity: activeFish.rarity,
        xNorm: activeFish.xNorm,
        depthNorm: activeFish.depthNorm,
        direction: activeFish.direction,
        isLocked: activeFish.isLocked,
        phase: activeFish.phase,
      };
    },
    getTarget(): FishTarget | null {
      if (activeFish?.phase !== 'swimming') {
        return null;
      }
      return fishTarget;
    },
    setLocked(locked: boolean): void {
      if (activeFish?.phase !== 'swimming') return;
      activeFish.isLocked = locked;
      if (!locked) {
        activeFish.cursorIndex = 0;
      }
    },
    markCaught(): void {
      if (!activeFish) return;
      clearFishAndCooldown();
    },
    spook(): void {
      if (!activeFish) return;
      activeFish.isLocked = false;
      activeFish.cursorIndex = 0;
      activeFish.phase = 'fleeing';
      activeFish.speedNormPerMs = FISH_SPAN_X / FISH_FLEE_DURATION_MS;
    },
    tick(dtMs: number, progress: FishSpawnProgress): FishTickEvent | null {
      if (dtMs <= 0) return null;

      if (!activeFish) {
        if (cooldownRemainingMs === null) {
          scheduleCooldown(true);
        }
        cooldownRemainingMs = (cooldownRemainingMs ?? 0) - dtMs;
        if (cooldownRemainingMs <= 0) {
          activeFish = spawnFish(progress);
          cooldownRemainingMs = null;
          return {
            type: 'spawned',
            speciesId: activeFish.speciesId,
            rarity: activeFish.rarity,
            word: activeFish.word,
          };
        }
        return null;
      }

      const speedMult =
        activeFish.phase === 'swimming' && activeFish.isLocked ? FISH_LOCKED_SPEED_MULTIPLIER : 1;
      activeFish.xNorm += activeFish.direction * activeFish.speedNormPerMs * speedMult * dtMs;

      if (isOutOfBounds(activeFish)) {
        const escaped = activeFish;
        clearFishAndCooldown();
        if (escaped.phase === 'swimming') {
          return {
            type: 'escaped',
            speciesId: escaped.speciesId,
            rarity: escaped.rarity,
          };
        }
      }

      return null;
    },
    reset(): void {
      activeFish = null;
      cooldownRemainingMs = null;
    },
  };
}
