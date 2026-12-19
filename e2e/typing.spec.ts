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

test('does not bounce the Word Stream on keystrokes after scrolling past the first lines', async ({
  page,
}) => {
  const stream = page.locator('[data-word-stream]');
  const activeWord = page.locator('[data-word-active="true"]');

  const getFirstLineY = () =>
    page.evaluate(() => {
      const line = document.querySelector('[data-stream-line]');
      if (!line) {
        throw new Error('Missing [data-stream-line]');
      }
      return line.getBoundingClientRect().y;
    });

  const getScrollAnimations = () =>
    page.evaluate(() => {
      const root = document.querySelector('[data-word-stream]');
      if (!root) {
        return [];
      }
      return root
        .getAnimations({ subtree: true })
        .filter(
          (anim): anim is CSSAnimation =>
            anim instanceof CSSAnimation &&
            anim.animationName === 'stream-scroll-up' &&
            anim.playState === 'running',
        )
        .map((anim) => anim.animationName);
    });

  const typeActiveWord = async () => {
    const word = await activeWord.getAttribute('data-word-text');
    if (!word) {
      throw new Error('Missing active word text');
    }
    for (const ch of word) {
      await page.keyboard.insertText(ch);
    }
    await page.keyboard.press('Space');
  };

  const baselineY = await getFirstLineY();

  // Complete the first two lines until the stream scrolls for the first time
  let guard = 0;
  while ((await stream.getAttribute('data-scroll-count')) !== '1') {
    await typeActiveWord();
    guard++;
    if (guard > 40) {
      throw new Error('Timed out waiting for first stream scroll');
    }
  }

  // Check A: typing during an in-flight scroll must not restart stream-scroll-up downward
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  const yBeforeFastKey = await getFirstLineY();
  const nextWord = await activeWord.getAttribute('data-word-text');
  if (!nextWord || nextWord.length < 2) {
    throw new Error('Expected active word with at least 2 characters');
  }
  await page.keyboard.insertText(nextWord[0]);
  const yAfterFastKey = await getFirstLineY();
  expect(yAfterFastKey).toBeLessThanOrEqual(yBeforeFastKey + 0.5);

  // Check B: after the scroll animation finishes, typing must not shift Y or restart animation
  await expect.poll(getScrollAnimations).toEqual([]);
  await expect.poll(getFirstLineY).toBeCloseTo(baselineY, 0);

  await page.keyboard.insertText(nextWord[1]);
  const yAfterSettledKey = await getFirstLineY();
  expect(Math.abs(yAfterSettledKey - baselineY)).toBeLessThan(0.5);
  expect(await getScrollAnimations()).toEqual([]);

  // Check C: a subsequent real line scroll still animates once, then stays steady
  for (const ch of nextWord.slice(2)) {
    await page.keyboard.insertText(ch);
  }
  await page.keyboard.press('Space');

  guard = 0;
  while ((await stream.getAttribute('data-scroll-count')) !== '2') {
    await typeActiveWord();
    guard++;
    if (guard > 40) {
      throw new Error('Timed out waiting for second stream scroll');
    }
  }

  const animationsOnSecondScroll = await getScrollAnimations();
  expect(animationsOnSecondScroll.length).toBeGreaterThan(0);

  await expect.poll(getScrollAnimations).toEqual([]);
  await expect.poll(getFirstLineY).toBeCloseTo(baselineY, 0);

  const wordAfterSecondScroll = await activeWord.getAttribute('data-word-text');
  if (!wordAfterSecondScroll) {
    throw new Error('Missing active word after second scroll');
  }
  await page.keyboard.insertText(wordAfterSecondScroll[0]);
  const yAfterSecondScrollKey = await getFirstLineY();
  expect(Math.abs(yAfterSecondScrollKey - baselineY)).toBeLessThan(0.5);
  expect(await getScrollAnimations()).toEqual([]);
});
