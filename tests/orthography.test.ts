import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let queuedWords: string[] = [];

vi.mock('../src/domain/wordBank', () => ({
  createWordBank: () => {
    let index = 0;
    return {
      nextWord: () => {
        const word = queuedWords[index % queuedWords.length];
        index++;
        return word;
      },
    };
  },
}));

import { mountTestApp, type TestAppHandle } from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

function setup(words: string[]): TestAppHandle {
  queuedWords = words;
  handle = mountTestApp();
  return handle;
}

beforeEach(() => {
  queuedWords = ['café', 'pingüino', 'niño', 'árbol', 'corazón', 'música', 'cigüeña', 'mañana'];
});

afterEach(() => {
  handle?.cleanup();
  handle = null;
});

describe('Spanish orthography, dead keys, Accent Mode, and Caps Lock', () => {
  it('ignores dead keys, composition intermediates, and modifier keys without starting a Run or triggering Mistakes', () => {
    const app = setup(['café', 'árbol', 'niño', 'música']);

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
    expect(app.getActiveCharElement()?.dataset.error).toBeUndefined();
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');

    // Composed accented char succeeds
    app.pressKey('é');
    expect(app.audio.calls.mistakes).toBe(0);
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');
  });

  it('defaults to Strict Accent Mode (Estrictas), rejects unaccented vowels for diacritics, and accepts composed accented vowels', () => {
    const app = setup(['café', 'pingüino', 'árbol', 'corazón', 'música', 'día']);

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
    app.typeText('caf');
    app.pressKey('e');
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    // Composed 'é' clears error and completes word
    app.pressKey('é');
    expect(app.getActiveCharElement()?.dataset.error).toBeUndefined();
    app.pressKey(' ');

    // 'pingüino': plain 'u' must trigger Mistake and block cursor
    app.typeText('ping');
    app.pressKey('u');
    expect(app.getActiveCharElement()?.dataset.char).toBe('ü');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app.audio.calls.mistakes).toBe(2);

    // NFD-composed 'u\u0308' normalizes to 'ü' and succeeds
    app.pressKey('u\u0308');
    app.typeText('ino ');
    expect(app.getActiveWordText()).toBe('árbol');
  });

  it('accepts both plain and accented vowels in Relaxed Accent Mode (Opcionales), while rejecting mismatched diacritics', () => {
    const plainForms: Record<string, string> = {
      árbol: 'arbol',
      café: 'cafe',
      día: 'dia',
      corazón: 'corazon',
      música: 'musica',
    };
    const app = setup(Object.keys(plainForms));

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
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    app.cleanup();

    // Verify diaeresis ('ü') specifically in Relaxed mode
    const app2 = setup(['pingüino']);
    app2.container
      .querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')
      ?.click();

    // Mismatched diacritic ('ú' for 'ü') is still rejected
    app2.typeText('ping');
    app2.pressKey('ú');
    expect(app2.getActiveCharElement()?.dataset.char).toBe('ü');
    expect(app2.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app2.audio.calls.mistakes).toBe(1);

    // Plain 'u' matches 'ü' in Relaxed mode
    app2.pressKey('u');
    app2.typeText('ino ');
    expect(app2.audio.calls.mistakes).toBe(1);

    // Exact 'ü' is also accepted in Relaxed mode
    app2.typeText('pingüino ');
    expect(app2.audio.calls.mistakes).toBe(1);
  });

  it('requires ñ strictly in both Strict and Relaxed Accent Modes', () => {
    const app = setup(['niño']);

    // Strict mode: 'n' for 'ñ' triggers a Mistake and blocks cursor
    app.typeText('ni');
    app.pressKey('n');
    expect(app.getActiveCharElement()?.dataset.char).toBe('ñ');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    app.typeText('ño ');
    expect(app.audio.calls.mistakes).toBe(1);

    // Switch to Relaxed mode: 'n' for 'ñ' MUST still trigger a Mistake
    app.container
      .querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')
      ?.click();

    app.typeText('ni');
    app.pressKey('n');
    expect(app.getActiveCharElement()?.dataset.char).toBe('ñ');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app.audio.calls.mistakes).toBe(2);

    // Real 'ñ' succeeds in Relaxed mode
    app.pressKey('ñ');
    app.typeText('o ');
    expect(app.audio.calls.mistakes).toBe(2);
  });

  it('cleanly resets an active Run when switching Accent Mode and ignores clicking the active mode', () => {
    const app = setup(['café']);

    const strictButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="strict"]',
    );
    const relaxedButton = app.container.querySelector<HTMLButtonElement>(
      '[data-accent-mode="relaxed"]',
    );

    // Start Run and let Wave climb
    app.typeText('caf');
    app.clock.advance(4000);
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

    // Confirm Relaxed mode is active in the new Run ('café' accepts 'cafe')
    app.typeText('cafe ');
    expect(app.audio.calls.mistakes).toBe(0);

    // Switch back to Strict mid-Run: resets again and enforces accents again
    strictButton?.click();
    expect(app.waveRenderer.latestState?.runState).toBe('idle');
    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(strictButton?.getAttribute('aria-pressed')).toBe('true');
    expect(relaxedButton?.getAttribute('aria-pressed')).toBe('false');

    app.typeText('cafe');
    expect(app.audio.calls.mistakes).toBe(1);
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
  });

  it('shows Bloq Mayús warning badge when CapsLock is active and rejects uppercase letters', () => {
    const app = setup(['café']);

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
    dispatchKeyWithCapsLock('keydown', 'C', true);
    expect(badge?.hidden).toBe(false);
    expect(app.getActiveCharElement()?.dataset.char).toBe('c');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    expect(app.audio.calls.mistakes).toBe(1);

    // Uppercase accented letter is also rejected in Relaxed mode
    app.container
      .querySelector<HTMLButtonElement>('[data-accent-mode="relaxed"]')
      ?.click();
    app.typeText('caf');
    dispatchKeyWithCapsLock('keydown', 'E', true);
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');
    dispatchKeyWithCapsLock('keydown', 'É', true);
    expect(app.getActiveCharElement()?.dataset.char).toBe('é');
    expect(app.getActiveCharElement()?.dataset.error).toBe('true');

    // Turning CapsLock off via keyup hides the badge
    dispatchKeyWithCapsLock('keyup', 'CapsLock', false);
    expect(badge?.hidden).toBe(true);

    // Lowercase input proceeds normally
    dispatchKeyWithCapsLock('keydown', 'e', false);
    expect(app.getActiveCharElement()?.dataset.error).toBeUndefined();
    expect(app.getActiveCharElement()?.dataset.charKind).toBe('space');
  });
});
