import { expect, test } from '@playwright/test';

/**
 * First-visit onboarding flow on /origin.
 *
 * The picker is the only way a reader sets their position without
 * tap-to-reveal. It must:
 *   - default to "0 (origin only)" on a fresh browser
 *   - persist the selected value to localStorage["4321:rp"]
 *   - show the right status text after submit
 *   - immediately gate chapter pages: chapters ≤ N reveal on first paint via
 *     the pre-paint script in Base.astro; chapters > N stay redacted.
 *
 * Playwright contexts start with empty storage, so we don't need to clear
 * anything explicitly — just don't call setReaderPosition before the visit.
 */

test.describe('onboarding — /origin picker', () => {
  test('first-visit defaults to position 0, submitting position 3 persists and gates downstream chapters', async ({ page }) => {
    await page.goto('/origin');

    const select = page.locator('#position-select');
    const status = page.locator('#position-status');
    const saveBtn = page.locator('.picker-save');

    // Default value should be "0" — fresh browser, no 4321:rp written yet.
    await expect(select).toHaveValue('0');
    await expect(status).toHaveText('');

    // Submit position 3 (through chapter 1.3).
    await select.selectOption('3');
    await saveBtn.click();

    await expect(status).toHaveText('Saved at ordinal 3.');
    const stored = await page.evaluate(() => localStorage.getItem('4321:rp'));
    expect(stored).toBe('3');
    const datasetRp = await page.evaluate(() => document.documentElement.dataset.rp);
    expect(datasetRp).toBe('3');

    // Navigate to chapter 1.3 — should reveal on first paint (pre-paint sees
    // rp=3, injects CSS rules to hide mono and show real for cidx ≤ 3).
    await page.goto('/chapter/1-3');
    const block13 = page.locator('.redacted-block[data-chapter="1.3"]');
    await expect(block13.locator('.redacted-real')).toHaveCSS('opacity', '1');
    await expect(block13.locator('.redacted-mono')).toBeHidden();
    await expect(block13.locator('.reveal-btn')).toBeHidden();

    // Chapter 1.4 (cidx 4) is past the reader's position — must stay redacted.
    await page.goto('/chapter/1-4');
    const block14 = page.locator('.redacted-block[data-chapter="1.4"]');
    await expect(block14.locator('.redacted-real')).toHaveCSS('opacity', '0');
    await expect(block14.locator('.redacted-mono')).toBeVisible();
    await expect(block14.locator('.reveal-btn')).toBeVisible();
  });

  test('submitting position 0 explicitly shows the origin-only status message', async ({ page }) => {
    // The picker has a distinct status string for the "haven't started" choice;
    // verifying it ensures the if/else branch in the inline submit handler
    // doesn't drift.
    await page.goto('/origin');
    await page.locator('.picker-save').click();
    await expect(page.locator('#position-status')).toHaveText(
      'Saved. Origin only — chapters stay redacted.',
    );
    const stored = await page.evaluate(() => localStorage.getItem('4321:rp'));
    expect(stored).toBe('0');
  });

  test('a deep position (6.3) is selectable, persists, and gates on the right side', async ({ page }) => {
    // Regression guard: MAX_POSITION sat at 8 (end of Part 2) for three parts
    // after the content shipped, so the picker stopped at 2.4 and every
    // chapter from 3.1 on was permanently redacted with no way to reveal it.
    await page.goto('/origin');

    const select = page.locator('#position-select');
    await select.selectOption('23');
    await page.locator('.picker-save').click();

    await expect(page.locator('#position-status')).toHaveText('Saved at ordinal 23.');
    expect(await page.evaluate(() => localStorage.getItem('4321:rp'))).toBe('23');
    await expect(page.locator('#position-chip')).toHaveText('Reading: 6.3 ↗');

    // 6.3 is read — revealed on first paint.
    await page.goto('/chapter/6-3');
    const block63 = page.locator('.redacted-block[data-chapter="6.3"]');
    await expect(block63.locator('.redacted-real')).toHaveCSS('opacity', '1');
    await expect(block63.locator('.redacted-mono')).toBeHidden();

    // 6.4 is one chapter ahead — must stay redacted.
    await page.goto('/chapter/6-4');
    const block64 = page.locator('.redacted-block[data-chapter="6.4"]');
    await expect(block64.locator('.redacted-real')).toHaveCSS('opacity', '0');
    await expect(block64.locator('.redacted-mono')).toBeVisible();
  });

  test('returning visitor sees the picker pre-set to their saved position', async ({ page }) => {
    // Seed localStorage before navigation via addInitScript (mirroring
    // setReaderPosition, inlined here to keep the test independent of that
    // helper while it's small).
    await page.addInitScript(() => {
      localStorage.setItem('4321:rp', '5');
    });
    await page.goto('/origin');

    // The /origin inline script reads localStorage on load and sets the
    // <select>'s value to match. This is the "where are you" memory.
    await expect(page.locator('#position-select')).toHaveValue('5');
  });
});
