import type {
  AccentMode,
  FishRarity,
  FishSpeciesId,
  RandomAdapter,
  RunState,
  StorageAdapter,
  WaveRenderState,
  WaveVisualEvent,
} from '../types';
import { createFishCollection, type FishCollectionSnapshot } from './fishCollection';
import { createFishSpawner, type FishSnapshot } from './fishSpawner';
import { createScoring, type ScoringSnapshot } from './scoring';
import { createWavePhysics } from './wavePhysics';
import { createWordBank } from './wordBank';
import { createWordStream, type WordStreamSnapshot } from './wordStream';
import { createStreamTargetResolver } from './wordTarget';

export interface RunCatchEntry {
  readonly speciesId: FishSpeciesId;
  readonly rarity: FishRarity;
  readonly count: number;
  readonly isNewDiscovery: boolean;
}

export interface RunSnapshot {
  readonly runState: RunState;
  readonly accentMode: AccentMode;
  readonly elapsedMs: number;
  readonly wave: WaveRenderState;
  readonly stream: WordStreamSnapshot;
  readonly mistakeActive: boolean;
  readonly mistakeNonce: number;
  readonly scoring: ScoringSnapshot;
  readonly activeFish: FishSnapshot | null;
  readonly isFishLocked: boolean;
  readonly runCatches: readonly RunCatchEntry[];
  readonly totalRunCatches: number;
  readonly collection: FishCollectionSnapshot;
}

export interface RunEngine {
  getSnapshot(): RunSnapshot;
  handleCharInput(char: string): void;
  toggleFishLock(): boolean;
  tick(dtMs: number): void;
  restart(): void;
  setAccentMode(mode: AccentMode): void;
  subscribe(listener: (event: WaveVisualEvent) => void): () => void;
}

export function createRunEngine(random: RandomAdapter, storage?: StorageAdapter): RunEngine {
  let runState: RunState = 'idle';
  let accentMode: AccentMode = 'strict';
  let elapsedMs = 0;
  let wordsCompleted = 0;
  let mistakeActive = false;
  let mistakeNonce = 0;

  const wordBank = createWordBank(random);
  const wordStream = createWordStream(wordBank, () => ({ elapsedMs, wordsCompleted }));
  const fishSpawner = createFishSpawner(random, wordBank);
  const fishCollection = createFishCollection(storage);
  const targetResolver = createStreamTargetResolver(() => wordStream.getActiveTarget());
  const wavePhysics = createWavePhysics();
  const scoring = createScoring(storage, 'strict');
  const listeners = new Set<(event: WaveVisualEvent) => void>();

  let forgiveNextLeadingSpace = false;
  let totalRunCatches = 0;
  const runCatchMap = new Map<
    FishSpeciesId,
    { rarity: FishRarity; count: number; isNewDiscovery: boolean }
  >();

  const emit = (event: WaveVisualEvent): void => {
    for (const listener of listeners) {
      listener(event);
    }
  };

  const getWaveRenderState = (): WaveRenderState => ({
    level: wavePhysics.getLevel(),
    danger: wavePhysics.getDanger(),
    runState,
    elapsedMs,
    fish: fishSpawner.getRenderState(),
  });

  const getRunCatchesSnapshot = (): RunCatchEntry[] =>
    Array.from(runCatchMap.entries()).map(([speciesId, entry]) => ({
      speciesId,
      rarity: entry.rarity,
      count: entry.count,
      isNewDiscovery: entry.isNewDiscovery,
    }));

  const recordRunCatch = (
    speciesId: FishSpeciesId,
    rarity: FishRarity,
    isNewDiscovery: boolean,
  ): void => {
    totalRunCatches++;
    const existing = runCatchMap.get(speciesId);
    if (existing) {
      existing.count++;
      existing.isNewDiscovery = existing.isNewDiscovery || isNewDiscovery;
    } else {
      runCatchMap.set(speciesId, { rarity, count: 1, isNewDiscovery });
    }
  };

  const endRun = (): void => {
    if (runState === 'ended') return;
    runState = 'ended';
    mistakeActive = false;
    forgiveNextLeadingSpace = false;
    if (targetResolver.isLockedOnFish()) {
      fishSpawner.setLocked(false);
      targetResolver.clearLock();
    }
    scoring.onRunEnded(accentMode);
    emit({ type: 'runEnded' });
    if (scoring.getSnapshot(elapsedMs).isNewHighScore) {
      emit({ type: 'newHighScore' });
    }
  };

  return {
    getSnapshot(): RunSnapshot {
      return {
        runState,
        accentMode,
        elapsedMs,
        wave: getWaveRenderState(),
        stream: wordStream.getSnapshot(),
        mistakeActive,
        mistakeNonce,
        scoring: scoring.getSnapshot(elapsedMs),
        activeFish: fishSpawner.getSnapshot(),
        isFishLocked: targetResolver.isLockedOnFish(),
        runCatches: getRunCatchesSnapshot(),
        totalRunCatches,
        collection: fishCollection.getSnapshot(),
      };
    },
    toggleFishLock(): boolean {
      if (runState !== 'running') return false;
      forgiveNextLeadingSpace = false;

      if (targetResolver.isLockedOnFish()) {
        const fish = fishSpawner.getSnapshot();
        fishSpawner.setLocked(false);
        targetResolver.clearLock();
        if (fish) {
          emit({ type: 'fishUnlocked', speciesId: fish.speciesId, rarity: fish.rarity });
        }
        return true;
      }

      const fishTarget = fishSpawner.getTarget();
      if (!fishTarget) {
        return false;
      }
      fishSpawner.setLocked(true);
      targetResolver.lockOn(fishTarget);
      emit({ type: 'fishLocked', speciesId: fishTarget.speciesId, rarity: fishTarget.rarity });
      return true;
    },
    handleCharInput(char: string): void {
      if (runState === 'ended') return;

      if (runState === 'idle') {
        if (char === ' ') return;
        runState = 'running';
        emit({ type: 'runStarted' });
      }

      if (forgiveNextLeadingSpace) {
        forgiveNextLeadingSpace = false;
        if (
          char === ' ' &&
          !targetResolver.isLockedOnFish() &&
          wordStream.getActiveTarget().cursorIndex === 0
        ) {
          return;
        }
      }

      const target = targetResolver.resolve(char, accentMode);
      if (!target) return;

      if (target.kind === 'fish') {
        const fishSnap = fishSpawner.getSnapshot();
        const result = target.handleInput(char, accentMode);
        switch (result.kind) {
          case 'charMatch':
            scoring.onCorrectChar();
            wavePhysics.onCorrectChar();
            emit({ type: 'correctChar' });
            break;
          case 'wordComplete': {
            if (!fishSnap) break;
            const { speciesId, rarity } = fishSnap;
            const scoreAwarded = scoring.onFishCatch(result.word, rarity);
            wavePhysics.onFishCatch(rarity);
            const { isNewDiscovery } = fishCollection.recordCatch(speciesId);
            recordRunCatch(speciesId, rarity, isNewDiscovery);
            targetResolver.clearLock();
            fishSpawner.markCaught();
            if (wordStream.getActiveTarget().cursorIndex === 0) {
              forgiveNextLeadingSpace = true;
            }
            emit({
              type: 'fishCaught',
              speciesId,
              rarity,
              word: result.word,
              scoreAwarded,
              isNewDiscovery,
            });
            break;
          }
          case 'fishSpooked':
            targetResolver.clearLock();
            fishSpawner.spook();
            if (fishSnap) {
              emit({ type: 'fishSpooked', speciesId: fishSnap.speciesId, rarity: fishSnap.rarity });
            }
            break;
          case 'mistake':
          case 'ignored':
            break;
        }
        return;
      }

      const result = target.handleInput(char, accentMode);
      switch (result.kind) {
        case 'charMatch':
          mistakeActive = false;
          scoring.onCorrectChar();
          wavePhysics.onCorrectChar();
          emit({ type: 'correctChar' });
          break;
        case 'wordComplete':
          mistakeActive = false;
          wordsCompleted++;
          targetResolver.clearLock();
          scoring.onWordComplete(result.word, result.flawless);
          wavePhysics.onWordComplete();
          emit({ type: 'wordCompleted' });
          break;
        case 'mistake':
          mistakeActive = true;
          mistakeNonce++;
          scoring.onMistake();
          wavePhysics.onMistake();
          emit({ type: 'mistake' });
          if (wavePhysics.isSubmerged()) {
            endRun();
          }
          break;
        case 'fishSpooked':
        case 'ignored':
          break;
      }
    },
    tick(dtMs: number): void {
      if (runState !== 'running' || dtMs <= 0) return;
      elapsedMs += dtMs;
      wavePhysics.tick(dtMs, elapsedMs, wordsCompleted);
      if (wavePhysics.isSubmerged()) {
        endRun();
        return;
      }
      const fishEvent = fishSpawner.tick(dtMs, { elapsedMs, wordsCompleted, accentMode });
      if (fishEvent) {
        if (fishEvent.type === 'spawned') {
          emit({
            type: 'fishSpawned',
            speciesId: fishEvent.speciesId,
            rarity: fishEvent.rarity,
            word: fishEvent.word,
          });
        } else if (fishEvent.type === 'escaped') {
          if (targetResolver.isLockedOnFish()) {
            targetResolver.clearLock();
          }
          emit({
            type: 'fishEscaped',
            speciesId: fishEvent.speciesId,
            rarity: fishEvent.rarity,
          });
        }
      }
    },
    restart(): void {
      runState = 'idle';
      elapsedMs = 0;
      wordsCompleted = 0;
      mistakeActive = false;
      forgiveNextLeadingSpace = false;
      totalRunCatches = 0;
      runCatchMap.clear();
      wavePhysics.reset();
      wordStream.reset({ elapsedMs: 0, wordsCompleted: 0 });
      fishSpawner.reset();
      targetResolver.clearLock();
      scoring.reset(accentMode);
      emit({ type: 'runReset' });
    },
    setAccentMode(mode: AccentMode): void {
      if (accentMode === mode) return;
      accentMode = mode;
      this.restart();
    },
    subscribe(listener: (event: WaveVisualEvent) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
