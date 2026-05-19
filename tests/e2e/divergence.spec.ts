import { expect, test, type Locator } from '@playwright/test';

/**
 * /divergence/[slug] structural and design-compliance check.
 *
 * The divergence view is the project thesis — four parallel lives at the
 * same chapter index, all visible at a glance. This spec verifies the
 * structural commitments DESIGN.md and the approved plan call out:
 *
 *   - Four columns render in F1 → F4 order (DOM order matters: Auster's
 *     book is named 4 3 2 1, the companion mirrors it as 1 2 3 4).
 *   - Each column carries its Ferguson-specific accent color on the
 *     col-rule and col-numeral (the four muted accents are the only
 *     decoration in the system).
 *   - Each column either has chapter content (summary + events +
 *     redacted-block + chapter tail link) or an "Absent at this chapter"
 *     empty state — both shapes are accepted because the v1 content has
 *     known gaps (see project memory: 1-4 and 2-4 mistagged ferguson:1).
 *   - The time-anchor headline uses tabular numerals.
 *   - DESIGN.md compliance: zero border-radius, no box-shadow on columns
 *     (the system shows zero card chrome, only hairline rules).
 */

// Ferguson accent colors from src/styles/global.css. Kept in sync with
// DESIGN.md → "Four Parallel Presses". computed CSS reports rgb() form.
const FERGUSON_ACCENTS: Record<number, string> = {
  1: 'rgb(138, 106, 59)', //  #8A6A3B
  2: 'rgb(162, 59, 42)', //   #A23B2A
  3: 'rgb(46, 92, 78)', //    #2E5C4E
  4: 'rgb(60, 74, 107)', //   #3C4A6B
};

async function columnHasContentOrEmptyState(col: Locator): Promise<'content' | 'empty'> {
  const empty = col.locator('.col-empty');
  if ((await empty.count()) > 0) return 'empty';
  // Content shape: col-summary inside a redacted-block, plus a chapter tail
  // link. We don't insist on col-events being non-empty (some chapters might
  // legitimately have no key events for a minor Ferguson slot).
  await expect(col.locator('.col-summary')).toBeAttached();
  await expect(col.locator('.redacted-block')).toBeAttached();
  await expect(col.locator('.col-tail a')).toBeAttached();
  return 'content';
}

test.describe('/divergence/1-3 — divergence view structural', () => {
  test('renders the page chrome: chapter eyebrow + time-anchor headline', async ({ page }) => {
    await page.goto('/divergence/1-3');

    await expect(page.locator('.divergence')).toHaveAttribute('data-chapter', '1.3');
    await expect(page.locator('.plate-top .eyebrow')).toHaveText('Chapter 1.3');

    // 1.3 frontmatter has age 7, year 1954 — timeAnchor format is "Age 7, 1954".
    const anchor = page.locator('.plate-top .anchor');
    await expect(anchor).toBeVisible();
    await expect(anchor).toHaveText('Age 7, 1954');
    // Tabular numerals so the digits align across part-2 (Age 16, 1963) too.
    // Chrome reports the computed value in alphabetic order, hence the regex.
    await expect(anchor).toHaveCSS('font-variant-numeric', /tabular-nums.*lining-nums|lining-nums.*tabular-nums/);
  });

  test('renders exactly four columns in F1 → F4 order', async ({ page }) => {
    await page.goto('/divergence/1-3');

    const columns = page.locator('.divergence .grid > .col');
    await expect(columns).toHaveCount(4);

    for (const id of [1, 2, 3, 4]) {
      const col = columns.nth(id - 1);
      // Class signals the ferguson identity. The column-numeral is the
      // accessible name (`aria-labelledby`) and visible identifier.
      await expect(col).toHaveClass(new RegExp(`\\bf${id}\\b`));
      await expect(col.locator('.col-label')).toHaveText(`Ferguson ${id}`);
      await expect(col.locator('.col-numeral')).toHaveText(String(id));
      await expect(col.locator('.col-numeral')).toHaveAttribute('id', `f${id}-heading`);
    }
  });

  test('every column has chapter content (no absent state in v1)', async ({ page }) => {
    await page.goto('/divergence/1-3');

    const columns = page.locator('.divergence .grid > .col');
    for (const id of [1, 2, 3, 4]) {
      const col = columns.nth(id - 1);
      const state = await columnHasContentOrEmptyState(col);
      // v1 covers parts 1-2 where every Ferguson has a chapter per part.
      // The .col-empty branch only fires for content-pipeline gaps (the
      // 1-4 / 2-4 ferguson:1 mistag had us in that state until the
      // frontmatter was patched). Future parts may revisit this — for
      // example, F2 dies in part 3 — but that's modeled via
      // status: deceased on a present chapter, not by an absent chapter.
      expect(state).toBe('content');
    }
  });

  test('each column carries the Ferguson-specific accent color on col-rule and col-numeral', async ({ page }) => {
    await page.goto('/divergence/1-3');

    const columns = page.locator('.divergence .grid > .col');
    for (const id of [1, 2, 3, 4]) {
      const col = columns.nth(id - 1);
      const accent = FERGUSON_ACCENTS[id];
      await expect(
        col.locator('.col-rule'),
        `Ferguson ${id} col-rule background should be ${accent}`,
      ).toHaveCSS('background-color', accent);
      await expect(
        col.locator('.col-numeral'),
        `Ferguson ${id} col-numeral color should be ${accent}`,
      ).toHaveCSS('color', accent);
    }
  });

  test('DESIGN.md compliance — zero card chrome on columns', async ({ page }) => {
    await page.goto('/divergence/1-3');

    // DESIGN.md: "Border radius: 0 everywhere. Shadows: none."
    const columns = page.locator('.divergence .grid > .col');
    for (const id of [1, 2, 3, 4]) {
      const col = columns.nth(id - 1);
      await expect(col).toHaveCSS('border-radius', '0px');
      await expect(col).toHaveCSS('box-shadow', 'none');
    }
  });
});
