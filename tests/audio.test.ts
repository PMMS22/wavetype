import { afterEach, describe, expect, it } from 'vitest';
import { mountApp } from '../src/mountApp';
import type { StorageAdapter } from '../src/types';
import {
  createFakeClock,
  createMemoryStorage,
  createSeededRandom,
  createSpyWaveRenderer,
  mountTestApp,
  type TestAppHandle,
} from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

function setup(seed = 42): TestAppHandle {
  handle = mountTestApp({ seed });
  return handle;
}

afterEach(() => {
  handle?.cleanup();
  handle = null;
});

function getMuteButton(container: HTMLElement): HTMLButtonElement | null {
  return container.querySelector<HTMLButtonElement>('[data-action="toggle-mute"]');
}

describe('Audio cues and mute toggle', () => {
  it('triggers semantic audio cues for correct input, Mistake, word completion, and defeat', () => {
    const app = setup();
    expect(app.audio.calls.unlocks).toBe(0);

    const firstWord = app.getActiveWordText();
    const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';

    // Correct first character
    app.pressKey(firstWord[0]);
    expect(app.audio.calls.unlocks).toBe(1);
    expect(app.audio.calls.keystrokes).toBe(1);
    expect(app.audio.calls.mistakes).toBe(0);

    // Mistake
    app.pressKey(wrongChar);
    expect(app.audio.calls.mistakes).toBe(1);

    // Finish word + Space
    app.typeText(firstWord.slice(1));
    app.pressKey(' ');
    expect(app.audio.calls.wordCompletions).toBe(1);

    // Submersion defeat
    app.clock.advance(45000);
    expect(app.audio.calls.defeats).toBe(1);
  });

  it('provides an accessible HUD Mute/Unmute toggle that suppresses and restores playback', () => {
    const app = setup();
    const muteButton = getMuteButton(app.container);

    expect(muteButton).not.toBeNull();
    expect(muteButton?.getAttribute('aria-pressed')).toBe('false');
    expect(muteButton?.getAttribute('aria-label')).toBe('Silenciar sonido');
    expect(app.audio.isMuted()).toBe(false);

    // Mute audio
    muteButton?.click();
    expect(muteButton?.getAttribute('aria-pressed')).toBe('true');
    expect(muteButton?.getAttribute('aria-label')).toBe('Activar sonido');
    expect(app.audio.isMuted()).toBe(true);

    // No audio cues fire while muted (including defeat)
    const firstWord = app.getActiveWordText();
    const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';
    app.pressKey(firstWord[0]);
    app.pressKey(wrongChar);
    app.typeText(firstWord.slice(1));
    app.pressKey(' ');
    app.clock.advance(45000);

    expect(app.audio.calls.keystrokes).toBe(0);
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.audio.calls.wordCompletions).toBe(0);
    expect(app.audio.calls.defeats).toBe(0);

    // Restart, unmute, and verify playback resumes
    app.pressKey('Escape');
    muteButton?.click();
    expect(muteButton?.getAttribute('aria-pressed')).toBe('false');
    expect(muteButton?.getAttribute('aria-label')).toBe('Silenciar sonido');
    expect(app.audio.isMuted()).toBe(false);

    const nextWord = app.getActiveWordText();
    app.pressKey(nextWord[0]);
    expect(app.audio.calls.keystrokes).toBe(1);
  });

  it('persists mute preference via storage adapter and restores it on subsequent mounts', () => {
    const sharedStorage = createMemoryStorage();

    // First mount: mute and unmount
    handle = mountTestApp({ seed: 42, adapters: { storage: sharedStorage } });
    getMuteButton(handle.container)?.click();
    expect(handle.audio.isMuted()).toBe(true);
    handle.cleanup();

    // Second mount with the same storage: starts muted and suppresses cues
    handle = mountTestApp({ seed: 42, adapters: { storage: sharedStorage } });
    const muteButton = getMuteButton(handle.container);
    expect(muteButton?.getAttribute('aria-pressed')).toBe('true');
    expect(muteButton?.getAttribute('aria-label')).toBe('Activar sonido');
    expect(handle.audio.isMuted()).toBe(true);

    const firstWord = handle.getActiveWordText();
    handle.pressKey(firstWord[0]);
    expect(handle.audio.calls.keystrokes).toBe(0);

    // Unmute, unmount, and remount: starts unmuted again
    muteButton?.click();
    handle.cleanup();

    handle = mountTestApp({ seed: 42, adapters: { storage: sharedStorage } });
    expect(getMuteButton(handle.container)?.getAttribute('aria-pressed')).toBe('false');
    expect(handle.audio.isMuted()).toBe(false);
  });

  it('degrades gracefully when storage is unavailable or contains malformed data', () => {
    const brokenStorage: StorageAdapter = {
      getItem: () => {
        throw new Error('storage disabled');
      },
      setItem: () => {
        throw new Error('quota exceeded');
      },
    };

    handle = mountTestApp({ seed: 42, adapters: { storage: brokenStorage } });
    const muteButton = getMuteButton(handle.container);
    expect(handle.audio.isMuted()).toBe(false);
    expect(() => muteButton?.click()).not.toThrow();
    expect(handle.audio.isMuted()).toBe(true);
    expect(muteButton?.getAttribute('aria-pressed')).toBe('true');
    handle.cleanup();

    const malformedStorage: StorageAdapter = {
      getItem: () => '{not-valid-boolean',
      setItem: () => {},
    };
    handle = mountTestApp({ seed: 42, adapters: { storage: malformedStorage } });
    expect(handle.audio.isMuted()).toBe(false);
    expect(getMuteButton(handle.container)?.getAttribute('aria-pressed')).toBe('false');
  });
});

interface FakeAudioParam {
  value: number;
  setValueAtTime(value: number, time: number): FakeAudioParam;
  linearRampToValueAtTime(value: number, time: number): FakeAudioParam;
  exponentialRampToValueAtTime(value: number, time: number): FakeAudioParam;
  cancelScheduledValues(time: number): FakeAudioParam;
}

interface FakeAudioContextRecord {
  instances: number;
  resumes: number;
  closes: number;
  oscillatorsStarted: number;
  bufferSourcesStarted: number;
  masterGain: FakeAudioParam | null;
}

function createFakeAudioParam(initial = 0): FakeAudioParam {
  const param: FakeAudioParam = {
    value: initial,
    setValueAtTime(value) {
      param.value = value;
      return param;
    },
    linearRampToValueAtTime(value) {
      param.value = value;
      return param;
    },
    exponentialRampToValueAtTime(value) {
      param.value = value;
      return param;
    },
    cancelScheduledValues() {
      return param;
    },
  };
  return param;
}

function installFakeAudioContext(): {
  record: FakeAudioContextRecord;
  restore: () => void;
} {
  const originalAudioContext = (window as unknown as { AudioContext?: unknown }).AudioContext;
  const originalWebkitAudioContext = (window as unknown as { webkitAudioContext?: unknown })
    .webkitAudioContext;

  const record: FakeAudioContextRecord = {
    instances: 0,
    resumes: 0,
    closes: 0,
    oscillatorsStarted: 0,
    bufferSourcesStarted: 0,
    masterGain: null,
  };

  class FakeAudioContext {
    state: AudioContextState = 'suspended';
    currentTime = 0;
    sampleRate = 44100;
    destination = {};

    constructor() {
      record.instances++;
    }

    resume(): Promise<void> {
      record.resumes++;
      this.state = 'running';
      return Promise.resolve();
    }

    close(): Promise<void> {
      record.closes++;
      this.state = 'closed';
      return Promise.resolve();
    }

    createGain() {
      const gain = createFakeAudioParam(1);
      if (!record.masterGain) {
        record.masterGain = gain;
      }
      return {
        gain,
        connect: () => ({}),
        disconnect: () => {},
      };
    }

    createOscillator() {
      return {
        type: 'sine' as OscillatorType,
        frequency: createFakeAudioParam(440),
        connect: () => ({}),
        start: () => {
          record.oscillatorsStarted++;
        },
        stop: () => {},
      };
    }

    createBiquadFilter() {
      return {
        type: 'lowpass' as BiquadFilterType,
        frequency: createFakeAudioParam(1000),
        Q: createFakeAudioParam(1),
        connect: () => ({}),
      };
    }

    createBuffer(_channels: number, length: number, _sampleRate: number) {
      return {
        getChannelData: () => new Float32Array(length),
      };
    }

    createBufferSource() {
      return {
        buffer: null as unknown,
        connect: () => ({}),
        start: () => {
          record.bufferSourcesStarted++;
        },
        stop: () => {},
      };
    }
  }

  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  delete (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext;

  return {
    record,
    restore: () => {
      if (originalAudioContext === undefined) {
        delete (window as unknown as { AudioContext?: unknown }).AudioContext;
      } else {
        (window as unknown as { AudioContext: unknown }).AudioContext = originalAudioContext;
      }
      if (originalWebkitAudioContext === undefined) {
        delete (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext;
      } else {
        (window as unknown as { webkitAudioContext: unknown }).webkitAudioContext =
          originalWebkitAudioContext;
      }
    },
  };
}

function dispatchKey(key: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

describe('Procedural Web Audio adapter', () => {
  it('initializes AudioContext lazily, synthesizes all four cues, respects mute immediately, and disposes cleanly', () => {
    const fakeAudio = installFakeAudioContext();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const clock = createFakeClock(0);
    const storage = createMemoryStorage();
    const random = createSeededRandom(42);
    const waveRenderer = createSpyWaveRenderer();

    // Use the real default webAudioAdapter by omitting `audio`
    const app = mountApp(container, { clock, storage, random, waveRenderer });

    try {
      // No AudioContext created on mount or ignored keys
      expect(fakeAudio.record.instances).toBe(0);
      dispatchKey('Shift');
      dispatchKey('Dead');
      expect(fakeAudio.record.instances).toBe(0);

      const getActiveWord = (): string =>
        container.querySelector<HTMLElement>('[data-word-active="true"]')?.dataset.wordText ?? '';

      const firstWord = getActiveWord();
      const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';

      // First valid keystroke initializes and resumes AudioContext and plays keystroke cue
      dispatchKey(firstWord[0]);
      expect(fakeAudio.record.instances).toBe(1);
      expect(fakeAudio.record.resumes).toBeGreaterThanOrEqual(1);
      expect(fakeAudio.record.oscillatorsStarted).toBeGreaterThan(0);

      // Mistake triggers splash/surge cue (noise buffer source + tone)
      const oscBeforeMistake = fakeAudio.record.oscillatorsStarted;
      const noiseBeforeMistake = fakeAudio.record.bufferSourcesStarted;
      dispatchKey(wrongChar);
      expect(fakeAudio.record.oscillatorsStarted).toBeGreaterThan(oscBeforeMistake);
      expect(fakeAudio.record.bufferSourcesStarted).toBeGreaterThan(noiseBeforeMistake);

      // Completing a word triggers chime cue
      for (const ch of firstWord.slice(1)) {
        dispatchKey(ch);
      }
      const oscBeforeComplete = fakeAudio.record.oscillatorsStarted;
      dispatchKey(' ');
      expect(fakeAudio.record.oscillatorsStarted).toBeGreaterThan(oscBeforeComplete);

      // Mute silences master gain immediately and prevents further node creation
      const muteButton = getMuteButton(container);
      muteButton?.click();
      expect(fakeAudio.record.masterGain?.value).toBe(0);

      const oscWhileMuted = fakeAudio.record.oscillatorsStarted;
      const noiseWhileMuted = fakeAudio.record.bufferSourcesStarted;
      const nextWord = getActiveWord();
      dispatchKey(nextWord[0]);
      expect(fakeAudio.record.oscillatorsStarted).toBe(oscWhileMuted);
      expect(fakeAudio.record.bufferSourcesStarted).toBe(noiseWhileMuted);

      // Unmute restores master gain and synthesizes defeat submersion cue
      muteButton?.click();
      expect(fakeAudio.record.masterGain?.value).toBeGreaterThan(0);

      const oscBeforeDefeat = fakeAudio.record.oscillatorsStarted;
      const noiseBeforeDefeat = fakeAudio.record.bufferSourcesStarted;
      clock.advance(45000);
      expect(fakeAudio.record.oscillatorsStarted).toBeGreaterThan(oscBeforeDefeat);
      expect(fakeAudio.record.bufferSourcesStarted).toBeGreaterThan(noiseBeforeDefeat);
    } finally {
      app.unmount();
      container.remove();
      fakeAudio.restore();
    }

    expect(fakeAudio.record.closes).toBe(1);
  });

  it('degrades gracefully when Web Audio API is unavailable', () => {
    const originalAudioContext = (window as unknown as { AudioContext?: unknown }).AudioContext;
    const originalWebkitAudioContext = (window as unknown as { webkitAudioContext?: unknown })
      .webkitAudioContext;
    delete (window as unknown as { AudioContext?: unknown }).AudioContext;
    delete (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const clock = createFakeClock(0);
    const storage = createMemoryStorage();
    const random = createSeededRandom(42);
    const waveRenderer = createSpyWaveRenderer();

    try {
      const app = mountApp(container, { clock, storage, random, waveRenderer });
      const activeWord =
        container.querySelector<HTMLElement>('[data-word-active="true"]')?.dataset.wordText ?? '';

      expect(() => {
        dispatchKey(activeWord[0]);
        dispatchKey('z');
        for (const ch of activeWord.slice(1)) {
          dispatchKey(ch);
        }
        dispatchKey(' ');
        clock.advance(45000);
        getMuteButton(container)?.click();
        app.unmount();
      }).not.toThrow();
    } finally {
      container.remove();
      if (originalAudioContext !== undefined) {
        (window as unknown as { AudioContext: unknown }).AudioContext = originalAudioContext;
      }
      if (originalWebkitAudioContext !== undefined) {
        (window as unknown as { webkitAudioContext: unknown }).webkitAudioContext =
          originalWebkitAudioContext;
      }
    }
  });
});
