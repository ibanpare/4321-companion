/**
 * Generates `src/data/spoiler-index.json` — a deterministic
 * `{ entity: first_introduced_in_chapter }` map derived from
 * `content/chapters/*.md`. See `src/lib/spoiler-index.ts` for the extractor;
 * this file is the I/O wrapper.
 *
 * Wired into `npm run build` so the fixture is always fresh in CI and locally.
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse as parseYaml } from 'yaml';

import { chapterSchema, type ChapterData } from '../src/schemas/chapter';
import { chapterOrdinal } from '../src/lib/redact';
import {
  buildIndex,
  entitiesFromChapter,
  type ChapterEntities,
} from '../src/lib/spoiler-index';

const CONTENT_DIR = 'content/chapters';
const OUTPUT_PATH = 'src/data/spoiler-index.json';
const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---/;

function parseChapter(path: string): ChapterData | null {
  const text = readFileSync(path, 'utf8');
  const m = text.match(FRONTMATTER_RE);
  if (!m) return null;
  const data = parseYaml(m[1]);
  const result = chapterSchema.safeParse(data);
  return result.success ? result.data : null;
}

function main(): void {
  const files = readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .sort();

  const chapters: ChapterEntities[] = [];
  for (const f of files) {
    const data = parseChapter(join(CONTENT_DIR, f));
    if (!data) {
      console.error(`spoiler-index: skipped invalid frontmatter in ${f}`);
      continue;
    }
    chapters.push({
      chapter: data.chapter,
      ordinal: chapterOrdinal(data.chapter),
      entities: entitiesFromChapter(data),
    });
  }

  const index = buildIndex(chapters);
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(index, null, 2) + '\n');

  const total = Object.keys(index.index).length;
  console.log(
    `spoiler-index: wrote ${total} entities across ${chapters.length} chapters → ${OUTPUT_PATH}`,
  );
}

main();
