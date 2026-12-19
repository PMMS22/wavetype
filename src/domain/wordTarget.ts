import type { AccentMode, FishRarity } from '../types';

export type WordTargetInputResult =
  | { kind: 'ignored' }
  | { kind: 'charMatch' }
  | { kind: 'wordComplete'; word: string; flawless: boolean }
  | { kind: 'mistake'; atEndOfWord: boolean }
  | { kind: 'fishSpooked' };

/**
 * Generic abstraction for any active word that can receive keyboard input (ADR-0004).
 * Covers both the Word Stream word and a swimming Fish locked manually via Tab.
 */
export interface WordTarget {
  readonly id: string;
  readonly kind: 'stream' | 'fish';
  readonly word: string;
  readonly cursorIndex: number;
  readonly isAtWordEnd: boolean;
  readonly expectedChar: string;
  readonly hadMistake: boolean;
  readonly fishRarity?: FishRarity;
  handleInput(input: string, accentMode: AccentMode): WordTargetInputResult;
}

export interface WordTargetResolver {
  resolve(input: string, accentMode: AccentMode): WordTarget | null;
  getActiveTarget(): WordTarget | null;
  isLockedOnFish(): boolean;
  lockOn(target: WordTarget | null): void;
  clearLock(): void;
}

/**
 * Target resolver that delegates to the active Word Stream target unless a
 * swimming Fish target is manually locked via Tab (ADR-0004).
 */
export function createStreamTargetResolver(
  getStreamTarget: () => WordTarget | null,
): WordTargetResolver {
  let lockedTarget: WordTarget | null = null;

  return {
    resolve(_input: string, _accentMode: AccentMode): WordTarget | null {
      return lockedTarget ?? getStreamTarget();
    },
    getActiveTarget(): WordTarget | null {
      return lockedTarget ?? getStreamTarget();
    },
    isLockedOnFish(): boolean {
      return lockedTarget?.kind === 'fish';
    },
    lockOn(target: WordTarget | null): void {
      lockedTarget = target;
    },
    clearLock(): void {
      lockedTarget = null;
    },
  };
}
