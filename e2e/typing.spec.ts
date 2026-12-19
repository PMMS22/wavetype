import { expect, test } from '@playwright/test';

const SEED_CAFE_BEBE = () => {
  const sequence = [0.9, 150.5 / 210, 0.9, 152.5 / 210];
  let idx = 0;
  Math.random = () => {
    const value = sequence[idx % sequence.length];
    idx++;
    return value;
  };
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(SEED_CAFE_BEBE);
  await page.goto('/');
});

test('mounts canvas, stream, Strict mode default, and maintains typing input focus', async ({
  page,
}) => {
  await expect(page.locator('canvas[data-wave-canvas]')).toBeVisible();
  await expect(page.locator('[data-stream-line]')).toHaveCount(3);
  await expect(page.locator('[data-accent-mode="strict"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const typingInput = page.locator('[data-typing-input]');
  await expect(typingInput).toBeFocused();

  await page.locator('[data-accent-mode="relaxed"]').click();
  await expect(typingInput).toBeFocused();

  await page.locator('[data-accent-mode="strict"]').click();
  await expect(typingInput).toBeFocused();

  await page.locator('[data-action="toggle-mute"]').click();
  await expect(typingInput).toBeFocused();

  await page.locator('header [data-action="restart"]').click();
  await expect(typingInput).toBeFocused();

  await page.locator('[data-typing-input]').blur();
  await expect(typingInput).not.toBeFocused();
  await page.locator('[data-game-stage]').click({ position: { x: 20, y: 20 } });
  await expect(typingInput).toBeFocused();
});

test('enforces Strict mode accents via real browser text insertion', async ({ page }) => {
  const activeWord = page.locator('[data-word-active="true"]');
  const activeChar = page.locator('[data-char-state="active"]');

  await expect(activeWord).toHaveAttribute('data-word-text', 'café');

  await page.keyboard.type('caf');
  await expect(activeChar).toHaveAttribute('data-char', 'é');

  // Plain 'e' must be rejected in Strict mode
  await page.keyboard.type('e');
  await expect(activeChar).toHaveAttribute('data-char', 'é');
  await expect(activeChar).toHaveAttribute('data-mistake', 'true');

  // Real browser text insertion for composed 'é' clears mistake and advances
  await page.keyboard.insertText('é');
  await expect(activeChar).toHaveAttribute('data-char-kind', 'space');
  await expect(activeChar).not.toHaveAttribute('data-mistake', 'true');

  await page.keyboard.press('Space');
  await expect(activeWord).toHaveAttribute('data-word-text', 'bebé');
});

test('accepts Firefox Linux/Wayland dead-key composition sequence without double-counting', async ({
  page,
}) => {
  const activeWord = page.locator('[data-word-active="true"]');
  const activeChar = page.locator('[data-char-state="active"]');

  await expect(activeWord).toHaveAttribute('data-word-text', 'café');
  await page.keyboard.type('caf');
  await expect(activeChar).toHaveAttribute('data-char', 'é');

  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('[data-typing-input]');
    if (!input) {
      throw new Error('Missing [data-typing-input]');
    }

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Dead', code: 'Quote', bubbles: true }),
    );
    input.dispatchEvent(
      new CompositionEvent('compositionstart', { data: '', bubbles: true }),
    );
    input.dispatchEvent(
      new CompositionEvent('compositionupdate', { data: '´', bubbles: true }),
    );
    input.value = '´';
    input.dispatchEvent(
      new InputEvent('input', {
        data: '´',
        inputType: 'insertCompositionText',
        isComposing: true,
        bubbles: true,
      }),
    );
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'e', isComposing: true, bubbles: true }),
    );
    input.dispatchEvent(
      new CompositionEvent('compositionend', { data: '', bubbles: true }),
    );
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
    input.value = 'é';
    input.dispatchEvent(
      new InputEvent('input', {
        data: 'é',
        inputType: 'insertText',
        isComposing: false,
        bubbles: true,
      }),
    );
  });

  await expect(activeChar).toHaveAttribute('data-char-kind', 'space');
  await expect(activeChar).not.toHaveAttribute('data-mistake', 'true');
});
