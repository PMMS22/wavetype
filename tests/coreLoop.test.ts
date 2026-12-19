import { afterEach, describe, expect, it } from 'vitest';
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

describe('Wavetype core playable loop', () => {
  it('renders Game screen with resting wave near 15%, 3-line Word Stream, and start hint', () => {
    const app = setup();

    expect(app.container.querySelector('[data-screen="game"]')).not.toBeNull();
    expect(app.waveRenderer.mounted).toBe(true);
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);

    const lines = app.getStreamLines();
    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(line.length).toBeGreaterThan(0);
    }

    const hint = app.getStartHint();
    expect(hint).not.toBeNull();
    expect(hint?.hidden).toBe(false);
    expect(hint?.textContent).toContain('Empieza a escribir para comenzar');

    // Wave stays resting while idle even as clock advances
    app.clock.advance(5000);
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
  });

  it('ignores non-character keys, modifiers, and Space while idle', () => {
    const app = setup();

    app.pressKey('Shift');
    app.pressKey('Control');
    app.pressKey('Dead');
    app.pressKey('a', { ctrlKey: true });
    app.pressKey(' ');

    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.getStartHint()?.hidden).toBe(false);
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.audio.calls.keystrokes).toBe(0);
  });

  it('starts Run on first valid keystroke, hides hint, and climbs Wave continuously via clock', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();

    app.pressKey(firstWord[0]);

    expect(app.waveRenderer.latestState?.runState).toBe('running');
    expect(app.getStartHint()?.hidden).toBe(true);
    expect(app.waveRenderer.events).toContainEqual({ type: 'runStarted' });
    expect(app.waveRenderer.events).toContainEqual({ type: 'correctChar' });
    expect(app.audio.calls.keystrokes).toBe(1);

    const levelAtStart = app.waveRenderer.latestState?.level ?? 0;
    app.clock.advance(3000);
    const levelAfter3s = app.waveRenderer.latestState?.level ?? 0;

    expect(levelAfter3s).toBeGreaterThan(levelAtStart);
    expect(app.waveRenderer.latestState?.elapsedMs).toBe(3000);
  });

  it('recedes Wave smoothly on correct chars and clamps at the 15% resting floor', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();

    // Start and let the wave climb clearly above floor
    app.pressKey(firstWord[0]);
    app.clock.advance(5000);
    const elevatedLevel = app.waveRenderer.latestState?.level ?? 0;
    expect(elevatedLevel).toBeGreaterThan(0.2);

    // Correct next char lowers the wave
    app.pressKey(firstWord[1]);
    const levelAfterHit = app.waveRenderer.latestState?.level ?? 0;
    expect(levelAfterHit).toBeLessThan(elevatedLevel);

    // Restart to floor and confirm consecutive hits never drop below 0.15
    app.pressKey('Escape');
    const freshWord = app.getActiveWordText();
    app.pressKey(freshWord[0]);
    expect(app.waveRenderer.latestState?.level).toBe(0.15);
  });

  it('blocks cursor with error feedback and surges Wave upward on Mistake', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();
    const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';

    app.pressKey(firstWord[0]);
    const beforeMistakeLevel = app.waveRenderer.latestState?.level ?? 0;

    app.pressKey(wrongChar);

    const activeChar = app.getActiveCharElement();
    expect(activeChar?.dataset.char).toBe(firstWord[1]);
    expect(activeChar?.dataset.mistake).toBe('true');
    expect(app.waveRenderer.latestState?.level ?? 0).toBeGreaterThan(beforeMistakeLevel);
    expect(app.waveRenderer.events).toContainEqual({ type: 'mistake' });
    expect(app.audio.calls.mistakes).toBe(1);

    // Typing the right char clears error feedback and advances cursor
    app.pressKey(firstWord[1]);
    expect(app.getActiveCharElement()?.dataset.mistake).toBeUndefined();
  });

  it('requires Space to confirm word completion with extra dip and rejects non-space at word end', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();
    const secondWord = app.getStreamLines()[0].split(' ')[1];

    // Type all letters of the first word (not Space yet)
    app.typeText(firstWord);
    app.clock.advance(4000);

    // Cursor sits on trailing space; still on first word
    expect(app.getActiveWordText()).toBe(firstWord);
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');

    // Non-space at word end counts as Mistake without advancing
    const levelBeforeWrong = app.waveRenderer.latestState?.level ?? 0;
    app.pressKey('a');
    expect(app.getActiveWordText()).toBe(firstWord);
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app.waveRenderer.latestState?.level ?? 0).toBeGreaterThan(levelBeforeWrong);
    expect(app.audio.calls.mistakes).toBe(1);

    // Space confirms word, applies extra downward dip, and advances to next word
    const levelBeforeSpace = app.waveRenderer.latestState?.level ?? 0;
    app.pressKey(' ');
    expect(app.getActiveWordText()).toBe(secondWord);
    expect(app.waveRenderer.latestState?.level ?? 0).toBeLessThan(levelBeforeSpace);
    expect(app.waveRenderer.events).toContainEqual({ type: 'wordCompleted' });
    expect(app.audio.calls.wordCompletions).toBe(1);
  });

  it('scrolls the 3-line Word Stream upward when finishing the middle visible line', () => {
    const app = setup();
    const initialLines = app.getStreamLines();

    // Complete line 0 -> active word moves onto line 1 (middle line)
    for (const word of initialLines[0].split(' ')) {
      app.typeText(word);
      app.pressKey(' ');
    }

    let lines = app.getStreamLines();
    expect(lines).toEqual(initialLines);
    const activeAfterLine0 = app.container.querySelector<HTMLElement>('[data-line-active="true"]');
    expect(activeAfterLine0?.dataset.lineIndex).toBe('1');

    // Complete line 1 (the middle line) -> stream scrolls up by 1 line
    for (const word of initialLines[1].split(' ')) {
      app.typeText(word);
      app.pressKey(' ');
    }

    lines = app.getStreamLines();
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(initialLines[1]);
    expect(lines[1]).toBe(initialLines[2]);
    expect(lines[2].length).toBeGreaterThan(0);

    const activeAfterScroll = app.container.querySelector<HTMLElement>('[data-line-active="true"]');
    expect(activeAfterScroll?.dataset.lineIndex).toBe('1');
  });

  it('ends Run in defeat when Wave reaches 100%, stops typing input, and restarts cleanly via Esc or button', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();

    app.pressKey(firstWord[0]);
    expect(app.getDefeatSection()?.hidden).toBe(true);

    // Advance clock long enough for continuous climb to submerge the stream
    app.clock.advance(45000);

    expect(app.waveRenderer.latestState?.runState).toBe('ended');
    expect(app.waveRenderer.latestState?.level).toBe(1);
    expect(app.getDefeatSection()?.hidden).toBe(false);
    expect(app.waveRenderer.events).toContainEqual({ type: 'runEnded' });
    expect(app.audio.calls.defeats).toBe(1);

    // Typing input is ignored after defeat
    const keystrokesBefore = app.audio.calls.keystrokes;
    const mistakesBefore = app.audio.calls.mistakes;
    app.pressKey(firstWord[1]);
    app.pressKey('z');
    expect(app.audio.calls.keystrokes).toBe(keystrokesBefore);
    expect(app.audio.calls.mistakes).toBe(mistakesBefore);

    // Restart via defeat screen button resets cleanly to idle
    const defeatButton = app
      .getDefeatSection()
      ?.querySelector<HTMLButtonElement>('[data-action="restart"]');
    defeatButton?.click();

    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(app.getDefeatSection()?.hidden).toBe(true);
    expect(app.getStartHint()?.hidden).toBe(false);
    expect(app.waveRenderer.events).toContainEqual({ type: 'runReset' });

    // Start again and verify quick restart via Escape
    const nextWord = app.getActiveWordText();
    app.pressKey(nextWord[0]);
    app.clock.advance(4000);
    expect(app.waveRenderer.latestState?.runState).toBe('running');

    app.pressKey('Escape');
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(app.getStartHint()?.hidden).toBe(false);
  });

  it('can also end in defeat from repeated Mistake surges', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();
    const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';

    app.pressKey(firstWord[0]);
    for (let i = 0; i < 15; i++) {
      app.pressKey(wrongChar);
    }

    expect(app.waveRenderer.latestState?.runState).toBe('ended');
    expect(app.waveRenderer.latestState?.level).toBe(1);
    expect(app.getDefeatSection()?.hidden).toBe(false);
  });

  it('restarts via top HUD restart button', () => {
    const app = setup();
    const firstWord = app.getActiveWordText();

    app.pressKey(firstWord[0]);
    app.clock.advance(3000);
    expect(app.waveRenderer.latestState?.runState).toBe('running');

    app.getRestartButton()?.click();

    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(app.getStartHint()?.hidden).toBe(false);
  });
});
