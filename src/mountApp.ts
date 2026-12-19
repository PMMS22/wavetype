import { createBrowserClock } from './adapters/browserClock';
import { createBrowserRandom } from './adapters/browserRandom';
import { createBrowserStorage, readStorageItem, writeStorageItem } from './adapters/browserStorage';
import { createCanvasWaveRenderer } from './adapters/canvasWaveRenderer';
import { createWebAudioAdapter } from './adapters/webAudioAdapter';
import { isCapsLockActive, normalizeCommittedText, normalizeKeyEvent } from './domain/orthography';
import { createRunEngine } from './domain/runEngine';
import type { AccentMode, AppAdapters, MountedApp, StorageAdapter, WaveVisualEvent } from './types';
import { createGameView } from './ui/gameView';

const MUTE_STORAGE_KEY = 'wavetype:muted';
const RESULTS_RESTART_GUARD_MS = 500;

function readMutedPreference(storage: StorageAdapter, fallback: boolean): boolean {
  const raw = readStorageItem(storage, MUTE_STORAGE_KEY);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

function writeMutedPreference(storage: StorageAdapter, muted: boolean): void {
  writeStorageItem(storage, MUTE_STORAGE_KEY, String(muted));
}

function resolveAdapters(overrides?: Partial<AppAdapters>): AppAdapters {
  return {
    clock: overrides?.clock ?? createBrowserClock(),
    storage: overrides?.storage ?? createBrowserStorage(),
    random: overrides?.random ?? createBrowserRandom(),
    audio: overrides?.audio ?? createWebAudioAdapter(),
    waveRenderer: overrides?.waveRenderer ?? createCanvasWaveRenderer(),
  };
}

export function mountApp(
  container: HTMLElement,
  adapterOverrides?: Partial<AppAdapters>,
): MountedApp {
  const adapters = resolveAdapters(adapterOverrides);
  const engine = createRunEngine(adapters.random, adapters.storage);

  let isComposingInput = false;

  const handleRestart = (): void => {
    isComposingInput = false;
    view.closeCollection();
    view.clearTypingInput();
    engine.restart();
    syncUIAndWave();
    view.focusTypingInput();
  };

  const handleAccentModeChange = (mode: AccentMode): void => {
    isComposingInput = false;
    view.closeCollection();
    view.clearTypingInput();
    engine.setAccentMode(mode);
    syncUIAndWave();
    view.focusTypingInput();
  };

  let muted = readMutedPreference(adapters.storage, adapters.audio.isMuted());
  adapters.audio.setMuted(muted);

  const handleToggleMute = (): void => {
    muted = !muted;
    adapters.audio.setMuted(muted);
    writeMutedPreference(adapters.storage, muted);
    if (!muted) {
      adapters.audio.unlock?.();
    }
    view.setMuted(muted);
    view.focusTypingInput();
  };

  const view = createGameView(container, {
    onRestart: handleRestart,
    onAccentModeChange: handleAccentModeChange,
    onToggleMute: handleToggleMute,
  });
  view.setMuted(muted);
  adapters.waveRenderer.mount(view.canvas);

  const syncUIAndWave = (): void => {
    const snapshot = engine.getSnapshot();
    view.update(snapshot);
    adapters.waveRenderer.render(snapshot.wave);
  };

  let endedAtMs: number | null = null;

  const unsubscribeEngine = engine.subscribe((event: WaveVisualEvent) => {
    adapters.waveRenderer.onEvent(event);
    if (event.type === 'runEnded') {
      endedAtMs = adapters.clock.now();
    } else if (event.type === 'runReset' || event.type === 'runStarted') {
      endedAtMs = null;
    } else if (event.type === 'fishCaught') {
      view.showFishCatchToast(
        event.speciesId,
        event.rarity,
        event.scoreAwarded,
        event.isNewDiscovery,
      );
    }
    if (adapters.audio.isMuted()) {
      return;
    }
    switch (event.type) {
      case 'correctChar':
        adapters.audio.playKeystroke();
        break;
      case 'mistake':
        adapters.audio.playMistake();
        break;
      case 'wordCompleted':
        adapters.audio.playWordComplete();
        break;
      case 'fishCaught':
        adapters.audio.playFishCatch(event.rarity);
        break;
      case 'fishSpooked':
        adapters.audio.playFishFlee();
        break;
      case 'runEnded':
        adapters.audio.playDefeat();
        break;
      case 'runStarted':
      case 'newHighScore':
      case 'runReset':
      case 'fishSpawned':
      case 'fishLocked':
      case 'fishUnlocked':
      case 'fishEscaped':
        break;
    }
  });

  const submitCommittedText = (rawText: string): void => {
    if (
      view.isMobileNoticeActive() ||
      view.isCollectionOpen() ||
      engine.getSnapshot().runState === 'ended'
    ) {
      return;
    }
    const chars = normalizeCommittedText(rawText);
    if (chars.length === 0) {
      return;
    }
    adapters.audio.unlock?.();
    for (const ch of chars) {
      engine.handleCharInput(ch);
      if (engine.getSnapshot().runState === 'ended') {
        break;
      }
    }
    syncUIAndWave();
  };

  const flushTypingInput = (fallbackData?: string | null): void => {
    const value = view.typingInput.value;
    view.clearTypingInput();
    const text = value.length > 0 ? value : (fallbackData ?? '');
    if (text.length > 0) {
      submitCommittedText(text);
    }
  };

  const handleCompositionStart = (): void => {
    isComposingInput = true;
  };

  const handleCompositionEnd = (event: CompositionEvent): void => {
    isComposingInput = false;
    flushTypingInput(event.data);
  };

  const handleInput = (event: Event): void => {
    if (
      view.isMobileNoticeActive() ||
      view.isCollectionOpen() ||
      engine.getSnapshot().runState === 'ended'
    ) {
      view.clearTypingInput();
      return;
    }
    const inputEvent = event as InputEvent;
    if (isComposingInput || inputEvent.isComposing) {
      return;
    }
    if (inputEvent.inputType === 'insertFromPaste' || inputEvent.inputType === 'insertFromDrop') {
      view.clearTypingInput();
      return;
    }
    const fallbackData = inputEvent.inputType === 'insertText' ? inputEvent.data : null;
    flushTypingInput(fallbackData);
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (view.isMobileNoticeActive()) {
      return;
    }
    view.setCapsLockActive(isCapsLockActive(event));

    if (view.isCollectionOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        view.closeCollection();
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      handleRestart();
      return;
    }

    if (engine.getSnapshot().runState === 'ended') {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (
          !event.repeat &&
          endedAtMs !== null &&
          adapters.clock.now() - endedAtMs >= RESULTS_RESTART_GUARD_MS
        ) {
          handleRestart();
        }
      }
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      if (!event.repeat && engine.getSnapshot().runState === 'running') {
        adapters.audio.unlock?.();
        engine.toggleFishLock();
        syncUIAndWave();
      }
      view.focusTypingInput();
      return;
    }

    if (event.target === view.typingInput) {
      return;
    }

    const normalized = normalizeKeyEvent(event);
    if (normalized.kind === 'ignore') {
      return;
    }

    if (normalized.char === ' ') {
      event.preventDefault();
    }

    adapters.audio.unlock?.();
    engine.handleCharInput(normalized.char);
    syncUIAndWave();
    if (!view.isMobileNoticeActive() && !(event.target instanceof HTMLButtonElement)) {
      view.focusTypingInput();
    }
  };

  const handleKeyUp = (event: KeyboardEvent): void => {
    if (view.isMobileNoticeActive()) {
      return;
    }
    view.setCapsLockActive(isCapsLockActive(event));
  };

  const handleWindowFocus = (): void => {
    if (
      view.isMobileNoticeActive() ||
      view.isCollectionOpen() ||
      engine.getSnapshot().runState === 'ended'
    ) {
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && container.contains(active)) {
      return;
    }
    view.focusTypingInput();
  };

  const handleResize = (): void => {
    adapters.waveRenderer.resize?.();
    adapters.waveRenderer.render(engine.getSnapshot().wave);
  };

  view.typingInput.addEventListener('compositionstart', handleCompositionStart);
  view.typingInput.addEventListener('compositionend', handleCompositionEnd);
  view.typingInput.addEventListener('input', handleInput);
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('focus', handleWindowFocus);
  window.addEventListener('resize', handleResize);

  // Initial paint at resting state
  syncUIAndWave();
  view.focusTypingInput();

  let disposed = false;
  let lastFrameMs = adapters.clock.now();
  let frameId = 0;

  const onFrame = (nowMs: number): void => {
    if (disposed) return;
    const dtMs = Math.max(0, nowMs - lastFrameMs);
    lastFrameMs = nowMs;

    const prevSnapshot = engine.getSnapshot();
    const prevState = prevSnapshot.runState;
    const prevFishLocked = prevSnapshot.isFishLocked;
    engine.tick(dtMs);
    const nextSnapshot = engine.getSnapshot();

    adapters.waveRenderer.render(nextSnapshot.wave);
    view.updateAtmosphere(nextSnapshot.wave.danger);
    view.updateFish(nextSnapshot);
    if (nextSnapshot.runState !== prevState || nextSnapshot.isFishLocked !== prevFishLocked) {
      view.update(nextSnapshot);
    }

    frameId = adapters.clock.requestFrame(onFrame);
  };

  frameId = adapters.clock.requestFrame(onFrame);

  return {
    unmount(): void {
      if (disposed) return;
      disposed = true;
      adapters.clock.cancelFrame(frameId);
      view.typingInput.removeEventListener('compositionstart', handleCompositionStart);
      view.typingInput.removeEventListener('compositionend', handleCompositionEnd);
      view.typingInput.removeEventListener('input', handleInput);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('resize', handleResize);
      unsubscribeEngine();
      adapters.waveRenderer.dispose();
      adapters.audio.dispose?.();
      view.dispose();
    },
  };
}
