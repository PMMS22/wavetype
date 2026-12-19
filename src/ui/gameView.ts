import { clamp } from '../domain/math';
import type { RunSnapshot } from '../domain/runEngine';
import type { AccentMode } from '../types';
import { createMobileNotice } from './mobileNotice';
import { createResultsView } from './resultsView';

export interface GameViewCallbacks {
  onRestart: () => void;
  onAccentModeChange: (mode: AccentMode) => void;
  onToggleMute: () => void;
}

export interface GameView {
  readonly canvas: HTMLCanvasElement;
  readonly typingInput: HTMLInputElement;
  update(snapshot: RunSnapshot): void;
  updateAtmosphere(danger: number): void;
  setMuted(muted: boolean): void;
  setCapsLockActive(active: boolean): void;
  focusTypingInput(): void;
  clearTypingInput(): void;
  isMobileNoticeActive(): boolean;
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

  const typingInput = document.createElement('input');
  typingInput.type = 'text';
  typingInput.className = 'typing-input';
  typingInput.dataset.typingInput = '';
  typingInput.autocomplete = 'off';
  typingInput.setAttribute('autocorrect', 'off');
  typingInput.setAttribute('autocapitalize', 'off');
  typingInput.spellcheck = false;
  typingInput.tabIndex = -1;
  typingInput.setAttribute('aria-hidden', 'true');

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
      callbacks.onAccentModeChange(option.mode);
      focusTypingInput();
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
    focusTypingInput();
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
    focusTypingInput();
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

  const streamLinesEl = document.createElement('div');
  streamLinesEl.className = 'word-stream-lines';
  streamLinesEl.dataset.wordStreamLines = '';
  streamEl.append(streamLinesEl);

  const handleScrollAnimationEnd = (event: AnimationEvent): void => {
    if (event.target === streamLinesEl && event.animationName === 'stream-scroll-up') {
      streamLinesEl.classList.remove('word-stream-lines--scrolling');
    }
  };
  streamLinesEl.addEventListener('animationend', handleScrollAnimationEnd);

  const startHint = document.createElement('p');
  startHint.className = 'start-hint';
  startHint.dataset.startHint = '';
  startHint.textContent = 'Empieza a escribir para comenzar';

  stage.append(capsLockBadge, streamEl, startHint);

  const resultsView = createResultsView(callbacks.onRestart);

  const mobileNotice = createMobileNotice();

  const focusTypingInput = (): void => {
    if (mobileNotice.isActive() || root.dataset.runState === 'ended') {
      return;
    }
    typingInput.focus({ preventScroll: true });
  };

  const clearTypingInput = (): void => {
    typingInput.value = '';
  };

  const handleRootClick = (event: MouseEvent): void => {
    const target = event.target;
    if (target instanceof Element && target.closest('button')) {
      return;
    }
    focusTypingInput();
  };
  root.addEventListener('click', handleRootClick);

  overlay.append(hud, stage, resultsView.element);
  root.append(canvas, typingInput, overlay, mobileNotice.element);
  container.append(root);

  let lastMistakeNonce = 0;
  let lastScrollCount = 0;

  const applyCharState = (
    el: HTMLSpanElement,
    isCompleted: boolean,
    isActive: boolean,
    mistakeActive: boolean,
    shouldPulseMistake: boolean,
  ): void => {
    if (isCompleted) {
      el.dataset.charState = 'correct';
      el.classList.add('char--correct');
    } else if (isActive) {
      el.dataset.charState = 'active';
      el.classList.add('char--active');
      if (mistakeActive) {
        el.dataset.mistake = 'true';
        el.classList.add('char--mistake');
        if (shouldPulseMistake) {
          el.classList.add('char--shake');
        }
      }
    } else {
      el.dataset.charState = 'pending';
      el.classList.add('char--pending');
    }
  };

  const renderWordStream = (snapshot: RunSnapshot): void => {
    const { stream, mistakeActive, mistakeNonce } = snapshot;

    const fragment = document.createDocumentFragment();
    const shouldPulseMistake = mistakeActive && mistakeNonce > lastMistakeNonce;
    lastMistakeNonce = mistakeNonce;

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

          applyCharState(
            charEl,
            wordSnap.isCompleted || (wordSnap.isActive && charIdx < wordSnap.cursorIndex),
            wordSnap.isActive && charIdx === wordSnap.cursorIndex,
            mistakeActive,
            shouldPulseMistake,
          );

          wordEl.append(charEl);
        }

        if (wordIdx < line.words.length - 1 || wordSnap.isAtWordEnd) {
          const spaceEl = document.createElement('span');
          spaceEl.className = 'char char--space';
          spaceEl.dataset.char = ' ';
          spaceEl.dataset.charKind = 'space';
          spaceEl.textContent = '\u00a0';

          applyCharState(
            spaceEl,
            wordSnap.isCompleted,
            wordSnap.isActive && wordSnap.isAtWordEnd,
            mistakeActive,
            shouldPulseMistake,
          );

          wordEl.append(spaceEl);
        }

        lineEl.append(wordEl);
      });

      fragment.append(lineEl);
    });

    streamLinesEl.replaceChildren(fragment);

    streamEl.dataset.scrollCount = String(stream.scrollCount);
    if (stream.scrollCount > lastScrollCount) {
      lastScrollCount = stream.scrollCount;
      streamLinesEl.classList.remove('word-stream-lines--scrolling');
      void streamLinesEl.offsetWidth;
      streamLinesEl.classList.add('word-stream-lines--scrolling');
    } else if (stream.scrollCount === 0 && lastScrollCount !== 0) {
      lastScrollCount = 0;
      streamLinesEl.classList.remove('word-stream-lines--scrolling');
    }
  };

  let lastStormBand = '';

  const updateAtmosphere = (danger: number): void => {
    const clamped = clamp(danger, 0, 1);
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
    streamLinesEl.removeEventListener('animationend', handleScrollAnimationEnd);
    root.removeEventListener('click', handleRootClick);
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
    typingInput,
    update,
    updateAtmosphere,
    setMuted: applyMuteState,
    setCapsLockActive,
    focusTypingInput,
    clearTypingInput,
    isMobileNoticeActive: () => mobileNotice.isActive(),
    dispose,
  };
}
