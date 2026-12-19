import type { AccentMode } from '../types';

export type NormalizedKeyInput =
  | { kind: 'ignore' }
  | { kind: 'char'; char: string };

const DEAD_KEY_VALUES = new Set([
  'Dead',
  'Process',
  'Unidentified',
  '´',
  '¨',
  '\u0301',
  '\u0308',
]);

const MODIFIER_KEYS = new Set([
  'Shift',
  'AltGraph',
  'Control',
  'Meta',
  'Alt',
  'CapsLock',
]);

/**
 * Normalizes browser keyboard events for Spanish typing, ignoring dead-key
 * composition intermediates and modifier/navigation keys.
 */
export function normalizeKeyEvent(event: KeyboardEvent): NormalizedKeyInput {
  if (event.isComposing) {
    return { kind: 'ignore' };
  }

  const key = event.key.normalize('NFC');
  if (DEAD_KEY_VALUES.has(key) || MODIFIER_KEYS.has(key) || key === 'Escape') {
    return { kind: 'ignore' };
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return { kind: 'ignore' };
  }

  if (key.length !== 1) {
    return { kind: 'ignore' };
  }

  return { kind: 'char', char: key };
}

/**
 * Normalizes committed text from an editable input or compositionend event,
 * dropping control characters and standalone dead-key diacritics.
 */
export function normalizeCommittedText(text: string): string[] {
  const result: string[] = [];
  for (const ch of Array.from(text.normalize('NFC'))) {
    if (ch < ' ' || DEAD_KEY_VALUES.has(ch)) {
      continue;
    }
    result.push(ch);
  }
  return result;
}

export function isCapsLockActive(event: KeyboardEvent): boolean {
  return (
    typeof event.getModifierState === 'function' && event.getModifierState('CapsLock')
  );
}

const RELAXED_VOWEL_EQUIVALENTS: Readonly<Record<string, string>> = {
  á: 'a',
  é: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  ü: 'u',
};

export function charsMatch(
  expected: string,
  actual: string,
  accentMode: AccentMode,
): boolean {
  const exp = expected.normalize('NFC');
  const act = actual.normalize('NFC');
  if (exp === act) {
    return true;
  }
  if (accentMode === 'relaxed') {
    const baseVowel = RELAXED_VOWEL_EQUIVALENTS[exp];
    if (baseVowel !== undefined && act === baseVowel) {
      return true;
    }
  }
  return false;
}
