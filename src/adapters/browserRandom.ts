import type { RandomAdapter } from '../types';

export function createBrowserRandom(): RandomAdapter {
  return {
    next: () => Math.random(),
  };
}
