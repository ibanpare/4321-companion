import { expect, test, type Locator } from '@playwright/test';
import { setReaderPosition } from './helpers';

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

test.describe('/divergence — deceased Fergusons', () => {
  // Auster keeps a chapter slot for every Ferguson in every part, including
  // the ones who are dead. Two shapes: the chapter that kills them (2.2 for
  // F2, 6.3 for F3), which carries a full narrative, and the posthumous slots
  // afterwards, which are blank by design. Before this treatment both
  // rendered identically to a living Ferguson.

  test('posthumous slot is marked Deceased and drops to the caption register', async ({
    page,
  }) => {
    await setReaderPosition(page, 24);
    await page.goto('/divergence/6-3');

    const f2 = page.locator('.divergence .grid > .col').nth(1);
    await expect(f2.locator('.col-status')).toHaveText('Deceased');

    // Posthumous prose leaves the body register for the muted italic one, so
    // the column reads as absent next to its living siblings.
    const summary = f2.locator('.col-summary');
    await expect(summary).toHaveClass(/is-posthumous/);
    await expect(summary).toHaveCSS('font-style', 'italic');
    await expect(summary).toHaveCSS('color', 'rgb(107, 94, 79)'); // --muted #6B5E4F

    // No events to list when there is no story left.
    await expect(f2.locator('.col-events')).toHaveCount(0);
  });

  test('the chapter that kills a Ferguson names itself and keeps full prose', async ({
    page,
  }) => {
    await setReaderPosition(page, 24);
    await page.goto('/divergence/6-1');

    // F3's cell here is 6.3, not the page's anchor 6.1 — the marker must name
    // the chapter rather than say "this chapter".
    const f3 = page.locator('.divergence .grid > .col').nth(2);
    await expect(f3.locator('.col-status')).toHaveText('Dies in chapter 6.3');

    // Death chapters keep the normal treatment: real prose, real events.
    await expect(f3.locator('.col-summary')).not.toHaveClass(/is-posthumous/);
    await expect(f3.locator('.col-events li').first()).toBeAttached();
  });

  test('living Fergusons carry no status marker', async ({ page }) => {
    await setReaderPosition(page, 24);
    await page.goto('/divergence/6-3');

    for (const idx of [0, 3]) {
      const col = page.locator('.divergence .grid > .col').nth(idx);
      await expect(col.locator('.col-status')).toHaveCount(0);
    }
  });

  test('the deceased marker is behind the spoiler wall at position 0', async ({ page }) => {
    // A Ferguson's death is the biggest spoiler the book has, and any reader
    // can reach this URL from /contents. The marker lives inside the Redacted
    // real slot so it is gated by the same wall as the prose — it must not be
    // readable before the reader has got there.
    await setReaderPosition(page, 0);
    await page.goto('/divergence/2-1');

    const f2 = page.locator('.divergence .grid > .col').nth(1);
    const status = f2.locator('.col-status');

    // Present in the DOM (build-time render) but not visible to the reader.
    await expect(status).toBeAttached();
    await expect(f2.locator('.redacted-block .redacted-real')).toHaveCSS('opacity', '0');
    await expect(f2.locator('.redacted-block .redacted-mono')).toBeVisible();
  });
});
