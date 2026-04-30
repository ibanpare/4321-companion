import { expect, test } from '@playwright/test';

test.describe('smoke — landing page', () => {
  test('renders the four Ferguson numerals and the begin link', async ({ page }) => {
    await page.goto('/');

    const heading = page.getByRole('heading', { name: '4 3 2 1 Companion' });
    await expect(heading).toBeVisible();

    for (const digit of ['1', '2', '3', '4']) {
      await expect(heading.getByText(digit, { exact: true })).toBeVisible();
    }

    await expect(
      page.getByRole('link', { name: /begin by setting your position/i }),
    ).toBeVisible();
  });

  test('serves the origin chapter page', async ({ page }) => {
    await page.goto('/origin');
    await expect(page.locator('main')).toBeVisible();
  });
});
