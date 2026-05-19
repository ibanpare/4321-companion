import { expect, test } from '@playwright/test';
import { setReaderPosition } from './helpers';

const CHAPTER_PATH = '/chapter/1-3';
const CHAPTER_ID = '1.3';
const CHAPTER_CIDX = 3;
// A distinctive run from chapter 1.3's summary. Unique enough that its
// presence/absence in the redacted block is a reliable proxy for whether the
// reveal happened, while short enough to be unaffected by markup wrapping.
const REAL_PROSE_SNIPPET = 'Millburn, New Jersey';

test.describe('spoiler-wall — chapter 1.3 structural', () => {
  test('renders redacted state when reader has not reached this chapter', async ({ page }) => {
    await setReaderPosition(page, 0);
    await page.goto(CHAPTER_PATH);

    const block = page.locator(`.redacted-block[data-chapter="${CHAPTER_ID}"]`);
    await expect(block).toHaveAttribute('data-cidx', String(CHAPTER_CIDX));
    await expect(block).not.toHaveClass(/is-revealed/);

    const mono = block.locator('.redacted-mono');
    const real = block.locator('.redacted-real');

    // Mono redaction is the visible side. The shape-preserving hashes are the
    // contract: redact() replaces every word with same-length runs of `#`.
    await expect(mono).toBeVisible();
    await expect(mono).toContainText(/#{3,}/);
    // Real prose is in the DOM (honor-system spoiler wall) but hidden via
    // opacity 0; Playwright treats opacity 0 as "visible" so we assert the
    // computed style directly rather than relying on toBeVisible.
    await expect(real).toHaveCSS('opacity', '0');
    await expect(mono).toHaveCSS('opacity', '1');

    // Real prose for 1.3 must not bleed through the redacted view.
    await expect(mono).not.toContainText(REAL_PROSE_SNIPPET);

    // Reveal affordance is offered.
    await expect(block.locator('.reveal-btn')).toBeVisible();
    await expect(block.locator('.reveal-note')).toBeHidden();

    // localStorage is still untouched at 0.
    const rp = await page.evaluate(() => localStorage.getItem('4321:rp'));
    expect(rp).toBe('0');
  });

  test('tap-to-reveal flips state and advances reader position', async ({ page }) => {
    await setReaderPosition(page, 0);
    await page.goto(CHAPTER_PATH);

    const block = page.locator(`.redacted-block[data-chapter="${CHAPTER_ID}"]`);
    const real = block.locator('.redacted-real');
    const mono = block.locator('.redacted-mono');
    const button = block.locator('.reveal-btn');

    await button.click();

    await expect(block).toHaveClass(/is-revealed/);
    await expect(real).toHaveCSS('opacity', '1');
    // After the 220ms post-crossfade timeout the click handler sets
    // mono.style.display = 'none' so the real prose's natural height owns
    // the section. Playwright treats display:none as hidden.
    await expect(mono).toBeHidden();
    await expect(button).toBeHidden();
    await expect(block.locator('.reveal-note')).toBeVisible();

    // Reader position bumped monotonically to this chapter's cidx (3).
    const rp = await page.evaluate(() => localStorage.getItem('4321:rp'));
    expect(rp).toBe(String(CHAPTER_CIDX));
    const datasetRp = await page.evaluate(() => document.documentElement.dataset.rp);
    expect(datasetRp).toBe(String(CHAPTER_CIDX));

    // Real prose for the chapter is now visible to the reader.
    await expect(real).toContainText(REAL_PROSE_SNIPPET);
  });

  test('pre-paint reveals chapter from the first frame when position is already past it', async ({ page }) => {
    // Reader has previously read up to chapter 1.3 — pre-paint must reveal
    // immediately, with no flash of redacted content.
    await setReaderPosition(page, CHAPTER_CIDX);
    await page.goto(CHAPTER_PATH);

    const block = page.locator(`.redacted-block[data-chapter="${CHAPTER_ID}"]`);
    const real = block.locator('.redacted-real');
    const mono = block.locator('.redacted-mono');

    // Pre-paint injects CSS rules via !important; it does NOT add the
    // .is-revealed class (only the click handler does). The CSS contract is
    // what matters for the user-visible outcome.
    await expect(real).toHaveCSS('opacity', '1');
    await expect(mono).toBeHidden();
    await expect(block.locator('.reveal-btn')).toBeHidden();
    await expect(block.locator('.reveal-note')).toBeVisible();

    // Real prose for the chapter is visible.
    await expect(real).toContainText(REAL_PROSE_SNIPPET);

    // documentElement.dataset.rp is set by the pre-paint script for any
    // downstream consumers (currently informational; tested here as a
    // regression guard).
    const datasetRp = await page.evaluate(() => document.documentElement.dataset.rp);
    expect(datasetRp).toBe(String(CHAPTER_CIDX));
  });
});
