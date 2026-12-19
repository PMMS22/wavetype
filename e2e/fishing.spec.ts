import { expect, test } from '@playwright/test';

const SEED_EPIC_FISH = () => {
  let started = false;
  const origRandom = Math.random.bind(Math);
  Math.random = () => {
    // Before typing starts, use a deterministic low roll so word stream is simple.
    // Once a key is pressed (detected via data-run-state), yield high roll for fish rarity.
    const root = document.querySelector('.wavetype-app');
    if (root?.getAttribute('data-run-state') === 'running') {
      started = true;
    }
    if (started) {
      return 0.01;
    }
    return origRandom() * 0.4;
  };
};

test('spawns a fish, locks with Tab keeping typing input focused, catches it, and opens Colección', async ({
  page,
}) => {
  await page.addInitScript(SEED_EPIC_FISH);
  await page.goto('/');

  const typingInput = page.locator('[data-typing-input]');
  const wordTarget = page.locator('[data-word-active="true"]');
  const fishTag = page.locator('[data-fish-tag]');
  const collectionButton = page.locator('header [data-action="open-collection"]');
  const collectionModal = page.locator('[data-collection-modal]');

  await expect(collectionButton).toBeEnabled();
  await expect(collectionButton).toContainText('Colección (0/12)');

  // Open and close Colección modal via Escape in idle state
  await collectionButton.click();
  await expect(collectionModal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(collectionModal).toBeHidden();
  await expect(typingInput).toBeFocused();

  // Start Run with the first letter of the Word Stream
  const firstWord = await wordTarget.getAttribute('data-word-text');
  if (!firstWord) {
    throw new Error('Missing active Word Stream word');
  }
  await page.keyboard.insertText(firstWord[0]);
  await expect(collectionButton).toBeDisabled();

  // Wait for the swimming fish to appear (4–6s window; our seeded roll lands near 4.0s)
  await expect(fishTag).toBeVisible({ timeout: 8000 });
  const fishWord = await fishTag.getAttribute('data-fish-word');
  const fishSpecies = await fishTag.getAttribute('data-fish-species');
  if (!fishWord || !fishSpecies) {
    throw new Error('Missing fish metadata');
  }

  // Press Tab to lock onto the fish while preserving typingInput focus
  await page.keyboard.press('Tab');
  await expect(fishTag).toHaveAttribute('data-fish-locked', 'true');
  await expect(typingInput).toBeFocused();
  await expect(page.locator('[data-word-stream]')).toHaveAttribute('data-stream-paused', 'true');

  // Catch the fish using real browser text insertion
  for (const ch of fishWord) {
    await page.keyboard.insertText(ch);
  }

  // Catch toast appears and fish disappears
  const toast = page.locator('[data-fish-toast]');
  await expect(toast).toHaveClass(/fish-toast--visible/);
  await expect(fishTag).toBeHidden();
  await expect(page.locator('[data-hud-catches]')).toHaveText('1');
  await expect(page.locator('[data-word-stream]')).toHaveAttribute('data-stream-paused', 'false');

  // Trigger defeat quickly by typing mistakes against the Word Stream
  const streamWord = await wordTarget.getAttribute('data-word-text');
  const wrongKey = streamWord?.[1] === 'z' ? 'x' : 'z';
  for (let i = 0; i < 20; i++) {
    if (await page.locator('[data-results]').isVisible()) {
      break;
    }
    await page.keyboard.insertText(wrongKey);
  }
  await expect(page.locator('[data-results]')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('[data-result-catches]')).toBeVisible();
  await expect(page.locator('[data-new-discovery="true"]')).toBeVisible();

  await expect(collectionButton).toBeEnabled();
  await expect(collectionButton).toContainText('Colección (1/12)');
  const resultsCollectionButton = page.locator('[data-results] [data-action="open-collection"]');
  await resultsCollectionButton.click();
  await expect(collectionModal).toBeVisible();
  await expect(page.locator(`[data-species-card="${fishSpecies}"]`)).toHaveAttribute(
    'data-discovered',
    'true',
  );
});

test('spawns only Common fish in Relaxed (Opcionales) mode', async ({ page }) => {
  await page.addInitScript(() => {
    let started = false;
    const origRandom = Math.random.bind(Math);
    Math.random = () => {
      const root = document.querySelector('.wavetype-app');
      if (root?.getAttribute('data-run-state') === 'running') {
        started = true;
      }
      if (started) {
        // High roll would select Legendary in Strict mode, but must yield Common in Relaxed
        return 0.999;
      }
      return origRandom() * 0.4;
    };
  });
  await page.goto('/');

  await page.locator('[data-accent-mode="relaxed"]').click();
  const wordTarget = page.locator('[data-word-active="true"]');
  const firstWord = await wordTarget.getAttribute('data-word-text');
  if (!firstWord) {
    throw new Error('Missing active Word Stream word');
  }
  await page.keyboard.insertText(firstWord[0]);

  const fishTag = page.locator('[data-fish-tag]');
  await expect(fishTag).toBeVisible({ timeout: 9000 });
  await expect(fishTag).toHaveAttribute('data-fish-rarity', 'common');
});
