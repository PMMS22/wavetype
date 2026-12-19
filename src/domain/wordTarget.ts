import type { AccentMode } from '../types';

export type WordTargetInputResult =
  | { kind: 'ignored' }
  | { kind: 'charMatch' }
  | { kind: 'wordComplete'; word: string; flawless: boolean }
  | { kind: 'mistake'; atEndOfWord: boolean };

/**
 * Generic abstraction for any active word that can receive keyboard input (ADR-0002).
 * In v1 this wraps the active word of the Word Stream; in v2 swimming fish targets
 * can implement this same interface and lock on at the start of a word.
 */
export interface WordTarget {
  readonly id: string;
  readonly word: string;
  readonly cursorIndex: number;
  readonly isAtWordEnd: boolean;
  readonly expectedChar: string;
  readonly hadMistake: boolean;
  handleInput(input: string, accentMode: AccentMode): WordTargetInputResult;
}

export interface WordTargetResolver {
  resolve(input: string, accentMode: AccentMode): WordTarget | null;
  getActiveTarget(): WordTarget | null;
  lockOn(target: WordTarget | null): void;
  clearLock(): void;
}

/**
 * v1 target resolver that always delegates to the active Word Stream target,
 * while preserving the lock-on slot needed for future v2 fish targets.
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
    lockOn(target: WordTarget | null): void {
      lockedTarget = target;
    },
    clearLock(): void {
      lockedTarget = null;
    },
  };
}
