import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

import { chapterSchema, type ChapterData, type FergusonChapter } from '../../src/schemas/chapter';

export type PriorFactsOptions = {
  contentDir?: string;
};

const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---/;

function parseChapterMd(path: string): ChapterData | null {
  const text = readFileSync(path, 'utf8');
  const match = text.match(FRONTMATTER_RE);
  if (!match) return null;
  const data = parseYaml(match[1]);
  const result = chapterSchema.safeParse(data);
  return result.success ? result.data : null;
}

function formatFergusonChapter(c: FergusonChapter): string {
  const lines: string[] = [];
  lines.push(`CHAPTER ${c.chapter} (Ferguson ${c.ferguson ?? '?'}):`);
  lines.push(`Summary: ${c.summary}`);
  if (c.location) lines.push(`Location: ${c.location}`);
  if (c.age !== null && c.year !== null) {
    lines.push(`Age ${c.age}, Year ${c.year}`);
  } else if (c.year !== null) {
    lines.push(`Year ${c.year}`);
  }
  if (c.family.siblings_and_cousins.length > 0) {
    const fam = c.family.siblings_and_cousins
      .map((s) => `${s.name} (${s.relation}, ${s.status ?? 'unknown'})`)
      .join('; ');
    lines.push(`Family: father=${c.family.father ?? 'unknown'}, mother=${c.family.mother ?? 'unknown'}; ${fam}`);
  } else {
    lines.push(`Family: father=${c.family.father ?? 'unknown'}, mother=${c.family.mother ?? 'unknown'}`);
  }
  if (c.partner) lines.push(`Partner: ${c.partner}`);
  if (c.key_events.length > 0) {
    lines.push('Key facts:');
    for (const ev of c.key_events) lines.push(`- ${ev}`);
  }
  return lines.join('\n');
}

export function priorFactsForChapter(
  chapterId: string,
  originText: string,
  opts: PriorFactsOptions = {},
): string {
  const match = chapterId.match(/^([1-7])\.([1-4])$/);
  if (!match) {
    throw new Error(`priorFactsForChapter: invalid chapter id ${chapterId}`);
  }
  const part = Number(match[1]);
  const ferguson = Number(match[2]);
  const contentDir = opts.contentDir ?? 'content/chapters';

  const blocks: string[] = [];
  blocks.push(`ORIGIN (chapter 1.0 — common to all four Fergusons):\n${originText.trim()}`);

  for (let p = 1; p < part; p++) {
    const path = join(contentDir, `${p}-${ferguson}.md`);
    if (!existsSync(path)) continue;
    const data = parseChapterMd(path);
    if (!data || data.chapter_type !== 'ferguson') continue;
    blocks.push(formatFergusonChapter(data));
  }

  return blocks.join('\n\n');
}
