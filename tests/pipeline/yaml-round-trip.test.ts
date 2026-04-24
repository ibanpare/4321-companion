import { describe, expect, it } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse as parseYaml } from 'yaml';

import { runPipeline } from '../../scripts/pipeline/pipeline';
import { chapterSchema } from '../../src/schemas/chapter';
import type { CallClaude } from '../../scripts/pipeline/claude';

const VALID_CHAPTER = {
  chapter_type: 'ferguson',
  chapter: '1.2',
  part: 1,
  summary: 'A chapter where the number-like chapter id must survive YAML round-trip as a string.',
  ferguson: 2,
  status: 'alive',
  age: 6,
  year: 1953,
  location: 'Newark, New Jersey',
  family: { father: 'alive', mother: 'alive', siblings_and_cousins: [] },
  partner: null,
  key_events: ['The store burns.', 'The family stays.'],
};

describe('YAML round-trip', () => {
  it('generated .md parses back into a schema-valid chapter (chapter "1.2" stays a string, not a number)', async () => {
    const root = join(tmpdir(), `yaml-rt-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const outputDir = join(root, 'chapters');
    const cachePath = join(root, 'pipeline.json');
    const reviewsDir = join(root, '_reviews');

    const validLLM: CallClaude = async () => JSON.stringify(VALID_CHAPTER);

    const result = await runPipeline({
      chapterId: '1.2',
      rawChapter: 'raw',
      priorFacts: 'prior',
      originText: 'origin',
      callClaude: validLLM,
      outputDir,
      reviewsDir,
      cachePath,
    });

    expect(result.outcome).toBe('success');
    if (result.outcome !== 'success') throw new Error('expected success');

    const md = readFileSync(result.chapterPath, 'utf8');
    const fmMatch = md.match(/^---\n([\s\S]*?)\n---\n/);
    expect(fmMatch).not.toBeNull();
    const parsed = parseYaml(fmMatch![1]);

    expect(typeof parsed.chapter).toBe('string');
    expect(parsed.chapter).toBe('1.2');

    const zodCheck = chapterSchema.safeParse(parsed);
    if (!zodCheck.success) {
      throw new Error(
        `schema mismatch: ${zodCheck.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      );
    }

    rmSync(root, { recursive: true, force: true });
  });
});
