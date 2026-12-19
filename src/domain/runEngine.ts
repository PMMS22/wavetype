import type {
  AccentMode,
  RandomAdapter,
  RunState,
  StorageAdapter,
  WaveRenderState,
  WaveVisualEvent,
} from '../types';
import { createScoring, type ScoringSnapshot } from './scoring';
import { createWavePhysics } from './wavePhysics';
import { createWordBank } from './wordBank';
import { createWordStream, type WordStreamSnapshot } from './wordStream';
import { createStreamTargetResolver } from './wordTarget';

export interface RunSnapshot {
  readonly runState: RunState;
  readonly accentMode: AccentMode;
  readonly elapsedMs: number;
  readonly wave: WaveRenderState;
  readonly stream: WordStreamSnapshot;
  readonly errorActive: boolean;
  readonly errorNonce: number;
  readonly scoring: ScoringSnapshot;
}

export interface RunEngine {
  getSnapshot(): RunSnapshot;
  handleCharInput(char: string): void;
  tick(dtMs: number): void;
  restart(): void;
  setAccentMode(mode: AccentMode): void;
  subscribe(listener: (event: WaveVisualEvent) => void): () => void;
}

export function createRunEngine(
  random: RandomAdapter,
  storage?: StorageAdapter,
): RunEngine {
  let runState: RunState = 'idle';
  let accentMode: AccentMode = 'strict';
  let elapsedMs = 0;
  let wordsCompleted = 0;
  let errorActive = false;
  let errorNonce = 0;

  const wordBank = createWordBank(random);
  const wordStream = createWordStream(wordBank, () => ({ elapsedMs, wordsCompleted }));
  const targetResolver = createStreamTargetResolver(() => wordStream.getActiveTarget());
  const wavePhysics = createWavePhysics();
  const scoring = createScoring(storage, 'strict');
  const listeners = new Set<(event: WaveVisualEvent) => void>();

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
  });

  const endRun = (): void => {
    if (runState === 'ended') return;
    runState = 'ended';
    errorActive = false;
    scoring.onRunEnded(accentMode, elapsedMs);
    emit({ type: 'runEnded' });
  };

  return {
    getSnapshot(): RunSnapshot {
      return {
        runState,
        accentMode,
        elapsedMs,
        wave: getWaveRenderState(),
        stream: wordStream.getSnapshot(),
        errorActive,
        errorNonce,
        scoring: scoring.getSnapshot(elapsedMs),
      };
    },
    handleCharInput(char: string): void {
      if (runState === 'ended') return;

      if (runState === 'idle') {
        if (char === ' ') return;
        runState = 'running';
        emit({ type: 'runStarted' });
      }

      const target = targetResolver.resolve(char, accentMode);
      if (!target) return;

      const result = target.handleInput(char, accentMode);
      switch (result.kind) {
        case 'charMatch':
          errorActive = false;
          scoring.onCorrectChar();
          wavePhysics.onCorrectChar();
          emit({ type: 'correctChar' });
          break;
        case 'wordComplete':
          errorActive = false;
          wordsCompleted++;
          scoring.onWordComplete(result.word, result.flawless);
          wavePhysics.onWordComplete();
          emit({ type: 'wordCompleted' });
          break;
        case 'mistake':
          errorActive = true;
          errorNonce++;
          scoring.onMistake();
          wavePhysics.onMistake();
          emit({ type: 'mistake' });
          if (wavePhysics.isSubmerged()) {
            endRun();
          }
          break;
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
      }
    },
    restart(): void {
      runState = 'idle';
      elapsedMs = 0;
      wordsCompleted = 0;
      errorActive = false;
      wavePhysics.reset();
      wordStream.reset({ elapsedMs: 0, wordsCompleted: 0 });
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
