import { afterEach, describe, expect, it } from 'vitest';
import { WORD_BANK_BANDS } from '../src/domain/wordBank';
import { MAX_LINE_CHARS } from '../src/domain/wordStream';
import { mountTestApp, type TestAppHandle } from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

function setup(seed = 42): TestAppHandle {
  handle = mountTestApp({ seed });
  return handle;
}

afterEach(() => {
  handle?.cleanup();
  handle = null;
});

function completeActiveWord(app: TestAppHandle): string {
  const word = app.getActiveWordText();
  app.typeText(word);
  app.pressKey(' ');
  return word;
}

function surviveUntil(app: TestAppHandle, targetElapsedMs: number): void {
  while ((app.waveRenderer.latestState?.elapsedMs ?? 0) < targetElapsedMs) {
    const level = app.waveRenderer.latestState?.level ?? 0;
    if (level > 0.45) {
      completeActiveWord(app);
    } else {
      const remaining = targetElapsedMs - (app.waveRenderer.latestState?.elapsedMs ?? 0);
      app.clock.stepFrame(Math.min(1000, remaining));
    }
    if (app.waveRenderer.latestState?.runState === 'ended') {
      break;
    }
  }
}

describe('Wave climb acceleration', () => {
  it('accelerates continuous upward climb speed smoothly over a Run and tapers cleanly at high elapsed time', () => {
    const app = setup(101);
    const firstWord = app.getActiveWordText();

    // Start the Run and measure climb over an early 1-second window
    app.pressKey(firstWord[0]);
    const earlyStartLevel = app.waveRenderer.latestState?.level ?? 0;
    app.clock.advance(1000, 100);
    const earlyEndLevel = app.waveRenderer.latestState?.level ?? 0;
    const earlyClimbRate = earlyEndLevel - earlyStartLevel;

    expect(earlyClimbRate).toBeGreaterThan(0.02);

    // Keep the Run alive past 30s
    surviveUntil(app, 30_000);
    expect(app.waveRenderer.latestState?.runState).toBe('running');

    // Measure a clean 1s window above the resting floor
    const midActive = app.getActiveWordText();
    const midWrong = midActive[0] === 'z' ? 'x' : 'z';
    app.pressKey(midWrong);
    app.pressKey(midWrong);
    const midStartLevel = app.waveRenderer.latestState?.level ?? 0;
    app.clock.advance(1000, 100);
    const midEndLevel = app.waveRenderer.latestState?.level ?? 0;
    const midClimbRate = midEndLevel - midStartLevel;

    expect(midClimbRate).toBeGreaterThan(earlyClimbRate * 1.5);

    // Survive to 240s: linear unbounded acceleration would reach ~0.17+/s here,
    // whereas smooth asymptotic acceleration stays playable (< 0.13/s).
    surviveUntil(app, 240_000);
    expect(app.waveRenderer.latestState?.runState).toBe('running');

    const lateActive = app.getActiveWordText();
    const lateWrong = lateActive[0] === 'z' ? 'x' : 'z';
    app.pressKey(lateWrong);
    app.pressKey(lateWrong);
    const lateStartLevel = app.waveRenderer.latestState?.level ?? 0;
    app.clock.advance(1000, 100);
    const lateEndLevel = app.waveRenderer.latestState?.level ?? 0;
    const lateClimbRate = lateEndLevel - lateStartLevel;

    expect(lateClimbRate).toBeGreaterThan(midClimbRate);
    expect(lateClimbRate).toBeLessThan(0.13);
  }, 15_000);
});

const SPANISH_WORD_PATTERN = /^[a-záéíóúüñ]+$/;
const ACCENT_OR_ENE_PATTERN = /[áéíóúüñ]/;

describe('Spanish Word Bank integrity and deterministic sampling', () => {
  it('contains 600–1000 unique lowercase Spanish words across ordered difficulty bands rich in accents and ñ', () => {
    expect(WORD_BANK_BANDS.length).toBeGreaterThanOrEqual(4);

    const allWords = WORD_BANK_BANDS.flatMap((band) => band.words);
    expect(allWords.length).toBeGreaterThanOrEqual(600);
    expect(allWords.length).toBeLessThanOrEqual(1000);

    // Zero duplicates across the entire Word Bank
    const uniqueWords = new Set(allWords);
    expect(uniqueWords.size).toBe(allWords.length);

    // Every word is strictly lowercase Spanish letters and fits comfortably inside a line
    const invalidWords = allWords.filter(
      (word) =>
        !SPANISH_WORD_PATTERN.test(word) ||
        word.length < 3 ||
        word.length > 14 ||
        word.length > MAX_LINE_CHARS,
    );
    expect(invalidWords).toEqual([]);

    // All special Spanish characters are well represented
    for (const ch of ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ']) {
      const count = allWords.filter((word) => word.includes(ch)).length;
      expect(
        count,
        `expected Spanish character '${ch}' to appear multiple times`,
      ).toBeGreaterThanOrEqual(5);
    }

    // Bands are ordered monotonically from short/simple toward long/accent- & ñ-rich
    const avgLengths = WORD_BANK_BANDS.map(
      (band) => band.words.reduce((sum, w) => sum + w.length, 0) / band.words.length,
    );
    const complexRates = WORD_BANK_BANDS.map(
      (band) => band.words.filter((w) => ACCENT_OR_ENE_PATTERN.test(w)).length / band.words.length,
    );

    for (let i = 1; i < WORD_BANK_BANDS.length; i++) {
      expect(WORD_BANK_BANDS[i].words.length).toBeGreaterThanOrEqual(100);
      expect(avgLengths[i]).toBeGreaterThan(avgLengths[i - 1]);
      expect(complexRates[i]).toBeGreaterThan(complexRates[i - 1]);
    }
    expect(complexRates[0]).toBe(0);
    expect(complexRates[complexRates.length - 1]).toBeGreaterThanOrEqual(0.8);
  });

  it('samples Word Stream deterministically via the injected random adapter', () => {
    const first = mountTestApp({ seed: 777 });
    const firstLines = first.getStreamLines();
    first.cleanup();

    const second = mountTestApp({ seed: 777 });
    const secondLines = second.getStreamLines();
    second.cleanup();

    const other = mountTestApp({ seed: 999 });
    const otherLines = other.getStreamLines();
    other.cleanup();

    expect(secondLines).toEqual(firstLines);
    expect(otherLines).not.toEqual(firstLines);
  });

  it('never repeats the same word back-to-back across the Word Stream (including across line breaks)', () => {
    const app = setup(555);
    const seenWords: string[] = [];

    for (let i = 0; i < 60; i++) {
      const completed = completeActiveWord(app);
      expect(SPANISH_WORD_PATTERN.test(completed)).toBe(true);
      if (seenWords.length > 0) {
        expect(completed).not.toBe(seenWords[seenWords.length - 1]);
      }
      seenWords.push(completed);
    }

    // Even a constant random stream (returning 0 every call) must never repeat back-to-back
    app.cleanup();
    const constantApp = mountTestApp({
      adapters: {
        random: { next: () => 0 },
      },
    });
    handle = constantApp;

    const constantWords: string[] = [];
    for (let i = 0; i < 25; i++) {
      const word = completeActiveWord(constantApp);
      if (constantWords.length > 0) {
        expect(word).not.toBe(constantWords[constantWords.length - 1]);
      }
      constantWords.push(word);
    }
  });
});

describe('Continuous Word Stream difficulty progression', () => {
  it('draws measurably longer and more accent-/ñ-rich Spanish words as a Run progresses without level breaks', () => {
    const app = setup(2026);

    // Capture initial words sampled at the very beginning of the Run (progress = 0)
    const initialWords = app.getStreamLines().flatMap((line) => line.split(' '));
    const initialAvgLen = initialWords.reduce((sum, w) => sum + w.length, 0) / initialWords.length;
    const initialComplexRate =
      initialWords.filter((w) => ACCENT_OR_ENE_PATTERN.test(w)).length / initialWords.length;

    // Progress the Run smoothly (advance time and complete words without any level break or pause)
    const firstWord = app.getActiveWordText();
    app.pressKey(firstWord[0]);
    expect(app.waveRenderer.latestState?.runState).toBe('running');

    // Keep completing words and advancing elapsed time well past 60 completed words / 90s
    let completed = 0;
    while (completed < 70 || (app.waveRenderer.latestState?.elapsedMs ?? 0) < 90_000) {
      const level = app.waveRenderer.latestState?.level ?? 0;
      if (level < 0.5 && (app.waveRenderer.latestState?.elapsedMs ?? 0) < 90_000) {
        app.clock.stepFrame(1000);
      } else {
        completeActiveWord(app);
        completed++;
      }
      expect(app.waveRenderer.latestState?.runState).toBe('running');
    }

    // Complete several more words so all 3 visible lines consist strictly of freshly drawn late-Run words
    const lateWords: string[] = [];
    for (let i = 0; i < 30; i++) {
      lateWords.push(completeActiveWord(app));
    }
    const sample = lateWords.slice(-20);
    const lateAvgLen = sample.reduce((sum, w) => sum + w.length, 0) / sample.length;
    const lateComplexRate =
      sample.filter((w) => ACCENT_OR_ENE_PATTERN.test(w)).length / sample.length;

    expect(lateAvgLen).toBeGreaterThan(initialAvgLen + 2.0);
    expect(lateComplexRate).toBeGreaterThan(initialComplexRate + 0.4);
  });
});
