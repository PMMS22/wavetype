import { afterEach, describe, expect, it } from 'vitest';
import {
  type BandWordTarget,
  createWordRollRandom,
  mountTestApp,
  type TestAppHandle,
} from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

function setupWithWords(targets: readonly BandWordTarget[]): TestAppHandle {
  handle = mountTestApp({
    adapters: {
      random: createWordRollRandom(targets, (target) =>
        target.bandIndex === 3 ? 0.999 : target.bandIndex === 0 ? 0.0 : 0.9,
      ),
    },
  });
  return handle;
}

function advanceUntilWordWithChar(app: TestAppHandle, ch: string, maxWords = 60): string {
  for (let i = 0; i < maxWords; i++) {
    const word = app.getActiveWordText();
    if (word.includes(ch)) {
      return word;
    }
    app.typeText(`${word} `);
  }
  throw new Error(
    `Did not reach a real Word Bank word containing '${ch}' within ${maxWords} words`,
  );
}

const ACCENTED_WORDS: readonly BandWordTarget[] = [
  { bandIndex: 1, word: 'árbol' },
  { bandIndex: 1, word: 'café' },
  { bandIndex: 1, word: 'rubí' },
  { bandIndex: 1, word: 'móvil' },
  { bandIndex: 1, word: 'menú' },
];

const CAFE_AND_BEBE: readonly BandWordTarget[] = [
  { bandIndex: 1, word: 'café' },
  { bandIndex: 1, word: 'bebé' },
];

const NINO_AND_NINA: readonly BandWordTarget[] = [
  { bandIndex: 1, word: 'niño' },
  { bandIndex: 1, word: 'niña' },
];

const PINGUINO_TARGET: readonly BandWordTarget[] = [{ bandIndex: 3, word: 'pingüino' }];

afterEach(() => {
  handle?.cleanup();
  handle = null;
});

describe('Spanish orthography, dead keys, Accent Mode, and Caps Lock', () => {
  it('ignores dead keys, composition intermediates, and modifier keys without starting a Run or triggering Mistakes', () => {
    const app = setupWithWords(CAFE_AND_BEBE);

    // While idle, dead keys and modifiers must not start the Run or record mistakes
    app.pressKey('Dead');
    app.pressKey('´');
    app.pressKey('¨');
    app.pressKey('Shift');
    app.pressKey('AltGraph');
    app.pressKey('Control');
    app.pressKey('Meta');
    app.pressKey('CapsLock');
    app.pressKey('Alt');
    app.pressKey('Process', { isComposing: true });
    app.pressKey('a', { ctrlKey: true });
    app.pressKey('a', { metaKey: true });
    app.pressKey('a', { altKey: true });

    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.getStartHint()?.hidden).toBe(false);
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.audio.calls.keystrokes).toBe(0);

    // During an active Run, dead-key composition for 'é' must not trigger a Mistake or surge the Wave
    expect(app.getActiveWordText()).toBe('café');
    app.typeText('caf');
    const levelBeforeDeadKey = app.waveRenderer.latestState?.level ?? 0;

    app.pressKey('Dead');
    app.pressKey('´');
    app.pressKey('¨');
    app.pressKey('Shift');
    app.pressKey('AltGraph');
    app.pressKey('Control');
    app.pressKey('Meta');

    expect(app.waveRenderer.latestState?.level).toBe(levelBeforeDeadKey);
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.getActiveCharElement()?.dataset.mistake).toBeUndefined();
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');

    // Composed accented char succeeds
    app.pressKey('é');
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');
  });

  it('defaults to Strict Accent Mode (Estrictas), rejects unaccented vowels for diacritics, and accepts composed accented vowels', () => {
    const app = setupWithWords(CAFE_AND_BEBE);

    const strictButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="strict"]',
    );
    const relaxedButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="relaxed"]',
    );
    expect(strictButton).not.toBeNull();
    expect(strictButton?.textContent).toBe('Estrictas');
    expect(strictButton?.getAttribute('aria-pressed')).toBe('true');
    expect(relaxedButton).not.toBeNull();
    expect(relaxedButton?.textContent).toBe('Opcionales');
    expect(relaxedButton?.getAttribute('aria-pressed')).toBe('false');

    // 'café': plain 'e' must trigger Mistake and block cursor
    expect(app.getActiveWordText()).toBe('café');
    app.typeText('caf');
    app.pressKey('e');
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    // Composed 'é' clears mistake and completes word
    app.pressKey('é');
    expect(app.getActiveCharElement()?.dataset.mistake).toBeUndefined();
    app.pressKey(' ');

    app.cleanup();

    // Advance real Word Bank progression into band 3 to test real 'pingüino'
    const app2 = setupWithWords(PINGUINO_TARGET);
    const diaeresisWord = advanceUntilWordWithChar(app2, 'ü');
    expect(diaeresisWord).toBe('pingüino');

    // 'pingüino': plain 'u' must trigger Mistake and block cursor
    app2.typeText('ping');
    app2.pressKey('u');
    expect(app2.getActiveCharElement()?.dataset.char).toBe('ü');
    expect(app2.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app2.audio.calls.mistakes).toBe(1);

    // NFD-composed 'u\u0308' normalizes to 'ü' and succeeds
    app2.pressKey('u\u0308');
    app2.typeText('ino ');
    expect(app2.audio.calls.mistakes).toBe(1);
  });

  it('accepts both plain and accented vowels in Relaxed Accent Mode (Opcionales), while rejecting mismatched diacritics', () => {
    const plainForms: Record<string, string> = {
      árbol: 'arbol',
      café: 'cafe',
      rubí: 'rubi',
      móvil: 'movil',
      menú: 'menu',
    };
    const app = setupWithWords(ACCENTED_WORDS);

    const relaxedButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="relaxed"]',
    );
    relaxedButton?.click();

    expect(relaxedButton?.getAttribute('aria-pressed')).toBe('true');

    // Type plain vowels for all acute accented letters: á->a, é->e, í->i, ó->o, ú->u
    const seenPlain = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const word = app.getActiveWordText();
      seenPlain.add(word);
      app.typeText(`${plainForms[word]} `);
    }
    expect(seenPlain).toEqual(new Set(Object.keys(plainForms)));
    expect(app.audio.calls.mistakes).toBe(0);

    // Real accented vowels are never penalized in Relaxed mode
    for (let i = 0; i < 8; i++) {
      app.typeText(`${app.getActiveWordText()} `);
    }
    expect(app.audio.calls.mistakes).toBe(0);

    // Spurious accent on plain vowel ('á' for 'a' in 'café') is rejected
    while (app.getActiveWordText() !== 'café') {
      app.typeText(`${app.getActiveWordText()} `);
    }
    app.pressKey('c');
    app.pressKey('á');
    expect(app.getActiveCharElement()?.dataset.char).toBe('a');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    app.cleanup();

    // Verify diaeresis ('ü') specifically in Relaxed mode via real Word Bank progression
    const app2 = setupWithWords(PINGUINO_TARGET);
    app2.container.querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')?.click();

    const diaeresisWord = advanceUntilWordWithChar(app2, 'ü');
    expect(diaeresisWord).toBe('pingüino');

    // Mismatched diacritic ('ú' for 'ü') is still rejected
    app2.typeText('ping');
    app2.pressKey('ú');
    expect(app2.getActiveCharElement()?.dataset.char).toBe('ü');
    expect(app2.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app2.audio.calls.mistakes).toBe(1);

    // Plain 'u' matches 'ü' in Relaxed mode
    app2.pressKey('u');
    app2.typeText('ino ');
    expect(app2.audio.calls.mistakes).toBe(1);

    // Exact 'ü' is also accepted in Relaxed mode
    const nextDiaeresis = advanceUntilWordWithChar(app2, 'ü');
    app2.typeText(`${nextDiaeresis} `);
    expect(app2.audio.calls.mistakes).toBe(1);
  });

  it('requires ñ strictly in both Strict and Relaxed Accent Modes', () => {
    const app = setupWithWords(NINO_AND_NINA);

    // Strict mode: 'n' for 'ñ' triggers a Mistake and blocks cursor
    const strictWord = app.getActiveWordText();
    expect(['niño', 'niña']).toContain(strictWord);
    app.typeText('ni');
    app.pressKey('n');
    expect(app.getActiveCharElement()?.dataset.char).toBe('ñ');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    app.typeText(`${strictWord.slice(2)} `);
    expect(app.audio.calls.mistakes).toBe(1);

    // Switch to Relaxed mode: 'n' for 'ñ' MUST still trigger a Mistake
    app.container.querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')?.click();

    const relaxedWord = app.getActiveWordText();
    expect(['niño', 'niña']).toContain(relaxedWord);
    app.typeText('ni');
    app.pressKey('n');
    expect(app.getActiveCharElement()?.dataset.char).toBe('ñ');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app.audio.calls.mistakes).toBe(2);

    // Real 'ñ' succeeds in Relaxed mode
    app.typeText(`${relaxedWord.slice(2)} `);
    expect(app.audio.calls.mistakes).toBe(2);
  });

  it('cleanly resets an active Run when switching Accent Mode and ignores clicking the active mode', () => {
    const wordRandom = createWordRollRandom(CAFE_AND_BEBE);
    let ignoreFishRolls = false;
    handle = mountTestApp({
      adapters: {
        random: {
          next: () => (ignoreFishRolls ? 0.5 : wordRandom.next()),
        },
      },
    });
    const app = handle;

    const strictButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="strict"]',
    );
    const relaxedButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="relaxed"]',
    );

    // Start Run and let Wave climb
    expect(app.getActiveWordText()).toBe('café');
    app.typeText('caf');
    ignoreFishRolls = true;
    app.clock.advance(4000);
    ignoreFishRolls = false;
    expect(app.waveRenderer.latestState?.runState).toBe('running');
    const levelBeforeNoOp = app.waveRenderer.latestState?.level ?? 0;
    expect(levelBeforeNoOp).toBeGreaterThan(0.15);

    // Clicking the already-active mode is a no-op
    strictButton?.click();
    expect(app.waveRenderer.latestState?.runState).toBe('running');
    expect(app.waveRenderer.latestState?.level).toBe(levelBeforeNoOp);

    // Switching to Relaxed resets Run to idle under Relaxed mode
    relaxedButton?.click();
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(app.waveRenderer.latestState?.elapsedMs).toBe(0);
    expect(app.getStartHint()?.hidden).toBe(false);
    expect(relaxedButton?.getAttribute('aria-pressed')).toBe('true');
    expect(strictButton?.getAttribute('aria-pressed')).toBe('false');
    expect(app.waveRenderer.events).toContainEqual({ type: 'runReset' });

    // Confirm Relaxed mode is active in the new Run (unaccented vowel accepted)
    const relaxedWord = app.getActiveWordText();
    expect(['café', 'bebé']).toContain(relaxedWord);
    app.typeText(`${relaxedWord.replace('é', 'e')} `);
    expect(app.audio.calls.mistakes).toBe(0);

    // Switch back to Strict mid-Run: resets again and enforces accents again
    strictButton?.click();
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(strictButton?.getAttribute('aria-pressed')).toBe('true');
    expect(relaxedButton?.getAttribute('aria-pressed')).toBe('false');

    const strictWord = app.getActiveWordText();
    expect(['café', 'bebé']).toContain(strictWord);
    app.typeText(strictWord.replace('é', 'e'));
    expect(app.audio.calls.mistakes).toBe(1);
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
  });

  it('shows Bloq Mayús warning badge when CapsLock is active and rejects uppercase letters', () => {
    const app = setupWithWords(CAFE_AND_BEBE);

    const dispatchKeyWithCapsLock = (
      type: 'keydown' | 'keyup',
      key: string,
      capsLockOn: boolean,
    ): void => {
      const event = new KeyboardEvent(type, {
        key,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, 'getModifierState', {
        value: (modifier: string) => modifier === 'CapsLock' && capsLockOn,
      });
      window.dispatchEvent(event);
    };

    const badge = app.container.querySelector<HTMLElement>('[data-caps-lock-badge]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe('Bloq Mayús');
    expect(badge?.hidden).toBe(true);

    // Pressing CapsLock turns badge on without starting the idle Run
    dispatchKeyWithCapsLock('keydown', 'CapsLock', true);
    expect(badge?.hidden).toBe(false);
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.audio.calls.mistakes).toBe(0);

    // Uppercase letters are rejected against lowercase target words
    expect(app.getActiveWordText()).toBe('café');
    dispatchKeyWithCapsLock('keydown', 'C', true);
    expect(badge?.hidden).toBe(false);
    expect(app.getActiveCharElement()?.dataset.char).toBe('c');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    // Uppercase accented letter is also rejected in Relaxed mode
    app.container.querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')?.click();
    const relaxedWord = app.getActiveWordText();
    expect(['café', 'bebé']).toContain(relaxedWord);
    app.typeText(relaxedWord.slice(0, 3));
    dispatchKeyWithCapsLock('keydown', 'E', true);
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');
    dispatchKeyWithCapsLock('keydown', 'É', true);
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
    expect(app.getActiveCharElement()?.dataset.mistake).toBe('true');

    // Turning CapsLock off via keyup hides the badge
    dispatchKeyWithCapsLock('keyup', 'CapsLock', false);
    expect(badge?.hidden).toBe(true);

    // Lowercase input proceeds normally
    dispatchKeyWithCapsLock('keydown', 'e', false);
    expect(app.getActiveCharElement()?.dataset.mistake).toBeUndefined();
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');
  });

  it('renders and focuses [data-typing-input] on desktop, restores focus after HUD/stage clicks, and skips focus on mobile notice', () => {
    const app = setupWithWords(CAFE_AND_BEBE);

    const input = app.container.querySelector<HTMLInputElement>('[data-typing-input]');
    expect(input).toBeInstanceOf(HTMLInputElement);
    expect(document.activeElement).toBe(input);

    // Accent Mode toggle restores focus
    const relaxedButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="relaxed"]',
    );
    relaxedButton?.click();
    expect(document.activeElement).toBe(input);

    const strictButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="strict"]',
    );
    strictButton?.click();
    expect(document.activeElement).toBe(input);

    // Mute button restores focus
    const muteButton = app.container.querySelector<HTMLButtonElement>(
      '[data-action="toggle-mute"]',
    );
    muteButton?.click();
    expect(document.activeElement).toBe(input);

    // Restart button restores focus
    const restartButton = app.getRestartButton();
    restartButton?.click();
    expect(document.activeElement).toBe(input);

    // Clicking the stage background restores focus
    input?.blur();
    expect(document.activeElement).not.toBe(input);
    const stage = app.container.querySelector<HTMLElement>('[data-game-stage]');
    stage?.click();
    expect(document.activeElement).toBe(input);

    app.cleanup();

    // Mobile notice active: must NOT focus [data-typing-input]
    const originalMatchMedia = window.matchMedia;
    const mockMatchMedia = ((query: string) => ({
      matches: query.includes('max-width: 768px'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: mockMatchMedia,
      });
      const mobileApp = setupWithWords(CAFE_AND_BEBE);
      const mobileInput =
        mobileApp.container.querySelector<HTMLInputElement>('[data-typing-input]');
      expect(mobileInput).toBeInstanceOf(HTMLInputElement);
      expect(document.activeElement).not.toBe(mobileInput);
      mobileApp.cleanup();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('handles Firefox Linux/Wayland dead-key composition sequence on focused [data-typing-input] in Strict mode', () => {
    const dispatchPlainInputChar = (input: HTMLInputElement, ch: string): void => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }),
      );
      input.value += ch;
      input.dispatchEvent(
        new InputEvent('input', {
          data: ch,
          inputType: 'insertText',
          isComposing: false,
          bubbles: true,
        }),
      );
    };

    const dispatchFirefoxDeadKey = (
      input: HTMLInputElement,
      diacritic: string,
      baseKey: string,
      composed: string,
    ): void => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Dead', code: 'Quote', bubbles: true }),
      );
      input.dispatchEvent(new CompositionEvent('compositionstart', { data: '', bubbles: true }));
      input.dispatchEvent(
        new CompositionEvent('compositionupdate', { data: diacritic, bubbles: true }),
      );
      input.value = diacritic;
      input.dispatchEvent(
        new InputEvent('input', {
          data: diacritic,
          inputType: 'insertCompositionText',
          isComposing: true,
          bubbles: true,
        }),
      );
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: baseKey,
          isComposing: true,
          bubbles: true,
        }),
      );
      input.dispatchEvent(new CompositionEvent('compositionend', { data: '', bubbles: true }));
      input.value = '';
      input.dispatchEvent(
        new InputEvent('input', {
          data: '',
          inputType: 'insertCompositionText',
          isComposing: false,
          bubbles: true,
        }),
      );
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Process',
          keyCode: 229,
          isComposing: false,
          bubbles: true,
        }),
      );
      input.value = composed;
      input.dispatchEvent(
        new InputEvent('input', {
          data: composed,
          inputType: 'insertText',
          isComposing: false,
          bubbles: true,
        }),
      );
    };

    const app = setupWithWords(CAFE_AND_BEBE);
    const input = app.container.querySelector<HTMLInputElement>('[data-typing-input]');
    expect(input).toBeInstanceOf(HTMLInputElement);
    if (!(input instanceof HTMLInputElement)) {
      throw new Error('Expected [data-typing-input] element');
    }
    expect(app.getActiveWordText()).toBe('café');

    dispatchPlainInputChar(input, 'c');
    dispatchPlainInputChar(input, 'a');
    dispatchPlainInputChar(input, 'f');
    dispatchFirefoxDeadKey(input, '´', 'e', 'é');

    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.audio.calls.keystrokes).toBe(4);
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');

    dispatchPlainInputChar(input, ' ');
    expect(app.getActiveWordText()).toBe('bebé');
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.audio.calls.wordCompletions).toBe(1);

    app.cleanup();

    // Diaeresis 'ü' in 'pingüino'
    const app2 = setupWithWords(PINGUINO_TARGET);
    const diaeresisWord = advanceUntilWordWithChar(app2, 'ü');
    expect(diaeresisWord).toBe('pingüino');
    const input2 = app2.container.querySelector<HTMLInputElement>('[data-typing-input]');
    expect(input2).toBeInstanceOf(HTMLInputElement);
    if (!(input2 instanceof HTMLInputElement)) {
      throw new Error('Expected [data-typing-input] element');
    }

    for (const ch of 'ping') {
      dispatchPlainInputChar(input2, ch);
    }
    dispatchFirefoxDeadKey(input2, '¨', 'u', 'ü');
    for (const ch of 'ino ') {
      dispatchPlainInputChar(input2, ch);
    }

    expect(app2.audio.calls.mistakes).toBe(0);
    expect(app2.getActiveWordText()).not.toBe('pingüino');
  });

  it('commits Chromium/macOS compositionend once when followed by trailing insertCompositionText and ignores paste', () => {
    const app = setupWithWords(CAFE_AND_BEBE);
    const input = app.container.querySelector<HTMLInputElement>('[data-typing-input]');
    expect(input).toBeInstanceOf(HTMLInputElement);
    if (!(input instanceof HTMLInputElement)) {
      throw new Error('Expected [data-typing-input] element');
    }
    expect(app.getActiveWordText()).toBe('café');

    // Paste must be ignored completely
    input.value = 'café';
    input.dispatchEvent(
      new InputEvent('input', {
        data: 'café',
        inputType: 'insertFromPaste',
        isComposing: false,
        bubbles: true,
      }),
    );
    expect(input.value).toBe('');
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.audio.calls.keystrokes).toBe(0);
    expect(app.audio.calls.mistakes).toBe(0);

    // Type 'caf' via input
    for (const ch of 'caf') {
      input.value = ch;
      input.dispatchEvent(
        new InputEvent('input', {
          data: ch,
          inputType: 'insertText',
          isComposing: false,
          bubbles: true,
        }),
      );
    }
    expect(app.audio.calls.keystrokes).toBe(3);

    // Chromium/macOS compositionend commits 'é', followed by a trailing insertCompositionText with data 'é'
    input.dispatchEvent(new CompositionEvent('compositionstart', { data: '', bubbles: true }));
    input.value = 'é';
    input.dispatchEvent(new CompositionEvent('compositionend', { data: 'é', bubbles: true }));
    input.dispatchEvent(
      new InputEvent('input', {
        data: 'é',
        inputType: 'insertCompositionText',
        isComposing: false,
        bubbles: true,
      }),
    );

    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.audio.calls.keystrokes).toBe(4);
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');
  });
});
