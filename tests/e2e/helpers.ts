import type { Page } from '@playwright/test';

/**
 * Seed the reader-position localStorage value before page navigation.
 *
 * Uses `addInitScript` so the value lands in `localStorage` before the
 * synchronous pre-paint script in `Base.astro` reads it. Setting it after
 * `page.goto` would be too late — the spoiler wall's revealed state would
 * already have been decided by the first frame.
 *
 * The storage key mirrors `STORAGE_KEY` in `src/lib/reader-position.ts`.
 */
export async function setReaderPosition(page: Page, ordinal: number): Promise<void> {
  await page.addInitScript((n: number) => {
    try {
      localStorage.setItem('4321:rp', String(n));
    } catch {
      // ignore — addInitScript runs in every frame; storage may be unavailable in some.
    }
  }, ordinal);
}
