import type { AccentMode } from '../types';

export type NormalizedKeyInput =
  | { kind: 'ignore' }
  | { kind: 'char'; char: string };

/**
 * Basic keyboard event normalizer for the core playable loop.
 * Ticket #3 expands this with full dead-key, AltGraph, AccentMode, and CapsLock handling.
 */
export function normalizeKeyEvent(event: KeyboardEvent): NormalizedKeyInput {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return { kind: 'ignore' };
  }
  if (event.key === 'Dead' || event.key === 'Escape') {
    return { kind: 'ignore' };
  }
  if (event.key.length !== 1) {
    return { kind: 'ignore' };
  }
  return { kind: 'char', char: event.key };
}

export function charsMatch(
  expected: string,
  actual: string,
  _accentMode: AccentMode,
): boolean {
  return expected === actual;
}
