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
  await expect(page.locator('[data-accent-mode="strict"]')).toHaveAttribute('aria-pressed', 'true');

  // HUD stats pill stays horizontally centered above the Word Stream without overlapping controls or brand
  const hudLayout = await page.evaluate(() => {
    const stats = document.querySelector('[data-hud-stats]')?.getBoundingClientRect();
    const stream = document.querySelector('[data-word-stream]')?.getBoundingClientRect();
    const controls = document.querySelector('[data-hud-controls]')?.getBoundingClientRect();
    const brand = document.querySelector('.hud-brand')?.getBoundingClientRect();
    if (!stats || !stream || !controls || !brand) {
      throw new Error('Missing HUD or stream elements');
    }
    const overlaps = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return {
      centerDelta: Math.abs((stats.left + stats.right) / 2 - (stream.left + stream.right) / 2),
      overlapsControls: overlaps(stats, controls),
      overlapsBrand: overlaps(stats, brand),
    };
  });
  expect(hudLayout.centerDelta).toBeLessThanOrEqual(2);
  expect(hudLayout.overlapsControls).toBe(false);
  expect(hudLayout.overlapsBrand).toBe(false);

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
  const wordTarget = page.locator('[data-word-active="true"]');
  const activeChar = page.locator('[data-char-state="active"]');

  await expect(wordTarget).toHaveAttribute('data-word-text', 'café');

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
  await expect(wordTarget).toHaveAttribute('data-word-text', 'bebé');
});

test('accepts Firefox Linux/Wayland dead-key composition sequence without double-counting', async ({
  page,
}) => {
  const wordTarget = page.locator('[data-word-active="true"]');
  const activeChar = page.locator('[data-char-state="active"]');

  await expect(wordTarget).toHaveAttribute('data-word-text', 'café');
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
    input.dispatchEvent(new CompositionEvent('compositionstart', { data: '', bubbles: true }));
    input.dispatchEvent(new CompositionEvent('compositionupdate', { data: '´', bubbles: true }));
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
  const wordTarget = page.locator('[data-word-active="true"]');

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

  const typeWordTarget = async () => {
    const word = await wordTarget.getAttribute('data-word-text');
    if (!word) {
      throw new Error('Missing Word Target text');
    }
    for (const ch of word) {
      await page.keyboard.insertText(ch);
    }
    await page.keyboard.press('Space');
  };

  const typeUntilScrollCount = async (targetCount: number) => {
    const expected = String(targetCount);
    let guard = 0;
    while ((await stream.getAttribute('data-scroll-count')) !== expected) {
      await typeWordTarget();
      guard++;
      if (guard > 40) {
        throw new Error(`Timed out waiting for stream scroll count ${expected}`);
      }
    }
  };

  const baselineY = await getFirstLineY();

  const assertStableKeystrokeAfterSettle = async (ch: string) => {
    await expect.poll(getScrollAnimations).toEqual([]);
    await expect.poll(getFirstLineY).toBeCloseTo(baselineY, 0);

    await page.keyboard.insertText(ch);
    const yAfterSettledKey = await getFirstLineY();
    expect(Math.abs(yAfterSettledKey - baselineY)).toBeLessThan(0.5);
    expect(await getScrollAnimations()).toEqual([]);
  };

  // Complete the first two lines until the stream scrolls for the first time
  await typeUntilScrollCount(1);

  // Check A: typing during an in-flight scroll must not restart stream-scroll-up downward
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  const yBeforeFastKey = await getFirstLineY();
  const nextWord = await wordTarget.getAttribute('data-word-text');
  if (!nextWord || nextWord.length < 2) {
    throw new Error('Expected Word Target with at least 2 characters');
  }
  await page.keyboard.insertText(nextWord[0]);
  const yAfterFastKey = await getFirstLineY();
  expect(yAfterFastKey).toBeLessThanOrEqual(yBeforeFastKey + 0.5);

  // Check B: after the scroll animation finishes, typing must not shift Y or restart animation
  await assertStableKeystrokeAfterSettle(nextWord[1]);

  // Check C: a subsequent real line scroll still animates once, then stays steady
  for (const ch of nextWord.slice(2)) {
    await page.keyboard.insertText(ch);
  }
  await page.keyboard.press('Space');

  await typeUntilScrollCount(2);

  const animationsOnSecondScroll = await getScrollAnimations();
  expect(animationsOnSecondScroll.length).toBeGreaterThan(0);

  const wordAfterSecondScroll = await wordTarget.getAttribute('data-word-text');
  if (!wordAfterSecondScroll) {
    throw new Error('Missing Word Target after second scroll');
  }
  await assertStableKeystrokeAfterSettle(wordAfterSecondScroll[0]);
});
