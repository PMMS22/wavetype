import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StorageAdapter } from '../src/types';

let queuedWords: string[] = [];

vi.mock('../src/domain/wordBank', () => ({
  createWordBank: () => {
    let index = 0;
    return {
      nextWord: () => {
        const word = queuedWords[index % queuedWords.length];
        index++;
        return word;
      },
    };
  },
}));

import {
  createMemoryStorage,
  mountTestApp,
  type TestAppHandle,
} from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

function setup(
  words: string[],
  options?: Parameters<typeof mountTestApp>[0],
): TestAppHandle {
  queuedWords = words;
  handle = mountTestApp(options);
  return handle;
}

beforeEach(() => {
  queuedWords = ['sol', 'mar', 'ola', 'arena', 'playa'];
});

afterEach(() => {
  handle?.cleanup();
  handle = null;
});

function getHud(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-hud]');
}

function getHudScore(container: HTMLElement): string {
  return container.querySelector<HTMLElement>('[data-hud-score]')?.textContent?.trim() ?? '';
}

function getHudStreak(container: HTMLElement): string {
  return container.querySelector<HTMLElement>('[data-hud-streak]')?.textContent?.trim() ?? '';
}

function getHudHighScore(container: HTMLElement): string {
  return container.querySelector<HTMLElement>('[data-hud-high-score]')?.textContent?.trim() ?? '';
}

describe('Scoring, Streak, High Score, minimal HUD, and Results screen', () => {
  it('tracks Streak and Score multiplier (1.0x to 3.0x), resets Streak on Mistake, and keeps live HUD minimal', () => {
    // Use 4-letter word 'casa' so every step is clean integer math:
    // base = 10 * 4 = 40
    // streak 0 -> 1.0x = 40  (total 40, streak 1)
    // streak 1 -> 1.1x = 44  (total 84, streak 2)
    // streak 2 -> 1.2x = 48  (total 132, streak 3)
    const app = setup(['casa']);

    // Minimal HUD shows Score, Streak, High Score — NO live WPM or Accuracy
    const hud = getHud(app.container);
    expect(hud).not.toBeNull();
    expect(getHudScore(app.container)).toBe('0');
    expect(getHudStreak(app.container)).toBe('0');
    expect(getHudHighScore(app.container)).toBe('0');
    expect(hud?.textContent?.toLowerCase()).not.toContain('wpm');
    expect(hud?.textContent?.toLowerCase()).not.toContain('ppm');
    expect(hud?.textContent?.toLowerCase()).not.toContain('precisión');

    // Word 1 flawless: 40 * 1.0 = 40, streak -> 1
    app.typeText('casa ');
    expect(getHudScore(app.container)).toBe('40');
    expect(getHudStreak(app.container)).toBe('1');

    // Word 2 flawless: 40 * 1.1 = 44, total -> 84, streak -> 2
    app.typeText('casa ');
    expect(getHudScore(app.container)).toBe('84');
    expect(getHudStreak(app.container)).toBe('2');

    // Word 3 flawless: 40 * 1.2 = 48, total -> 132, streak -> 3
    app.typeText('casa ');
    expect(getHudScore(app.container)).toBe('132');
    expect(getHudStreak(app.container)).toBe('3');

    // Mistake immediately resets Streak to 0
    app.pressKey('z');
    expect(getHudStreak(app.container)).toBe('0');

    // Completing the word that had a Mistake uses 1.0x multiplier (40) and does NOT increment Streak
    app.typeText('casa ');
    expect(getHudScore(app.container)).toBe('172');
    expect(getHudStreak(app.container)).toBe('0');

    // Build 22 consecutive flawless words to verify 3.0x multiplier cap:
    // Words 1..20 (streak before = 0..19): sum of 40*(1 + k*0.1) for k=0..19 = 40 * (20 + 19) = 1560?
    // Wait: (10 + 0) + ... + (10 + 19) = 20*10 + 190 = 390; * 4 = 1560
    // Word 21 (streak before = 20 -> 3.0x): 40 * 3.0 = 120
    // Word 22 (streak before = 21 -> capped at 3.0x): 40 * 3.0 = 120
    for (let i = 0; i < 20; i++) {
      app.typeText('casa ');
    }
    expect(getHudStreak(app.container)).toBe('20');
    expect(getHudScore(app.container)).toBe(String(172 + 1560));

    app.typeText('casa ');
    expect(getHudStreak(app.container)).toBe('21');
    expect(getHudScore(app.container)).toBe(String(172 + 1560 + 120));

    app.typeText('casa ');
    expect(getHudStreak(app.container)).toBe('22');
    expect(getHudScore(app.container)).toBe(String(172 + 1560 + 240));
  });

  it('transitions to Results screen on defeat with final Score, net WPM, Accuracy (excluding dead keys and modifiers), max Streak, and Volver a jugar button', () => {
    // Word 'café' (length 4 + space = 5 correct chars per completed word)
    const app = setup(['café']);

    // Word 1: 40 (streak 1) — dead keys & modifiers MUST be excluded from Accuracy
    app.typeText('caf');
    app.pressKey('Dead');
    app.pressKey('´');
    app.pressKey('Shift');
    app.pressKey('AltGraph');
    app.pressKey('Control');
    app.pressKey('Meta');
    app.pressKey('é');
    app.pressKey(' ');
    // Word 2: 44 (streak 2)
    app.typeText('café ');
    // Word 3: 48 (streak 3, maxStreak = 3)
    app.typeText('café ');

    // Wait 12_000 ms (0.2 min) so wave climbs but remains below 1.0
    app.clock.advance(12_000);
    expect(app.waveRenderer.latestState?.runState).toBe('running');

    // 15 correct chars in 0.2 min -> net WPM = (15 / 5) / 0.2 = 15
    // Trigger defeat via Mistakes at exact elapsedMs = 12_000
    let mistakes = 0;
    while (app.waveRenderer.latestState?.runState !== 'ended' && mistakes < 30) {
      app.pressKey('z');
      mistakes++;
    }
    expect(app.waveRenderer.latestState?.runState).toBe('ended');
    expect(app.waveRenderer.latestState?.elapsedMs).toBe(12_000);

    const expectedAccuracy = Math.round((15 / (15 + mistakes)) * 100);

    const root = app.container.querySelector<HTMLElement>('.wavetype-app');
    expect(root?.dataset.screen).toBe('results');

    const results = app.container.querySelector<HTMLElement>('[data-results]');
    expect(results).not.toBeNull();
    expect(results?.hidden).toBe(false);
    expect(results?.querySelector('[data-result-score]')?.textContent?.trim()).toBe('132');
    expect(results?.querySelector('[data-result-wpm]')?.textContent?.trim()).toBe('15');
    expect(results?.querySelector('[data-result-accuracy]')?.textContent?.trim()).toBe(
      `${expectedAccuracy}%`,
    );
    expect(results?.querySelector('[data-result-max-streak]')?.textContent?.trim()).toBe('3');

    const replayBtn = results?.querySelector<HTMLButtonElement>('[data-action="restart"]');
    expect(replayBtn).not.toBeNull();
    expect(replayBtn?.textContent?.trim()).toBe('Volver a jugar');

    // Zero-elapsed-time WPM guard: dying at elapsedMs === 0 produces 0 WPM (never Infinity/NaN)
    replayBtn?.click();
    app.pressKey('c');
    for (let i = 0; i < 20; i++) {
      app.pressKey('z');
    }
    expect(app.waveRenderer.latestState?.runState).toBe('ended');
    expect(app.waveRenderer.latestState?.elapsedMs).toBe(0);
    expect(results?.querySelector('[data-result-wpm]')?.textContent?.trim()).toBe('0');
  });

  it('persists High Score independently per Accent Mode, shows ¡Nuevo récord! when beaten, and degrades gracefully on bad storage', () => {
    const sharedStorage = createMemoryStorage();

    // First mount: Strict mode scores 84 ('café' x2 -> 40 + 44) and beats 0 -> ¡Nuevo récord!
    let app = setup(['café'], { adapters: { storage: sharedStorage } });
    expect(getHudHighScore(app.container)).toBe('0');

    app.typeText('café café ');
    app.clock.advance(45_000);

    const badge = () => app.container.querySelector<HTMLElement>('[data-new-high-score]');
    expect(badge()?.hidden).toBe(false);
    expect(badge()?.textContent?.trim()).toBe('¡Nuevo récord!');

    // Unmount and remount with same storage: Strict High Score is 84, Relaxed is still 0
    app.cleanup();
    handle = null;

    app = setup(['café'], { adapters: { storage: sharedStorage } });
    expect(getHudHighScore(app.container)).toBe('84');

    // Switch to Relaxed mode: its saved High Score is independently 0
    const relaxedBtn = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="relaxed"]',
    );
    relaxedBtn?.click();
    expect(getHudHighScore(app.container)).toBe('0');

    // Score 40 in Relaxed mode using unaccented 'cafe' -> beats Relaxed's 0, shows badge
    app.typeText('cafe ');
    app.clock.advance(45_000);
    expect(badge()?.hidden).toBe(false);
    expect(app.container.querySelector('[data-result-score]')?.textContent?.trim()).toBe('40');

    // Restart in Relaxed: HUD shows 40; switch to Strict: HUD still shows 84
    app.pressKey('Escape');
    expect(getHudHighScore(app.container)).toBe('40');

    const strictBtn = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="strict"]',
    );
    strictBtn?.click();
    expect(getHudHighScore(app.container)).toBe('84');

    // Score 40 in Strict (does NOT beat 84) -> badge stays hidden and Strict record stays 84
    app.typeText('café ');
    app.clock.advance(45_000);
    expect(badge()?.hidden).toBe(true);
    expect(app.container.querySelector('[data-result-score]')?.textContent?.trim()).toBe('40');
    app.pressKey('Escape');
    expect(getHudHighScore(app.container)).toBe('84');
    app.cleanup();
    handle = null;

    // Unavailable (throwing) storage degrades gracefully to 0 without throwing
    const throwingStorage: StorageAdapter = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota exceeded');
      },
    };
    expect(() => {
      app = setup(['café'], { adapters: { storage: throwingStorage } });
      expect(getHudHighScore(app.container)).toBe('0');
      app.typeText('café ');
      app.clock.advance(45_000);
      expect(app.waveRenderer.latestState?.runState).toBe('ended');
    }).not.toThrow();
    app.cleanup();
    handle = null;

    // Malformed storage values degrade gracefully to 0
    const malformedValues = ['not-a-number', '-50', '12.34', '100abc', '{"score":99}', ''];
    for (const raw of malformedValues) {
      const malformedStorage: StorageAdapter = {
        getItem: () => raw,
        setItem: () => {},
      };
      app = setup(['café'], { adapters: { storage: malformedStorage } });
      expect(getHudHighScore(app.container)).toBe('0');
      app.cleanup();
      handle = null;
    }
  });

  it('guards Enter/Space restart on Results screen for 500 ms after defeat while button click restarts immediately', () => {
    const app = setup(['café']);

    const endRunAtCurrentTime = (): void => {
      app.pressKey('c');
      let attempts = 0;
      while (app.waveRenderer.latestState?.runState !== 'ended' && attempts < 30) {
        app.pressKey('z');
        attempts++;
      }
      expect(app.waveRenderer.latestState?.runState).toBe('ended');
    };

    // Defeat at t = 0
    endRunAtCurrentTime();

    // Immediately after defeat (0 ms elapsed): Enter and Space MUST be ignored
    app.pressKey('Enter');
    app.pressKey(' ');
    expect(app.waveRenderer.latestState?.runState).toBe('ended');

    // At 499 ms after defeat: still locked
    app.clock.advance(499, 499);
    app.pressKey('Enter');
    app.pressKey(' ');
    expect(app.waveRenderer.latestState?.runState).toBe('ended');

    // At 500 ms after defeat: Enter restarts cleanly
    app.clock.advance(1, 1);
    app.pressKey('Enter');
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.container.querySelector<HTMLElement>('.wavetype-app')?.dataset.screen).toBe('game');
    expect(app.container.querySelector<HTMLElement>('[data-results]')?.hidden).toBe(true);

    // Repeat and verify Space restarts after 500 ms
    endRunAtCurrentTime();

    app.clock.advance(450, 50);
    app.pressKey(' ');
    expect(app.waveRenderer.latestState?.runState).toBe('ended');

    app.clock.advance(50, 50);
    app.pressKey(' ');
    expect(app.waveRenderer.latestState?.runState).toBe('idle');

    // Clicking 'Volver a jugar' restarts immediately even at 0 ms after defeat
    endRunAtCurrentTime();

    app.container
      .querySelector<HTMLButtonElement>('[data-results] [data-action="restart"]')
      ?.click();
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
  });
});
