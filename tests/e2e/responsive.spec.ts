import { expect, test } from '@playwright/test';
import { setReaderPosition } from './helpers';

/**
 * Horizontal-overflow guard.
 *
 * Every page shipped with sideways scroll on a phone and nothing caught it:
 * the unit tests don't lay out CSS, and the other e2e specs assert on
 * elements rather than on page geometry. Three separate causes, all invisible
 * to assertions about content:
 *
 *   1. Each page's `main` carries `margin: … auto`, and auto cross-axis
 *      margins make a flex item of the column-flex body opt out of
 *      align-items: stretch. Without stretch it shrink-to-fits, so its
 *      max-width became its used width — /divergence rendered 1280px wide
 *      inside a 390px viewport.
 *   2. `<main class="contents">` collided with Tailwind's `.contents`
 *      utility (`display: contents`), erasing the element's box so padding
 *      never applied and rows sat flush against both screen edges. Renamed
 *      to `.toc`.
 *   3. Intrinsically-sized children with no clamp: a `max-content` grid
 *      track sized by long relation strings, a `<select>` as wide as its
 *      longest option, a -8px row bleed, and a nav bar that would not wrap.
 *
 * A page that scrolls sideways is broken regardless of how it reads, so this
 * asserts geometry directly. 320px is the narrowest phone worth supporting;
 * 1440 confirms the mobile clamps didn't cap the desktop layout.
 */

const PAGES = [
  '/',
  '/origin',
  '/contents',
  '/chapter/1-1',
  '/chapter/6-3',
  '/chapter/6-4',
  '/divergence/1-3',
  '/divergence/6-3',
  '/divergence/2-1',
];

const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440];

test.describe('responsive — no horizontal overflow', () => {
  for (const width of WIDTHS) {
    test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      // Position 23 (6.3) so revealed prose and the deceased markers are laid
      // out for real — redacted hash blocks have different metrics.
      await setReaderPosition(page, 23);

      const overflowing: string[] = [];
      for (const path of PAGES) {
        await page.goto(path);
        const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        // 1px of slack absorbs sub-pixel rounding on fractional layouts.
        if (scrollWidth > width + 1) {
          overflowing.push(`${path} overflows by ${scrollWidth - width}px`);
        }
      }

      expect(overflowing, `at ${width}px:\n  ${overflowing.join('\n  ')}`).toEqual([]);
    });
  }

  test('every page main renders as a block box with its padding intact', async ({ page }) => {
    // Guards the Tailwind `.contents` collision specifically: `display:
    // contents` removes the box, so width and padding silently become 0 and
    // the page still "renders" — no content assertion would notice.
    await page.setViewportSize({ width: 390, height: 850 });
    await setReaderPosition(page, 23);

    for (const path of ['/contents', '/origin', '/chapter/6-3', '/divergence/6-3']) {
      await page.goto(path);
      const box = await page.evaluate(() => {
        const main = document.querySelector('main');
        if (!main) return null;
        const cs = getComputedStyle(main);
        return {
          display: cs.display,
          width: Math.round(main.getBoundingClientRect().width),
          paddingLeft: Number.parseFloat(cs.paddingLeft),
        };
      });

      expect(box, `${path} has no <main>`).not.toBeNull();
      expect(box!.display, `${path} main display`).toBe('block');
      expect(box!.width, `${path} main width`).toBeGreaterThan(300);
      expect(box!.paddingLeft, `${path} main padding-left`).toBeGreaterThan(0);
    }
  });

  test('the divergence grid is what scrolls, not the page', async ({ page }) => {
    // The four-column layout is meant to become a horizontal scroll-snap
    // strip on mobile. That only works if the page itself is clamped —
    // otherwise the whole document slides sideways as one block instead.
    await page.setViewportSize({ width: 390, height: 850 });
    await setReaderPosition(page, 23);
    await page.goto('/divergence/6-3');

    const grid = page.locator('.divergence .grid');
    const metrics = await grid.evaluate((el) => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      overflowX: getComputedStyle(el).overflowX,
    }));

    expect(metrics.overflowX).toBe('auto');
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);

    await grid.evaluate((el) => el.scrollBy({ left: el.clientWidth, behavior: 'instant' }));
    expect(await grid.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });
});
