import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { callClaudeViaCLI } from './claude';
import { runPipeline } from './pipeline';
import { priorFactsForChapter } from './prior-facts';
import { defaultReviewers } from './reviewers';

function usage(): never {
  console.error('Usage: bun run scripts/pipeline/generate-notes.ts <chapter_id>');
  console.error('Example: bun run scripts/pipeline/generate-notes.ts 1.1');
  process.exit(1);
}

function slug(chapterId: string): string {
  return chapterId.replace('.', '-');
}

function readRaw(chapterId: string): string {
  const path = join('content/raw-chapters', `${slug(chapterId)}.txt`);
  try {
    return readFileSync(path, 'utf8');
  } catch (err) {
    console.error(`Could not read ${path}: ${(err as Error).message}`);
    console.error('Did you run `bun run split-fb2` first? (See README)');
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const chapterId = process.argv[2];
  if (!chapterId || !/^[1-7]\.[0-4]$/.test(chapterId)) {
    usage();
  }

  const isOrigin = chapterId === '1.0';
  const rawChapter = readRaw(chapterId);
  const priorFacts = isOrigin ? '' : priorFactsForChapter(chapterId, readRaw('1.0'));

  console.log(
    `[generate-notes] chapter ${chapterId} — ${rawChapter.length} chars raw, ${priorFacts.length} chars prior facts, starting pipeline…`,
  );

  const result = await runPipeline({
    chapterId,
    rawChapter,
    priorFacts,
    callClaude: callClaudeViaCLI,
    llmReviewers: defaultReviewers,
  });

  if (result.outcome === 'success') {
    const src = result.deceasedTemplate
      ? 'deceased template (empty raw)'
      : result.fromCache
        ? 'cache'
        : `${result.iterations} iteration(s)`;
    console.log(`[generate-notes] ✓ chapter ${chapterId} → ${result.chapterPath} (${src})`);
    process.exit(0);
  } else {
    console.error(
      `[generate-notes] ✗ chapter ${chapterId} escalated after ${result.iterations} iterations → ${result.escalationPath}`,
    );
    console.error('Hand-fix the draft or adjust prompts, then rerun.');
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(`[generate-notes] unexpected error: ${(err as Error).message}`);
  console.error(err);
  process.exit(3);
});
