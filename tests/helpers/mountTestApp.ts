import { WORD_BANK_BANDS } from '../../src/domain/wordBank';
import { mountApp } from '../../src/mountApp';
import type {
  AppAdapters,
  AudioAdapter,
  ClockAdapter,
  FishRarity,
  MountedApp,
  RandomAdapter,
  StorageAdapter,
  WaveRendererAdapter,
  WaveRenderState,
  WaveVisualEvent,
} from '../../src/types';

export interface BandWordTarget {
  bandIndex: number;
  word: string;
}

/**
 * System-boundary RandomAdapter that yields deterministic [0, 1) rolls
 * landing on real entries from the actual Word Bank (zero module mocking).
 */
export function createWordRollRandom(
  targets: readonly BandWordTarget[],
  getBandRoll: (target: BandWordTarget) => number = (target) =>
    target.bandIndex === 0 ? 0.0 : 0.9,
): RandomAdapter {
  let targetIdx = 0;
  let expectingWordRoll = false;
  let currentTarget: BandWordTarget = targets[0];

  return {
    next(): number {
      if (!expectingWordRoll) {
        currentTarget = targets[targetIdx % targets.length];
        targetIdx++;
        expectingWordRoll = true;
        return getBandRoll(currentTarget);
      }

      expectingWordRoll = false;
      const words = WORD_BANK_BANDS[currentTarget.bandIndex].words;
      const idx = words.indexOf(currentTarget.word);
      if (idx === -1) {
        throw new Error(
          `Word '${currentTarget.word}' not found in band ${currentTarget.bandIndex}`,
        );
      }
      return (idx + 0.5) / words.length;
    },
  };
}

export interface FakeClock extends ClockAdapter {
  advance(ms: number, frameStepMs?: number): void;
  stepFrame(dtMs: number): void;
  getTime(): number;
}

export function createFakeClock(initialMs = 0): FakeClock {
  let timeMs = initialMs;
  let nextId = 1;
  const callbacks = new Map<number, (nowMs: number) => void>();

  const stepFrame = (dtMs: number): void => {
    timeMs += dtMs;
    const pending = Array.from(callbacks.entries());
    callbacks.clear();
    for (const [, cb] of pending) {
      cb(timeMs);
    }
  };

  return {
    now: () => timeMs,
    requestFrame(cb) {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    },
    cancelFrame(id) {
      callbacks.delete(id);
    },
    stepFrame,
    advance(ms: number, frameStepMs = 50): void {
      let remaining = ms;
      while (remaining > 0) {
        const dt = Math.min(remaining, frameStepMs);
        stepFrame(dt);
        remaining -= dt;
      }
    },
    getTime: () => timeMs,
  };
}

export function createMemoryStorage(): StorageAdapter & {
  dump(): Record<string, string>;
} {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    dump: () => Object.fromEntries(store.entries()),
  };
}

export function createSeededRandom(seed = 42): RandomAdapter {
  let state = seed >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

export interface SpyAudio extends AudioAdapter {
  calls: {
    keystrokes: number;
    mistakes: number;
    wordCompletions: number;
    defeats: number;
    fishCatches: FishRarity[];
    fishFlees: number;
    unlocks: number;
    disposed: boolean;
  };
}

export function createSpyAudio(): SpyAudio {
  let muted = false;
  const calls = {
    keystrokes: 0,
    mistakes: 0,
    wordCompletions: 0,
    defeats: 0,
    fishCatches: [] as FishRarity[],
    fishFlees: 0,
    unlocks: 0,
    disposed: false,
  };
  return {
    calls,
    playKeystroke: () => {
      calls.keystrokes++;
    },
    playMistake: () => {
      calls.mistakes++;
    },
    playWordComplete: () => {
      calls.wordCompletions++;
    },
    playDefeat: () => {
      calls.defeats++;
    },
    playFishCatch: (rarity) => {
      calls.fishCatches.push(rarity);
    },
    playFishFlee: () => {
      calls.fishFlees++;
    },
    setMuted: (next) => {
      muted = next;
    },
    isMuted: () => muted,
    unlock: () => {
      calls.unlocks++;
    },
    dispose: () => {
      calls.disposed = true;
    },
  };
}

export interface SpyWaveRenderer extends WaveRendererAdapter {
  mounted: boolean;
  canvas: HTMLCanvasElement | null;
  disposed: boolean;
  latestState: WaveRenderState | null;
  states: WaveRenderState[];
  events: WaveVisualEvent[];
}

export function createSpyWaveRenderer(): SpyWaveRenderer {
  const spy: SpyWaveRenderer = {
    mounted: false,
    canvas: null,
    disposed: false,
    latestState: null,
    states: [],
    events: [],
    mount(canvas) {
      spy.mounted = true;
      spy.canvas = canvas;
    },
    render(state) {
      const snapshot = { ...state };
      spy.latestState = snapshot;
      spy.states.push(snapshot);
    },
    onEvent(event) {
      spy.events.push(event);
    },
    dispose() {
      spy.disposed = true;
    },
  };
  return spy;
}

export interface MountTestAppOptions {
  seed?: number;
  initialMs?: number;
  adapters?: Partial<AppAdapters>;
}

export interface TestAppHandle {
  container: HTMLElement;
  app: MountedApp;
  clock: FakeClock;
  storage: ReturnType<typeof createMemoryStorage>;
  random: RandomAdapter;
  audio: SpyAudio;
  waveRenderer: SpyWaveRenderer;
  pressKey(key: string, init?: KeyboardEventInit): KeyboardEvent;
  typeText(text: string): void;
  getStreamLines(): string[];
  getLineElements(): HTMLElement[];
  getActiveWordText(): string;
  getActiveCharElement(): HTMLElement | null;
  getStartHint(): HTMLElement | null;
  getDefeatSection(): HTMLElement | null;
  getRestartButton(): HTMLButtonElement | null;
  getFishTag(): HTMLElement | null;
  getFishToast(): HTMLElement | null;
  getCollectionModal(): HTMLElement | null;
  getCollectionButton(): HTMLButtonElement | null;
  cleanup(): void;
}

export function mountTestApp(options: MountTestAppOptions = {}): TestAppHandle {
  const container = document.createElement('div');
  document.body.appendChild(container);

  const clock = createFakeClock(options.initialMs ?? 0);
  const storage = createMemoryStorage();
  const random = createSeededRandom(options.seed ?? 42);
  const audio = createSpyAudio();
  const waveRenderer = createSpyWaveRenderer();

  const adapters: AppAdapters = {
    clock,
    storage,
    random,
    audio,
    waveRenderer,
    ...options.adapters,
  };

  const app = mountApp(container, adapters);

  const pressKey = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    window.dispatchEvent(event);
    return event;
  };

  const typeText = (text: string): void => {
    for (const ch of text) {
      pressKey(ch);
    }
  };

  const getLineElements = (): HTMLElement[] =>
    Array.from(container.querySelectorAll<HTMLElement>('[data-stream-line]'));

  const getStreamLines = (): string[] =>
    getLineElements().map((lineEl) => {
      const words = Array.from(lineEl.querySelectorAll<HTMLElement>('[data-word]')).map(
        (wordEl) => wordEl.dataset.wordText ?? '',
      );
      return words.join(' ');
    });

  const getActiveWordText = (): string => {
    const active = container.querySelector<HTMLElement>('[data-word-active="true"]');
    return active?.dataset.wordText ?? '';
  };

  const getActiveCharElement = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-char-state="active"]');

  const getStartHint = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-start-hint]');

  const getDefeatSection = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-defeat]');

  const getRestartButton = (): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>('[data-action="restart"]');

  const getFishTag = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-fish-tag]');

  const getFishToast = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-fish-toast]');

  const getCollectionModal = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-collection-modal]');

  const getCollectionButton = (): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>('[data-hud] [data-action="open-collection"]');

  const cleanup = (): void => {
    app.unmount();
    container.remove();
  };

  return {
    container,
    app,
    clock,
    storage,
    random,
    audio,
    waveRenderer,
    pressKey,
    typeText,
    getStreamLines,
    getLineElements,
    getActiveWordText,
    getActiveCharElement,
    getStartHint,
    getDefeatSection,
    getRestartButton,
    getFishTag,
    getFishToast,
    getCollectionModal,
    getCollectionButton,
    cleanup,
  };
}
