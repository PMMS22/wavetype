import type { AudioAdapter } from '../types';

/**
 * Silent default audio adapter for the core playable loop.
 * Ticket #6 replaces this with procedural Web Audio synthesis.
 */
export function createWebAudioAdapter(): AudioAdapter {
  let muted = false;
  return {
    playKeystroke() {},
    playMistake() {},
    playWordComplete() {},
    playDefeat() {},
    setMuted(next: boolean) {
      muted = next;
    },
    isMuted() {
      return muted;
    },
    unlock() {},
    dispose() {},
  };
}
