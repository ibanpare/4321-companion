import { describe, expect, it, beforeEach } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { runPipeline } from '../../scripts/pipeline/pipeline';
import { cacheWrite, contentHash, MODEL_VERSION, PROMPT_VERSION } from '../../scripts/pipeline/cache';
import { SCHEMA_VERSION } from '../../src/schemas/chapter';
import type { CallClaude } from '../../scripts/pipeline/claude';

const RAW_CHAPTER = 'sample raw chapter text — age 6, Maplewood, prosperous.';
const ORIGIN_TEXT = 'sample origin text — Stanley arrives, Archibald born 1947.';
const PRIOR_FACTS = '- Stanley Ferguson married Rose Adler.\n- Archibald born 1947-03-03.';

function tmpWorkspace(): {
  outputDir: string;
  escalationDir: string;
  reviewsDir: string;
  cachePath: string;
  cleanup: () => void;
} {
  const root = join(tmpdir(), `pipeline-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(root, { recursive: true });
  return {
    outputDir: join(root, 'chapters'),
    escalationDir: join(root, '_escalations'),
    reviewsDir: join(root, '_reviews'),
    cachePath: join(root, 'pipeline.json'),
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

const VALID_CHAPTER_11 = {
  chapter_type: 'ferguson',
  chapter: '1.1',
  part: 1,
  summary:
    'Ferguson 1 grows up in Maplewood. The appliance store prospers; the family is stable, quiet, and prosperous.',
  ferguson: 1,
  status: 'alive',
  age: 6,
  year: 1953,
  location: 'Maplewood, New Jersey',
  family: {
    father: 'alive',
    mother: 'alive',
    siblings_and_cousins: [],
  },
  partner: null,
  key_events: ['Appliance store prospers.', 'Family settles into Maplewood house.'],
};

describe('runPipeline', () => {
  let ws: ReturnType<typeof tmpWorkspace>;

  beforeEach(() => {
    ws = tmpWorkspace();
  });

  it('CRITICAL: stubbed LLM that always fails → after 3 iterations, escalation written, no chapter .md, LLM called exactly 3 times', async () => {
    let callCount = 0;
    const alwaysFailing: CallClaude = async () => {
      callCount++;
      return 'this is not JSON and never will be';
    };

    const result = await runPipeline({
      chapterId: '1.1',
      rawChapter: RAW_CHAPTER,
      originText: ORIGIN_TEXT,
      priorFacts: PRIOR_FACTS,
      callClaude: alwaysFailing,
      outputDir: ws.outputDir,
      escalationDir: ws.escalationDir,
      reviewsDir: ws.reviewsDir,
      cachePath: ws.cachePath,
    });

    expect(callCount).toBe(3);
    expect(result.outcome).toBe('escalated');
    if (result.outcome === 'escalated') {
      expect(result.iterations).toBe(3);
      expect(existsSync(result.escalationPath)).toBe(true);
    }
    expect(existsSync(join(ws.outputDir, '1-1.md'))).toBe(false);

    ws.cleanup();
  });

  it('cache hit skips the LLM call entirely', async () => {
    const chapterPath = join(ws.outputDir, '1-1.md');
    mkdirSync(ws.outputDir, { recursive: true });
    writeFileSync(chapterPath, '---\nchapter: 1.1\n---\n');
    const hash = contentHash({
      rawChapter: RAW_CHAPTER,
      promptVersion: PROMPT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      modelVersion: MODEL_VERSION,
    });
    cacheWrite(
      hash,
      { chapter_id: '1.1', written_at: new Date().toISOString(), output_path: chapterPath },
      ws.cachePath,
    );

    let callCount = 0;
    const throwingLLM: CallClaude = async () => {
      callCount++;
      throw new Error('LLM must not be called on cache hit');
    };

    const result = await runPipeline({
      chapterId: '1.1',
      rawChapter: RAW_CHAPTER,
      originText: ORIGIN_TEXT,
      priorFacts: PRIOR_FACTS,
      callClaude: throwingLLM,
      outputDir: ws.outputDir,
      escalationDir: ws.escalationDir,
      reviewsDir: ws.reviewsDir,
      cachePath: ws.cachePath,
    });

    expect(callCount).toBe(0);
    expect(result.outcome).toBe('success');
    if (result.outcome === 'success') {
      expect(result.fromCache).toBe(true);
      expect(result.iterations).toBe(0);
    }

    ws.cleanup();
  });

  it('happy path: valid output on first iteration → chapter .md written, 1 iteration, no escalation', async () => {
    let callCount = 0;
    const validLLM: CallClaude = async () => {
      callCount++;
      return JSON.stringify(VALID_CHAPTER_11);
    };

    const result = await runPipeline({
      chapterId: '1.1',
      rawChapter: RAW_CHAPTER,
      originText: ORIGIN_TEXT,
      priorFacts: PRIOR_FACTS,
      callClaude: validLLM,
      outputDir: ws.outputDir,
      escalationDir: ws.escalationDir,
      reviewsDir: ws.reviewsDir,
      cachePath: ws.cachePath,
    });

    expect(callCount).toBe(1);
    expect(result.outcome).toBe('success');
    if (result.outcome === 'success') {
      expect(result.iterations).toBe(1);
      expect(result.fromCache).toBe(false);
      expect(existsSync(result.chapterPath)).toBe(true);
      const md = readFileSync(result.chapterPath, 'utf8');
      expect(md).toContain('chapter: "1.1"');
      expect(md).toContain('ferguson: 1');
    }
    expect(existsSync(join(ws.escalationDir, '1-1.md'))).toBe(false);

    ws.cleanup();
  });

  it('recovery path: fails iteration 1, passes iteration 2 → chapter written, no escalation, 2 LLM calls', async () => {
    let callCount = 0;
    const recoveringLLM: CallClaude = async () => {
      callCount++;
      if (callCount === 1) return 'not valid JSON';
      return JSON.stringify(VALID_CHAPTER_11);
    };

    const result = await runPipeline({
      chapterId: '1.1',
      rawChapter: RAW_CHAPTER,
      originText: ORIGIN_TEXT,
      priorFacts: PRIOR_FACTS,
      callClaude: recoveringLLM,
      outputDir: ws.outputDir,
      escalationDir: ws.escalationDir,
      reviewsDir: ws.reviewsDir,
      cachePath: ws.cachePath,
    });

    expect(callCount).toBe(2);
    expect(result.outcome).toBe('success');
    if (result.outcome === 'success') {
      expect(result.iterations).toBe(2);
    }

    ws.cleanup();
  });
});
