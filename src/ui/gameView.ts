import type { RunSnapshot } from '../domain/runEngine';
import type { AccentMode } from '../types';
import { createMobileNotice } from './mobileNotice';
import { createResultsView } from './resultsView';

export interface GameViewCallbacks {
  onRestart: () => void;
  onAccentModeChange?: (mode: AccentMode) => void;
  onToggleMute: () => void;
}

export interface GameView {
  readonly canvas: HTMLCanvasElement;
  update(snapshot: RunSnapshot): void;
  updateAtmosphere(danger: number): void;
  setMuted(muted: boolean): void;
  setCapsLockActive(active: boolean): void;
  dispose(): void;
}

const ICON_SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';

const ICON_SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

export function createGameView(
  container: HTMLElement,
  callbacks: GameViewCallbacks,
): GameView {
  const root = document.createElement('div');
  root.className = 'wavetype-app';
  root.dataset.screen = 'game';

  const canvas = document.createElement('canvas');
  canvas.className = 'wave-canvas';
  canvas.dataset.waveCanvas = '';
  canvas.setAttribute('aria-hidden', 'true');

  const overlay = document.createElement('div');
  overlay.className = 'game-overlay';

  const hud = document.createElement('header');
  hud.className = 'hud';
  hud.dataset.hud = '';

  const brand = document.createElement('div');
  brand.className = 'hud-brand';
  brand.textContent = 'wavetype';

  const hudStats = document.createElement('div');
  hudStats.className = 'hud-stats';
  hudStats.dataset.hudStats = '';

  const createHudStat = (
    labelText: string,
    dataAttr: 'hudScore' | 'hudStreak' | 'hudHighScore',
  ): { root: HTMLDivElement; value: HTMLSpanElement } => {
    const stat = document.createElement('div');
    stat.className = 'hud-stat';

    const label = document.createElement('span');
    label.className = 'hud-stat-label';
    label.textContent = labelText;

    const value = document.createElement('span');
    value.className = 'hud-stat-value';
    value.dataset[dataAttr] = '';
    value.textContent = '0';

    stat.append(label, value);
    return { root: stat, value };
  };

  const scoreStat = createHudStat('Puntuación', 'hudScore');
  const streakStat = createHudStat('Racha', 'hudStreak');
  const highScoreStat = createHudStat('Récord', 'hudHighScore');
  hudStats.append(scoreStat.root, streakStat.root, highScoreStat.root);

  const hudControls = document.createElement('div');
  hudControls.className = 'hud-controls';
  hudControls.dataset.hudControls = '';

  const accentModeGroup = document.createElement('div');
  accentModeGroup.className = 'accent-mode-toggle';
  accentModeGroup.dataset.accentModeToggle = '';
  accentModeGroup.setAttribute('role', 'group');
  accentModeGroup.setAttribute('aria-label', 'Modo de tildes');

  const accentModeOptions: ReadonlyArray<{ mode: AccentMode; label: string }> = [
    { mode: 'strict', label: 'Estrictas' },
    { mode: 'relaxed', label: 'Opcionales' },
  ];

  const accentModeButtons = new Map<AccentMode, HTMLButtonElement>();
  const accentModeHandlers = new Map<AccentMode, () => void>();

  for (const option of accentModeOptions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'accent-mode-button';
    button.dataset.accentMode = option.mode;
    button.setAttribute('aria-pressed', String(option.mode === 'strict'));
    button.textContent = option.label;

    const handler = (): void => {
      button.blur();
      callbacks.onAccentModeChange?.(option.mode);
    };
    button.addEventListener('click', handler);
    accentModeButtons.set(option.mode, button);
    accentModeHandlers.set(option.mode, handler);
    accentModeGroup.append(button);
  }

  const muteButton = document.createElement('button');
  muteButton.type = 'button';
  muteButton.className = 'hud-button hud-mute-button';
  muteButton.dataset.action = 'toggle-mute';

  const applyMuteState = (muted: boolean): void => {
    const label = muted ? 'Activar sonido' : 'Silenciar sonido';
    muteButton.setAttribute('aria-pressed', String(muted));
    muteButton.setAttribute('aria-label', label);
    muteButton.title = label;
    muteButton.dataset.muted = String(muted);
    muteButton.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
  };
  applyMuteState(false);

  const handleMuteClick = (): void => {
    muteButton.blur();
    callbacks.onToggleMute();
  };
  muteButton.addEventListener('click', handleMuteClick);

  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.className = 'hud-button';
  restartButton.dataset.action = 'restart';
  restartButton.setAttribute('aria-label', 'Reiniciar partida');
  restartButton.textContent = 'Reiniciar';

  const handleRestartClick = (): void => {
    restartButton.blur();
    callbacks.onRestart();
  };
  restartButton.addEventListener('click', handleRestartClick);

  hudControls.append(accentModeGroup, muteButton, restartButton);
  hud.append(brand, hudStats, hudControls);

  const stage = document.createElement('main');
  stage.className = 'game-stage';
  stage.dataset.gameStage = '';

  const capsLockBadge = document.createElement('div');
  capsLockBadge.className = 'caps-lock-badge';
  capsLockBadge.dataset.capsLockBadge = '';
  capsLockBadge.setAttribute('role', 'status');
  capsLockBadge.setAttribute('aria-live', 'polite');
  capsLockBadge.textContent = 'Bloq Mayús';
  capsLockBadge.hidden = true;

  const streamEl = document.createElement('div');
  streamEl.className = 'word-stream';
  streamEl.dataset.wordStream = '';
  streamEl.setAttribute('role', 'region');
  streamEl.setAttribute('aria-label', 'Flujo de palabras');

  const startHint = document.createElement('p');
  startHint.className = 'start-hint';
  startHint.dataset.startHint = '';
  startHint.textContent = 'Empieza a escribir para comenzar';

  stage.append(capsLockBadge, streamEl, startHint);

  const resultsView = createResultsView(callbacks.onRestart);

  const mobileNotice = createMobileNotice();

  overlay.append(hud, stage, resultsView.element);
  root.append(canvas, overlay, mobileNotice.element);
  container.append(root);

  let lastErrorNonce = 0;
  let lastScrollCount = 0;

  const renderWordStream = (snapshot: RunSnapshot): void => {
    const { stream, errorActive, errorNonce } = snapshot;

    streamEl.dataset.scrollCount = String(stream.scrollCount);
    if (stream.scrollCount > lastScrollCount) {
      lastScrollCount = stream.scrollCount;
      streamEl.classList.remove('word-stream--scrolling');
      void streamEl.offsetWidth;
      streamEl.classList.add('word-stream--scrolling');
    } else if (stream.scrollCount === 0 && lastScrollCount !== 0) {
      lastScrollCount = 0;
      streamEl.classList.remove('word-stream--scrolling');
    }

    const fragment = document.createDocumentFragment();
    const shouldPulseError = errorActive && errorNonce > lastErrorNonce;
    lastErrorNonce = errorNonce;

    stream.lines.forEach((line, lineIdx) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'stream-line';
      lineEl.dataset.streamLine = '';
      lineEl.dataset.lineIndex = String(lineIdx);
      if (lineIdx === stream.activeLineIndex) {
        lineEl.dataset.lineActive = 'true';
      }

      line.words.forEach((wordSnap, wordIdx) => {
        const wordEl = document.createElement('span');
        wordEl.className = 'word';
        wordEl.dataset.word = '';
        wordEl.dataset.wordText = wordSnap.word;
        if (wordSnap.isActive) {
          wordEl.dataset.wordActive = 'true';
        }
        if (wordSnap.isCompleted) {
          wordEl.dataset.wordCompleted = 'true';
        }

        for (let charIdx = 0; charIdx < wordSnap.word.length; charIdx++) {
          const ch = wordSnap.word[charIdx];
          const charEl = document.createElement('span');
          charEl.className = 'char';
          charEl.dataset.char = ch;
          charEl.textContent = ch;

          if (wordSnap.isCompleted || (wordSnap.isActive && charIdx < wordSnap.cursorIndex)) {
            charEl.dataset.charState = 'correct';
            charEl.classList.add('char--correct');
          } else if (wordSnap.isActive && charIdx === wordSnap.cursorIndex) {
            charEl.dataset.charState = 'active';
            charEl.classList.add('char--active');
            if (errorActive) {
              charEl.dataset.error = 'true';
              charEl.classList.add('char--error');
              if (shouldPulseError) {
                charEl.classList.add('char--shake');
              }
            }
          } else {
            charEl.dataset.charState = 'pending';
            charEl.classList.add('char--pending');
          }

          wordEl.append(charEl);
        }

        if (wordIdx < line.words.length - 1 || wordSnap.isAtWordEnd) {
          const spaceEl = document.createElement('span');
          spaceEl.className = 'char char--space';
          spaceEl.dataset.char = ' ';
          spaceEl.dataset.charKind = 'space';
          spaceEl.textContent = '\u00a0';

          if (wordSnap.isCompleted) {
            spaceEl.dataset.charState = 'correct';
            spaceEl.classList.add('char--correct');
          } else if (wordSnap.isActive && wordSnap.isAtWordEnd) {
            spaceEl.dataset.charState = 'active';
            spaceEl.classList.add('char--active');
            if (errorActive) {
              spaceEl.dataset.error = 'true';
              spaceEl.classList.add('char--error');
              if (shouldPulseError) {
                spaceEl.classList.add('char--shake');
              }
            }
          } else {
            spaceEl.dataset.charState = 'pending';
            spaceEl.classList.add('char--pending');
          }

          wordEl.append(spaceEl);
        }

        lineEl.append(wordEl);
      });

      fragment.append(lineEl);
    });

    streamEl.replaceChildren(fragment);
  };

  let lastStormBand = '';

  const updateAtmosphere = (danger: number): void => {
    const clamped = Math.max(0, Math.min(1, danger));
    root.style.setProperty('--storm-danger', clamped.toFixed(3));
    const band = clamped >= 0.65 ? 'storm' : clamped >= 0.25 ? 'rising' : 'calm';
    if (band !== lastStormBand) {
      lastStormBand = band;
      root.dataset.stormLevel = band;
    }
  };

  const update = (snapshot: RunSnapshot): void => {
    root.dataset.screen = snapshot.runState === 'ended' ? 'results' : 'game';
    root.dataset.runState = snapshot.runState;
    root.dataset.activeAccentMode = snapshot.accentMode;
    scoreStat.value.textContent = String(snapshot.scoring.score);
    streakStat.value.textContent = String(snapshot.scoring.streak);
    highScoreStat.value.textContent = String(snapshot.scoring.highScore);
    startHint.hidden = snapshot.runState !== 'idle';
    resultsView.update(snapshot);
    for (const [mode, button] of accentModeButtons) {
      const isSelected = snapshot.accentMode === mode;
      button.setAttribute('aria-pressed', String(isSelected));
      button.classList.toggle('accent-mode-button--active', isSelected);
    }
    updateAtmosphere(snapshot.wave.danger);
    renderWordStream(snapshot);
  };

  const setCapsLockActive = (active: boolean): void => {
    capsLockBadge.hidden = !active;
  };

  const dispose = (): void => {
    for (const [mode, button] of accentModeButtons) {
      const handler = accentModeHandlers.get(mode);
      if (handler) {
        button.removeEventListener('click', handler);
      }
    }
    muteButton.removeEventListener('click', handleMuteClick);
    restartButton.removeEventListener('click', handleRestartClick);
    resultsView.dispose();
    mobileNotice.dispose();
    root.remove();
  };

  return {
    canvas,
    update,
    updateAtmosphere,
    setMuted: applyMuteState,
    setCapsLockActive,
    dispose,
  };
}
