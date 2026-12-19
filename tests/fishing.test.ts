import { afterEach, describe, expect, it } from 'vitest';
import {
  FISH_RARITIES,
  FISH_RARITY_CONFIG,
  FISH_SPECIES,
  LEGENDARY_FISH_WORDS,
} from '../src/domain/fishCatalog';
import {
  FIRST_FISH_SPAWN_MAX_MS,
  FISH_COOLDOWN_MAX_MS,
  FISH_LOCKED_SPEED_MULTIPLIER,
} from '../src/domain/fishSpawner';
import type { FishRarity, RandomAdapter, StorageAdapter } from '../src/types';
import { createMemoryStorage, mountTestApp, type TestAppHandle } from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

afterEach(() => {
  handle?.cleanup();
  handle = null;
});

function startRun(app: TestAppHandle): string {
  const firstWord = app.getActiveWordText();
  app.pressKey(firstWord[0]);
  return firstWord;
}

function advanceUntilFishSpawns(
  app: TestAppHandle,
  maxMs = FIRST_FISH_SPAWN_MAX_MS + FISH_COOLDOWN_MAX_MS + 1000,
  keepAlive = false,
): { word: string; rarity: FishRarity; species: string } {
  const stepMs = 100;
  let elapsed = 0;
  while (elapsed < maxMs) {
    const tag = app.getFishTag();
    if (tag && !tag.hidden && tag.dataset.fishPhase === 'swimming') {
      return {
        word: tag.dataset.fishWord ?? '',
        rarity: (tag.dataset.fishRarity ?? 'common') as FishRarity,
        species: tag.dataset.fishSpecies ?? '',
      };
    }
    if (keepAlive && (app.waveRenderer.latestState?.level ?? 0) > 0.45) {
      const w = app.getActiveWordText();
      app.typeText(`${w} `);
    }
    app.clock.stepFrame(stepMs);
    elapsed += stepMs;
  }
  throw new Error(`No fish spawned within ${maxMs} ms`);
}

function createScriptedRandom(values: readonly number[], fallback = 0.05): RandomAdapter {
  let idx = 0;
  return {
    next(): number {
      const value = values[idx];
      idx++;
      return value !== undefined ? value : fallback;
    },
  };
}

function getHudScore(container: HTMLElement): number {
  return Number(container.querySelector<HTMLElement>('[data-hud-score]')?.textContent ?? '0');
}

function getHudStreak(container: HTMLElement): number {
  return Number(container.querySelector<HTMLElement>('[data-hud-streak]')?.textContent ?? '0');
}

function getHudCatches(container: HTMLElement): number {
  return Number(container.querySelector<HTMLElement>('[data-hud-catches]')?.textContent ?? '0');
}

const SPANISH_WORD_PATTERN = /^[a-záéíóúüñ]+$/;
const ACCENT_OR_ENE_PATTERN = /[áéíóúüñ]/;

describe('Wavetype v2 fish catalog integrity', () => {
  it('defines 12 unique species (3 per rarity) and valid accented/ñ Legendary words', () => {
    expect(FISH_SPECIES).toHaveLength(12);
    expect(new Set(FISH_SPECIES.map((s) => s.id)).size).toBe(12);

    for (const rarity of FISH_RARITIES) {
      expect(FISH_SPECIES.filter((s) => s.rarity === rarity)).toHaveLength(3);
    }

    expect(LEGENDARY_FISH_WORDS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(LEGENDARY_FISH_WORDS).size).toBe(LEGENDARY_FISH_WORDS.length);
    const invalid = LEGENDARY_FISH_WORDS.filter(
      (word) =>
        !SPANISH_WORD_PATTERN.test(word) || !ACCENT_OR_ENE_PATTERN.test(word) || word.length < 9,
    );
    expect(invalid).toEqual([]);
  });
});

describe('Wavetype v2 fishing gameplay', () => {
  it('never spawns fish while idle, spawns at most one fish during running, and treats Tab with no fish as a no-op', () => {
    handle = mountTestApp({ seed: 42 });
    const app = handle;

    // Idle state: no fish spawns even after long wait
    app.clock.advance(15_000);
    expect(app.getFishTag()?.hidden).toBe(true);

    // Tab while idle calls preventDefault and does not start Run
    const idleTab = app.pressKey('Tab');
    expect(idleTab.defaultPrevented).toBe(true);
    expect(app.waveRenderer.latestState?.runState).toBe('idle');

    // Start Run -> Tab with no fish yet calls preventDefault and does nothing
    startRun(app);
    const noFishTab = app.pressKey('Tab');
    expect(noFishTab.defaultPrevented).toBe(true);
    expect(
      app.container.querySelector('[data-word-stream]')?.getAttribute('data-stream-paused'),
    ).toBe('false');

    // Fish spawns within first window [4s, 6s]
    const spawned = advanceUntilFishSpawns(app);
    expect(spawned.word.length).toBeGreaterThanOrEqual(3);
    expect(app.waveRenderer.events.filter((e) => e.type === 'fishSpawned')).toHaveLength(1);
    expect(app.container.querySelectorAll('[data-fish-tag]')).toHaveLength(1);
  });

  it('spawns exclusively Common fish in Relaxed mode and all four rarities in Strict mode', () => {
    // Relaxed mode: even with high random rolls (0.999) that would pick Legendary in Strict, only Common spawns
    const relaxedRandom = createScriptedRandom([], 0.999);
    handle = mountTestApp({ adapters: { random: relaxedRandom } });
    handle.container.querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')?.click();
    startRun(handle);

    for (let i = 0; i < 6; i++) {
      const fish = advanceUntilFishSpawns(
        handle,
        FIRST_FISH_SPAWN_MAX_MS + FISH_COOLDOWN_MAX_MS + 1000,
        true,
      );
      expect(fish.rarity).toBe('common');
      expect(ACCENT_OR_ENE_PATTERN.test(fish.word)).toBe(false);
      // Spook fish so a new one spawns on next cooldown
      handle.pressKey('Tab');
      handle.pressKey('z');
      handle.clock.advance(2000);
    }
    handle.cleanup();
    handle = null;

    // Strict mode: verify each rarity roll bucket spawns the expected rarity
    const rarityRolls: Array<[number, FishRarity]> = [
      [0.1, 'common'],
      [0.75, 'rare'],
      [0.95, 'epic'],
      [0.995, 'legendary'],
    ];

    for (const [rarityRoll, expectedRarity] of rarityRolls) {
      let fishCooldownUsed = false;
      const random: RandomAdapter = {
        next(): number {
          // Consume low rolls for initial stream lines, then detect fish spawn sequence cleanly:
          // Actually test rarity by setting constant roll inside fishSpawner right after start
          if (!fishCooldownUsed) return 0.05;
          return rarityRoll;
        },
      };
      // Build deterministic stream setup by checking elapsed time via counter
      let callCount = 0;
      const controlledRandom: RandomAdapter = {
        next(): number {
          callCount++;
          // Initial 3 stream lines consume < 40 rolls; fish cooldown is first roll after runStarted
          if (fishCooldownUsed) {
            return callCount === 1 ? rarityRoll : rarityRoll;
          }
          return 0.05;
        },
      };
      void random;
      void controlledRandom;

      handle = mountTestApp({
        adapters: {
          random: {
            next: () => (fishCooldownUsed ? rarityRoll : 0.05),
          },
        },
      });
      startRun(handle);
      fishCooldownUsed = true;
      const fish = advanceUntilFishSpawns(handle);
      expect(fish.rarity).toBe(expectedRarity);
      if (expectedRarity === 'legendary') {
        expect(LEGENDARY_FISH_WORDS).toContain(fish.word);
      }
      if (
        expectedRarity === 'rare' ||
        expectedRarity === 'epic' ||
        expectedRarity === 'legendary'
      ) {
        expect(ACCENT_OR_ENE_PATTERN.test(fish.word)).toBe(true);
      }
      handle.cleanup();
      handle = null;
    }
  });

  it('locks/unlocks mid-word via Tab preserving Word Stream progress and slowing swim speed while locked', () => {
    handle = mountTestApp({ seed: 123 });
    const app = handle;

    const firstWord = startRun(app); // cursor at 1 of firstWord
    expect(app.getActiveCharElement()?.dataset.char).toBe(firstWord[1]);

    const fish = advanceUntilFishSpawns(app);
    const xBeforeUnlocked = app.waveRenderer.latestState?.fish?.xNorm ?? 0;
    const dir = app.waveRenderer.latestState?.fish?.direction ?? 1;
    app.clock.stepFrame(100);
    const dxUnlocked = Math.abs((app.waveRenderer.latestState?.fish?.xNorm ?? 0) - xBeforeUnlocked);

    // Press Tab mid-word to lock onto fish
    const lockTab = app.pressKey('Tab');
    expect(lockTab.defaultPrevented).toBe(true);
    expect(app.getFishTag()?.dataset.fishLocked).toBe('true');
    expect(
      app.container.querySelector('[data-word-stream]')?.getAttribute('data-stream-paused'),
    ).toBe('true');

    // Locked fish moves at ~60% speed
    const xBeforeLocked = app.waveRenderer.latestState?.fish?.xNorm ?? 0;
    app.clock.stepFrame(100);
    const dxLocked = Math.abs((app.waveRenderer.latestState?.fish?.xNorm ?? 0) - xBeforeLocked);
    expect(dxLocked).toBeCloseTo(dxUnlocked * FISH_LOCKED_SPEED_MULTIPLIER, 4);
    expect(dir).toBe(app.waveRenderer.latestState?.fish?.direction);

    // Type first character of fish, then Tab to unlock -> resets fish progress and returns to stream mid-word
    app.pressKey(fish.word[0]);
    expect(app.container.querySelector('[data-fish-char-state="correct"]')?.textContent).toBe(
      fish.word[0],
    );

    app.pressKey('Tab');
    expect(app.getFishTag()?.dataset.fishLocked).toBe('false');
    expect(app.container.querySelectorAll('[data-fish-char-state="correct"]')).toHaveLength(0);
    expect(app.getActiveWordText()).toBe(firstWord);
    expect(app.getActiveCharElement()?.dataset.char).toBe(firstWord[1]);
  });

  it('catches fish on final letter with exact Score bonus (15/25/40/60), Wave dip, Streak increment, audio cue, and toast', () => {
    const cases: Array<{
      rarityRoll: number;
      rarity: FishRarity;
      expectedRate: number;
      expectedDip: number;
    }> = [
      { rarityRoll: 0.1, rarity: 'common', expectedRate: 15, expectedDip: 0.07 },
      { rarityRoll: 0.75, rarity: 'rare', expectedRate: 25, expectedDip: 0.11 },
      { rarityRoll: 0.95, rarity: 'epic', expectedRate: 40, expectedDip: 0.16 },
      { rarityRoll: 0.995, rarity: 'legendary', expectedRate: 60, expectedDip: 0.24 },
    ];

    for (const c of cases) {
      let useRarityRoll = false;
      handle = mountTestApp({
        adapters: {
          random: {
            next: () => (useRarityRoll ? c.rarityRoll : 0.05),
          },
        },
      });
      const app = handle;

      // Start Run and raise wave so dip is clearly measurable (not clamped at floor 0.15)
      startRun(app);
      app.pressKey('z');
      app.pressKey('z');
      app.pressKey('z');
      app.pressKey('z');
      useRarityRoll = true;

      const fish = advanceUntilFishSpawns(app);
      expect(fish.rarity).toBe(c.rarity);
      expect(getHudStreak(app.container)).toBe(0);
      expect(getHudScore(app.container)).toBe(0);

      app.pressKey('Tab');
      app.typeText(fish.word.slice(0, -1));
      const levelBeforeFinal = app.waveRenderer.latestState?.level ?? 0;

      // Final character completes Catch immediately (no Space needed)
      app.pressKey(fish.word[fish.word.length - 1]);
      const levelAfterCatch = app.waveRenderer.latestState?.level ?? 0;

      const expectedScore = c.expectedRate * fish.word.length;
      expect(getHudScore(app.container)).toBe(expectedScore);
      expect(getHudStreak(app.container)).toBe(1);
      expect(getHudCatches(app.container)).toBe(1);
      expect(levelBeforeFinal - levelAfterCatch).toBeCloseTo(
        Math.min(c.expectedDip, levelBeforeFinal - 0.15),
        3,
      );
      expect(app.audio.calls.fishCatches).toEqual([c.rarity]);
      expect(app.getFishTag()?.hidden).toBe(true);
      expect(app.getFishToast()?.classList.contains('fish-toast--visible')).toBe(true);
      expect(app.getFishToast()?.textContent).toContain(`+${expectedScore}`);
      expect(app.getFishToast()?.textContent).toContain('¡Nuevo!');
      expect(FISH_RARITY_CONFIG[c.rarity].scorePerChar).toBe(c.expectedRate);

      app.cleanup();
      handle = null;
    }
  });

  it('forgives a single reflexive Space immediately after a Catch when stream cursor is at index 0, and rejects a second Space', () => {
    handle = mountTestApp({ seed: 77 });
    const app = handle;

    // Complete first word so stream cursor returns to index 0 of second word
    const firstWord = app.getActiveWordText();
    app.typeText(`${firstWord} `);
    const secondWord = app.getActiveWordText();
    expect(app.getActiveCharElement()?.dataset.char).toBe(secondWord[0]);

    const fish = advanceUntilFishSpawns(app);
    app.pressKey('Tab');
    app.typeText(fish.word);
    expect(getHudCatches(app.container)).toBe(1);

    const mistakesBefore = app.audio.calls.mistakes;
    // First reflexive Space is forgiven cleanly
    app.pressKey(' ');
    expect(app.audio.calls.mistakes).toBe(mistakesBefore);
    expect(app.getActiveCharElement()?.dataset.mistake).toBeUndefined();

    // Second Space IS a normal Mistake
    app.pressKey(' ');
    expect(app.audio.calls.mistakes).toBe(mistakesBefore + 1);
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
  });

  it('spooks fish on wrong keystroke with ZERO Mistake penalty (Wave unchanged, Streak intact, flee audio plays)', () => {
    handle = mountTestApp({ seed: 55 });
    const app = handle;

    // Complete one word so Streak is 1
    app.typeText(`${app.getActiveWordText()} `);
    expect(getHudStreak(app.container)).toBe(1);

    const fish = advanceUntilFishSpawns(app);
    app.pressKey('Tab');

    const levelBefore = app.waveRenderer.latestState?.level ?? 0;
    const mistakesBefore = app.audio.calls.mistakes;
    const wrongChar = fish.word[0] === 'z' ? 'x' : 'z';

    app.pressKey(wrongChar);

    expect(app.getFishTag()?.dataset.fishPhase).toBe('fleeing');
    expect(app.getFishTag()?.dataset.fishLocked).toBe('false');
    expect(app.waveRenderer.latestState?.level).toBe(levelBefore);
    expect(getHudStreak(app.container)).toBe(1);
    expect(app.audio.calls.mistakes).toBe(mistakesBefore);
    expect(app.audio.calls.fishFlees).toBe(1);
    expect(app.waveRenderer.events).toContainEqual(
      expect.objectContaining({ type: 'fishSpooked', rarity: fish.rarity }),
    );
    expect(app.waveRenderer.events.filter((e) => e.type === 'mistake')).toHaveLength(0);
  });

  it('unlocks cleanly with zero Mistake or Streak penalty when a locked fish escapes off-screen', () => {
    // Low random rolls guarantee a fast first spawn (~4s) and fast Common fish (~6.85s -> ~11.4s locked)
    handle = mountTestApp({
      adapters: {
        random: { next: () => 0.05 },
      },
    });
    const app = handle;

    const firstWord = app.getActiveWordText();
    app.typeText(`${firstWord} `);
    expect(getHudStreak(app.container)).toBe(1);

    const secondWord = app.getActiveWordText();
    app.typeText(secondWord.slice(0));
    app.pressKey(' ');
    const fish = advanceUntilFishSpawns(app);

    // Let the fish swim near the exit edge while player keeps typing Stream words
    for (let i = 0; i < 50; i++) {
      if ((app.waveRenderer.latestState?.level ?? 0) > 0.4) {
        const w = app.getActiveWordText();
        app.typeText(`${w} `);
      }
      app.clock.stepFrame(100);
    }
    const pausedWord = app.getActiveWordText();
    app.pressKey(pausedWord[0]);
    const streakBeforeLock = getHudStreak(app.container);

    // Now lock onto the fish right before it exits
    app.pressKey('Tab');
    expect(app.getFishTag()?.dataset.fishLocked).toBe('true');

    if (fish.word.length > 1) {
      app.pressKey(fish.word[0]);
    }

    let escaped = false;
    for (let i = 0; i < 80; i++) {
      app.clock.stepFrame(100);
      if (app.waveRenderer.events.some((e) => e.type === 'fishEscaped')) {
        escaped = true;
        break;
      }
      if (app.waveRenderer.latestState?.runState === 'ended') {
        break;
      }
    }

    expect(escaped).toBe(true);
    expect(app.audio.calls.mistakes).toBe(0);
    expect(getHudStreak(app.container)).toBe(streakBeforeLock);
    expect(
      app.container.querySelector('[data-word-stream]')?.getAttribute('data-stream-paused'),
    ).toBe('false');
    expect(app.getActiveWordText()).toBe(pausedWord);
    expect(app.getActiveCharElement()?.dataset.char).toBe(pausedWord[1]);
  });

  it('persists shared Fish Collection across Accent Modes, renders Colección modal & Results ¡Nuevo!, and degrades gracefully on bad storage', () => {
    const sharedStorage = createMemoryStorage();
    let useRarityRoll = false;
    handle = mountTestApp({
      adapters: {
        storage: sharedStorage,
        random: { next: () => (useRarityRoll ? 0.1 : 0.05) },
      },
    });
    let app = handle;

    // Collection button enabled in idle, disabled during running
    expect(app.getCollectionButton()?.disabled).toBe(false);
    expect(app.getCollectionButton()?.textContent).toBe('Colección (0/12)');

    // Open and close Colección modal with Escape without restarting
    app.getCollectionButton()?.click();
    expect(app.getCollectionModal()?.hidden).toBe(false);
    app.pressKey('Escape');
    expect(app.getCollectionModal()?.hidden).toBe(true);

    // Catch a Common fish in Relaxed mode
    app.container.querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')?.click();
    startRun(app);
    expect(app.getCollectionButton()?.disabled).toBe(true);
    useRarityRoll = true;
    const caughtFish = advanceUntilFishSpawns(app);
    app.pressKey('Tab');
    app.typeText(caughtFish.word);

    // End run and verify Results catches list with ¡Nuevo! badge
    app.clock.advance(50_000);
    expect(app.waveRenderer.latestState?.runState).toBe('ended');
    const resultCatches = app.container.querySelector('[data-result-catches]');
    expect(resultCatches?.getAttribute('hidden')).toBeNull();
    expect(resultCatches?.querySelector('[data-new-discovery="true"]')?.textContent).toBe(
      '¡Nuevo!',
    );
    expect(app.getCollectionButton()?.disabled).toBe(false);
    expect(app.getCollectionButton()?.textContent).toBe('Colección (1/12)');

    app.cleanup();
    handle = null;

    // Remount in default Strict mode with same storage: Collection persists across Accent Modes!
    handle = mountTestApp({ adapters: { storage: sharedStorage } });
    app = handle;
    expect(app.getCollectionButton()?.textContent).toBe('Colección (1/12)');
    app.getCollectionButton()?.click();
    const discoveredCard = app.container.querySelector(
      `[data-species-card="${caughtFish.species}"]`,
    );
    expect(discoveredCard?.getAttribute('data-discovered')).toBe('true');
    const lockedRareCard = app.container.querySelector('[data-species-card="pez-espada"]');
    expect(lockedRareCard?.getAttribute('data-discovered')).toBe('false');
    expect(lockedRareCard?.textContent).toContain('Aparece en modo Estrictas');
    app.cleanup();
    handle = null;

    // Degrades gracefully with throwing storage
    const throwingStorage: StorageAdapter = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota exceeded');
      },
    };
    expect(() => {
      handle = mountTestApp({ adapters: { storage: throwingStorage } });
      expect(handle.getCollectionButton()?.textContent).toBe('Colección (0/12)');
      startRun(handle);
      const fish = advanceUntilFishSpawns(handle);
      handle.pressKey('Tab');
      handle.typeText(fish.word);
    }).not.toThrow();
  });
});
