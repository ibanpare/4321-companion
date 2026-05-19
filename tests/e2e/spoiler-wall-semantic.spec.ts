import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

type SpoilerIndex = {
  schema_version: string;
  index: Record<string, string>;
};

/**
 * Semantic spoiler-wall check: every chapter's rendered real prose must not
 * contain any entity whose first-introduction chapter (per spoiler-index.json)
 * is later than the chapter being viewed. This is the test that justifies the
 * 7e effort — the structural spec (8b-1) verifies the spoiler-wall UI; this
 * spec verifies the authored content respects the wall.
 *
 * Reader position is intentionally NOT seeded. The DOM ships full real prose
 * regardless of localStorage (honor-system spoiler wall). textContent reads
 * the prose even when rendered at opacity 0.
 *
 * Naive substring matching has two known false-positive patterns we filter
 * out before reporting a leak:
 *
 *   1. Shielding by a longer co-located entity. "West" first registers in 1.3
 *      ("West Fifty-eighth Street"), but appears in 1.2 inside "West Orange"
 *      (which the index correctly attributes to 1.2). The reader of 1.2 has
 *      already seen "West Orange"; the substring "West" inside it isn't a
 *      spoiler. We treat the forward-entity as shielded when any longer index
 *      entry with first-cidx ≤ current contains it AND appears in the prose.
 *
 *   2. Documented extractor false-negatives. The build-time extractor's
 *      LEADING_DROP filter discards multi-word runs starting with sentence
 *      heads ("In", "After", etc.), so a date like "November 1961" appearing
 *      as "In November 1961…" in 2.1 isn't indexed until 2.4 catches it in a
 *      cleaner run. KNOWN_BENIGN_LEAKS records each case so the test stays a
 *      regression-guard while flagging extractor work to do.
 */

const SPOILER_INDEX_PATH = fileURLToPath(
  new URL('../../src/data/spoiler-index.json', import.meta.url),
);
const spoilerIndex = JSON.parse(readFileSync(SPOILER_INDEX_PATH, 'utf-8')) as SpoilerIndex;

// Mirror src/lib/redact.ts. Inlined so this spec doesn't depend on Astro/Vite
// module resolution.
function chapterOrdinal(chapter: string): number {
  if (chapter === '1.0') return 0;
  const [partStr, fergStr] = chapter.split('.');
  const part = Number.parseInt(partStr, 10);
  const ferg = Number.parseInt(fergStr, 10);
  if (!Number.isFinite(part) || !Number.isFinite(ferg)) {
    throw new Error(`chapterOrdinal: invalid chapter id ${JSON.stringify(chapter)}`);
  }
  return (part - 1) * 4 + ferg;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textContains(entity: string, text: string): boolean {
  // Word-boundary check for single-word entities (avoids matching "American"
  // inside "Americana"). Multi-word entities are distinctive enough that a
  // plain substring match is safe and avoids regex edge cases with spaces.
  if (/\s/.test(entity)) return text.includes(entity);
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegex(entity)}(?![A-Za-z0-9])`);
  return re.test(text);
}

/**
 * True if a longer context entity (first-introduced at or before the current
 * chapter, AND present in this chapter's prose) contains the forward entity
 * as a substring. The forward entity's appearance is then attributable to the
 * shield, not a spoiler.
 */
function isShielded(
  forwardEntity: string,
  text: string,
  currentCidx: number,
): boolean {
  for (const [candidate, firstChapter] of Object.entries(spoilerIndex.index)) {
    if (candidate === forwardEntity) continue;
    if (candidate.length <= forwardEntity.length) continue;
    if (!candidate.includes(forwardEntity)) continue;
    if (chapterOrdinal(firstChapter) > currentCidx) continue;
    if (text.includes(candidate)) return true;
  }
  return false;
}

type BenignLeak = { chapter: string; entity: string; reason: string };

// Each entry documents an extractor false-negative or content-pipeline gap
// that surfaces as a "leak" without being a real spoiler. Removing entries
// requires either fixing the extractor (src/lib/spoiler-index.ts) or
// reauthoring the chapter. Adding entries should always include a reason.
const KNOWN_BENIGN_LEAKS: ReadonlyArray<BenignLeak> = [
  {
    chapter: '2.1',
    entity: 'November 1961',
    reason:
      '2.1 key_event "In November 1961, at fourteen, Ferguson breaks his left arm…" — extractor LEADING_DROP filter discards "In November 1961" as a sentence fragment, so the date is first registered in 2.4 where it appears in a cleaner run. Substring match in 2.1 prose is not a forward reference; the reader of 2.1 reads the full date in narrative context.',
  },
];

const KNOWN_BENIGN_KEYS = new Set(
  KNOWN_BENIGN_LEAKS.map((b) => `${b.chapter}:${b.entity}`),
);

type Leak = { entity: string; firstChapter: string };

function findLeaks(chapter: string, text: string): Leak[] {
  const currentCidx = chapterOrdinal(chapter);
  const leaks: Leak[] = [];
  for (const [entity, firstChapter] of Object.entries(spoilerIndex.index)) {
    if (chapterOrdinal(firstChapter) <= currentCidx) continue;
    if (!textContains(entity, text)) continue;
    if (isShielded(entity, text, currentCidx)) continue;
    if (KNOWN_BENIGN_KEYS.has(`${chapter}:${entity}`)) continue;
    leaks.push({ entity, firstChapter });
  }
  return leaks;
}

type ChapterRef = { id: string; slug: string };

const FERGUSON_CHAPTERS: ChapterRef[] = [
  { id: '1.1', slug: '1-1' },
  { id: '1.2', slug: '1-2' },
  { id: '1.3', slug: '1-3' },
  { id: '1.4', slug: '1-4' },
  { id: '2.1', slug: '2-1' },
  { id: '2.2', slug: '2-2' },
  { id: '2.3', slug: '2-3' },
  { id: '2.4', slug: '2-4' },
];

test.describe('spoiler-wall — semantic forward-leak check', () => {
  test('spoiler-index schema matches what the spec expects', () => {
    expect(spoilerIndex.schema_version).toBe('spoiler-index/1');
    expect(Object.keys(spoilerIndex.index).length).toBeGreaterThan(50);
  });

  for (const ch of FERGUSON_CHAPTERS) {
    test(`/chapter/${ch.slug} real prose has no forward-leak entities`, async ({ page }) => {
      await page.goto(`/chapter/${ch.slug}`);
      const real = page.locator(`.redacted-block[data-chapter="${ch.id}"] .redacted-real`);
      await expect(real).toBeAttached();

      const text = (await real.textContent()) ?? '';
      const leaks = findLeaks(ch.id, text);

      expect(
        leaks,
        leaks.length === 0
          ? ''
          : `Forward-leak entities in chapter ${ch.id} real prose:\n  ` +
              leaks.map((l) => `"${l.entity}" (first introduced in ${l.firstChapter})`).join('\n  '),
      ).toEqual([]);
    });
  }

  test('/divergence/2-1 all rendered real-prose blocks have no forward leaks', async ({ page }) => {
    // Divergence routing renders one redacted-block per Ferguson present in the
    // part. v1 content has F1 chapters covering more than one slot (1.1+1.4 and
    // 2.1+2.4 both tagged ferguson:1), so the page may render fewer than four
    // blocks. Iterate over whatever is actually attached rather than hardcoding
    // expected chapter ids — divergence column structure is 8b-4's job.
    await page.goto('/divergence/2-1');

    const blocks = await page.locator('.redacted-block[data-chapter]').all();
    expect(blocks.length, 'divergence page should render at least one redacted-block').toBeGreaterThan(0);

    for (const block of blocks) {
      const chapter = (await block.getAttribute('data-chapter')) ?? '';
      const real = block.locator('.redacted-real');
      await expect(real).toBeAttached();

      const text = (await real.textContent()) ?? '';
      const leaks = findLeaks(chapter, text);

      expect(
        leaks,
        leaks.length === 0
          ? ''
          : `Forward-leak entities in /divergence/2-1 block ${chapter}:\n  ` +
              leaks.map((l) => `"${l.entity}" (first introduced in ${l.firstChapter})`).join('\n  '),
      ).toEqual([]);
    }
  });
});
