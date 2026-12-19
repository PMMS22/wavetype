import { createBrowserClock } from './adapters/browserClock';
import { createBrowserRandom } from './adapters/browserRandom';
import { createBrowserStorage } from './adapters/browserStorage';
import { createCanvasWaveRenderer } from './adapters/canvasWaveRenderer';
import { createWebAudioAdapter } from './adapters/webAudioAdapter';
import { isCapsLockActive, normalizeKeyEvent } from './domain/orthography';
import { createRunEngine } from './domain/runEngine';
import type { AccentMode, AppAdapters, MountedApp, WaveVisualEvent } from './types';
import { createGameView } from './ui/gameView';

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
  const engine = createRunEngine(adapters.random);

  const handleRestart = (): void => {
    engine.restart();
    syncUIAndWave();
  };

  const handleAccentModeChange = (mode: AccentMode): void => {
    engine.setAccentMode(mode);
    syncUIAndWave();
  };

  const view = createGameView(container, {
    onRestart: handleRestart,
    onAccentModeChange: handleAccentModeChange,
  });
  adapters.waveRenderer.mount(view.canvas);

  const syncUIAndWave = (): void => {
    const snapshot = engine.getSnapshot();
    view.update(snapshot);
    adapters.waveRenderer.render(snapshot.wave);
  };

  const unsubscribeEngine = engine.subscribe((event: WaveVisualEvent) => {
    adapters.waveRenderer.onEvent(event);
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
      case 'runEnded':
        adapters.audio.playDefeat();
        break;
      case 'runStarted':
      case 'runReset':
        break;
    }
  });

  const handleKeyDown = (event: KeyboardEvent): void => {
    view.setCapsLockActive(isCapsLockActive(event));

    if (event.key === 'Escape') {
      event.preventDefault();
      handleRestart();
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
  };

  const handleKeyUp = (event: KeyboardEvent): void => {
    view.setCapsLockActive(isCapsLockActive(event));
  };

  const handleResize = (): void => {
    adapters.waveRenderer.resize?.();
    adapters.waveRenderer.render(engine.getSnapshot().wave);
  };

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('resize', handleResize);

  // Initial paint at resting state
  syncUIAndWave();

  let disposed = false;
  let lastFrameMs = adapters.clock.now();
  let frameId = 0;

  const onFrame = (nowMs: number): void => {
    if (disposed) return;
    const dtMs = Math.max(0, nowMs - lastFrameMs);
    lastFrameMs = nowMs;

    const prevState = engine.getSnapshot().runState;
    engine.tick(dtMs);
    const nextSnapshot = engine.getSnapshot();

    adapters.waveRenderer.render(nextSnapshot.wave);
    if (nextSnapshot.runState !== prevState) {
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
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      unsubscribeEngine();
      adapters.waveRenderer.dispose();
      adapters.audio.dispose?.();
      view.dispose();
    },
  };
}
