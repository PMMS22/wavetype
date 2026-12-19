import type { RandomAdapter } from '../types';

/**
 * Seed Spanish Word Bank for the core playable loop (~36 common lowercase words).
 * Ticket #4 replaces this with 600-1000 vetted words organized into difficulty bands.
 */
export const SEED_WORDS: readonly string[] = [
  'sol',
  'mar',
  'ola',
  'luz',
  'sal',
  'pie',
  'voz',
  'paz',
  'pan',
  'ver',
  'dar',
  'casa',
  'luna',
  'nube',
  'faro',
  'agua',
  'vela',
  'isla',
  'mapa',
  'aire',
  'flor',
  'hoja',
  'mesa',
  'paso',
  'peso',
  'playa',
  'brisa',
  'arena',
  'barco',
  'cielo',
  'verde',
  'tarde',
  'noche',
  'salto',
  'canto',
  'marea',
  'viento',
  'puerto',
  'tiempo',
  'camino',
];

export interface WordBank {
  nextWord(elapsedMs?: number): string;
}

export function createWordBank(random: RandomAdapter): WordBank {
  let previousWord: string | null = null;

  return {
    nextWord(_elapsedMs = 0): string {
      if (SEED_WORDS.length === 1) {
        return SEED_WORDS[0];
      }
      let candidate = SEED_WORDS[Math.floor(random.next() * SEED_WORDS.length) % SEED_WORDS.length];
      if (candidate === previousWord) {
        const nextIndex = (SEED_WORDS.indexOf(candidate) + 1) % SEED_WORDS.length;
        candidate = SEED_WORDS[nextIndex];
      }
      previousWord = candidate;
      return candidate;
    },
  };
}
