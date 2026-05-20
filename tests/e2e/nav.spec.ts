import { expect, test } from '@playwright/test';
import { setReaderPosition } from './helpers';

/**
 * Nav polish coverage: prev/next chapter pager, persistent position chip,
 * and the /contents table of contents. All three share the .nav-meta
 * redaction hook keyed on data-cidx — once the reader has reached a
 * chapter, its metadata is revealed by the pre-paint script. This spec
 * pins the contract.
 */

test.describe('chapter pager — prev/next', () => {
  test('/chapter/1-1 has Origin as prev and 1.2 as next (with metadata redacted at position 0)', async ({ page }) => {
    await setReaderPosition(page, 0);
    await page.goto('/chapter/1-1');

    const prev = page.locator('.pager-prev');
    await expect(prev).toHaveAttribute('href', '/origin');
    await expect(prev.locator('.pager-chapter')).toHaveText('Origin');
    await expect(prev.locator('.pager-label')).toHaveText('Origin');

    const next = page.locator('.pager-next');
    await expect(next).toHaveAttribute('href', '/chapter/1-2');
    await expect(next.locator('.pager-chapter')).toHaveText('Chapter 1.2');
    await expect(next.locator('.pager-label')).toHaveText('Ferguson 2');
    // Reader at position 0 hasn't reached chapter 1.2 (cidx 2) — metadata
    // stays hidden via the default display:none rule. The DOM still ships
    // the text (honor-system); textContent reads through.
    await expect(next.locator('.nav-meta')).toBeHidden();
    await expect(next.locator('.nav-meta')).toContainText('Age 6');
  });

  test('/chapter/1-2 reveals next chapter metadata when reader is at position 3', async ({ page }) => {
    // Position 3 means reader has read through chapter 1.3 (cidx 3).
    // Visiting /chapter/1-2 (cidx 2) — both prev (1.1, cidx 1) and next
    // (1.3, cidx 3) are within position, so both metadata should reveal.
    await setReaderPosition(page, 3);
    await page.goto('/chapter/1-2');

    const prevMeta = page.locator('.pager-prev .nav-meta');
    const nextMeta = page.locator('.pager-next .nav-meta');

    await expect(prevMeta).toBeVisible();
    await expect(prevMeta).toContainText(/Age \d/);

    await expect(nextMeta).toBeVisible();
    await expect(nextMeta).toContainText(/Age \d/);
  });

  test('/chapter/2-4 (last shipped) shows the "More coming" placeholder for next', async ({ page }) => {
    await setReaderPosition(page, 8);
    await page.goto('/chapter/2-4');

    // No anchor for next — it's a div placeholder, not a link.
    const end = page.locator('.pager-end');
    await expect(end).toBeVisible();
    await expect(end.locator('.pager-chapter')).toHaveText('More coming');
    await expect(end.locator('.pager-label')).toHaveText('v1 ships parts 1–2');
    // The placeholder must not be a navigable link — make sure no <a> is
    // wrapping the pager-end element.
    const isAnchor = await end.evaluate((el) => el.tagName === 'A');
    expect(isAnchor).toBe(false);
  });

  test('divergence link still ships alongside the pager', async ({ page }) => {
    await page.goto('/chapter/1-3');
    const divergence = page.locator('.tail-divergence');
    await expect(divergence).toHaveAttribute('href', '/divergence/1-3');
    await expect(divergence).toContainText(/the other 3 Fergusons/);
  });
});

test.describe('position chip in the site header', () => {
  test('default state on a fresh browser reads "Set position →"', async ({ page }) => {
    await page.goto('/');
    const chip = page.locator('#position-chip');
    await expect(chip).toHaveText('Set position →');
    await expect(chip).toHaveAttribute('href', '/origin');
  });

  test('shows the chapter id when a reader returns mid-read', async ({ page }) => {
    await setReaderPosition(page, 5);
    await page.goto('/');
    await expect(page.locator('#position-chip')).toHaveText('Reading: 2.1 ↗');
  });

  test('shows the origin label for position 0 (explicitly set)', async ({ page }) => {
    // setReaderPosition writes "0" to localStorage; the hydrator
    // distinguishes "explicit 0" from "never set" because raw === null
    // is the never-set sentinel and "0" is a real value.
    await setReaderPosition(page, 0);
    await page.goto('/');
    await expect(page.locator('#position-chip')).toHaveText('Reading: origin ↗');
  });

  test('updates without a reload when the /origin picker submits', async ({ page }) => {
    await page.goto('/origin');
    await expect(page.locator('#position-chip')).toHaveText('Set position →');

    await page.locator('#position-select').selectOption('4');
    await page.locator('.picker-save').click();

    // The picker dispatches 4321:position-changed; the chip hydrator
    // listens and re-renders. No navigation required.
    await expect(page.locator('#position-chip')).toHaveText('Reading: 1.4 ↗');
  });

  test('updates without a reload when tap-to-reveal advances position', async ({ page }) => {
    await setReaderPosition(page, 2);
    await page.goto('/chapter/1-3');
    await expect(page.locator('#position-chip')).toHaveText('Reading: 1.2 ↗');

    await page.locator('.reveal-btn').click();

    await expect(page.locator('#position-chip')).toHaveText('Reading: 1.3 ↗');
  });
});

test.describe('/contents — table of contents', () => {
  test('renders origin + every Ferguson chapter, grouped by part', async ({ page }) => {
    await page.goto('/contents');

    // Origin row is special — full-width, no Ferguson label, no
    // .nav-meta redaction.
    await expect(page.locator('.row-origin')).toBeVisible();
    await expect(page.locator('.row-origin .row-id')).toHaveText('1.0');

    // v1 has parts 1-2 → 8 ferguson chapter rows.
    const fergusonRows = page.locator('.row:not(.row-origin)');
    await expect(fergusonRows).toHaveCount(8);

    // Part 1 + Part 2 section headers visible.
    await expect(page.getByRole('heading', { name: 'Part 1' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Part 2' })).toBeVisible();
  });

  test('chapter rows link to /chapter/X-Y and divergence-per-part links resolve', async ({ page }) => {
    await page.goto('/contents');
    const row13 = page.locator('.row[href="/chapter/1-3"]');
    await expect(row13).toBeVisible();
    await expect(row13.locator('.row-id')).toHaveText('1.3');
    await expect(row13.locator('.row-label')).toHaveText('Ferguson 3');

    const part2Divergence = page.locator('.part-divergence[href="/divergence/2-1"]');
    await expect(part2Divergence).toBeVisible();
  });

  test('row metadata is hidden for chapters past reader position, visible for chapters within', async ({ page }) => {
    await setReaderPosition(page, 3);
    await page.goto('/contents');

    // Chapter 1.2 (cidx 2) is within reach — metadata revealed.
    const within = page.locator('.row[href="/chapter/1-2"] .row-meta');
    await expect(within).toBeVisible();
    await expect(within).toContainText(/Age \d/);

    // Chapter 2.1 (cidx 5) is past — metadata hidden but still in DOM.
    const past = page.locator('.row[href="/chapter/2-1"] .row-meta');
    await expect(past).toBeHidden();
    await expect(past).toContainText(/Age \d/);
  });
});
