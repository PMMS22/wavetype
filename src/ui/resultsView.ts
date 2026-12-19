import type { RunSnapshot } from '../domain/runEngine';

export interface ResultsView {
  readonly element: HTMLElement;
  update(snapshot: RunSnapshot): void;
  dispose(): void;
}

export function createResultsView(onRestart: () => void): ResultsView {
  const section = document.createElement('section');
  section.className = 'results-overlay';
  section.dataset.results = '';
  section.dataset.defeat = '';
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-modal', 'false');
  section.setAttribute('aria-label', 'Resultados de la partida');
  section.setAttribute('aria-live', 'polite');
  section.hidden = true;

  const card = document.createElement('div');
  card.className = 'results-card';

  const title = document.createElement('h2');
  title.className = 'results-title';
  title.textContent = '¡La ola te ha alcanzado!';

  const newHighScoreBadge = document.createElement('div');
  newHighScoreBadge.className = 'results-badge';
  newHighScoreBadge.dataset.newHighScore = '';
  newHighScoreBadge.textContent = '¡Nuevo récord!';
  newHighScoreBadge.hidden = true;

  const scoreHero = document.createElement('div');
  scoreHero.className = 'results-score-hero';

  const scoreLabel = document.createElement('span');
  scoreLabel.className = 'results-score-label';
  scoreLabel.textContent = 'Puntuación';

  const scoreValue = document.createElement('span');
  scoreValue.className = 'results-score-value';
  scoreValue.dataset.resultScore = '';
  scoreValue.textContent = '0';

  scoreHero.append(scoreLabel, scoreValue);

  const metricsGrid = document.createElement('div');
  metricsGrid.className = 'results-metrics';

  const createMetric = (
    labelText: string,
    dataAttr: 'resultWpm' | 'resultAccuracy' | 'resultMaxStreak',
    initialValue: string,
  ): HTMLSpanElement => {
    const item = document.createElement('div');
    item.className = 'results-metric';

    const label = document.createElement('span');
    label.className = 'results-metric-label';
    label.textContent = labelText;

    const value = document.createElement('span');
    value.className = 'results-metric-value';
    value.dataset[dataAttr] = '';
    value.textContent = initialValue;

    item.append(label, value);
    metricsGrid.append(item);
    return value;
  };

  const wpmValue = createMetric('WPM', 'resultWpm', '0');
  const accuracyValue = createMetric('Precisión', 'resultAccuracy', '0%');
  const maxStreakValue = createMetric('Racha máx.', 'resultMaxStreak', '0');

  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.className = 'results-restart-button';
  restartButton.dataset.action = 'restart';
  restartButton.textContent = 'Volver a jugar';

  const handleRestartClick = (): void => {
    restartButton.blur();
    onRestart();
  };
  restartButton.addEventListener('click', handleRestartClick);

  const shortcutHint = document.createElement('p');
  shortcutHint.className = 'results-shortcut-hint';
  shortcutHint.textContent = 'Pulsa Enter o Espacio para volver a jugar';

  card.append(title, newHighScoreBadge, scoreHero, metricsGrid, restartButton, shortcutHint);
  section.append(card);

  return {
    element: section,
    update(snapshot: RunSnapshot): void {
      const isEnded = snapshot.runState === 'ended';
      section.hidden = !isEnded;
      if (!isEnded) return;

      const { scoring } = snapshot;
      scoreValue.textContent = String(scoring.score);
      wpmValue.textContent = String(scoring.wpm);
      accuracyValue.textContent = `${scoring.accuracy}%`;
      maxStreakValue.textContent = String(scoring.maxStreak);
      newHighScoreBadge.hidden = !scoring.isNewHighScore;
    },
    dispose(): void {
      restartButton.removeEventListener('click', handleRestartClick);
    },
  };
}
