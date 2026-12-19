import type { StorageAdapter } from '../types';

export function createBrowserStorage(): StorageAdapter {
  const memoryFallback = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memoryFallback.get(key) ?? null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        memoryFallback.set(key, value);
      }
    },
  };
}
