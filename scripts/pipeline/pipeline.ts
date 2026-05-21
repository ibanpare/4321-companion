import { mkdirSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

import type { CallClaude } from './claude';
import { cacheLookup, cacheWrite, contentHash, MODEL_VERSION, PROMPT_VERSION } from './cache';
import { writeEscalation, type ReviewerFailure } from './escalate';
import { parseAuthorOutput, reviewSchema } from './schema-review';
import { SCHEMA_VERSION, type ChapterData } from '../../src/schemas/chapter';

export const MAX_ITERATIONS = 3;

export type PipelineOptions = {
  chapterId: string;
  rawChapter: string;
  priorFacts: string;
  callClaude: CallClaude;
  outputDir?: string;
  escalationDir?: string;
  reviewsDir?: string;
  cachePath?: string;
  llmReviewers?: LLMReviewer[];
  authorPrompt?: (args: AuthorPromptArgs) => { system: string; user: string };
};

export type AuthorPromptArgs = {
  chapterId: string;
  rawChapter: string;
  priorFacts: string;
  priorDraft?: string;
  priorFailures?: ReviewerFailure[];
};

export type LLMReviewer = {
  name: string;
  review(args: {
    chapterId: string;
    draft: ChapterData;
    rawChapter: string;
    priorFacts: string;
    callClaude: CallClaude;
  }): Promise<ReviewerFailure | null>;
};

export type PipelineResult =
  | {
      outcome: 'success';
      chapterPath: string;
      iterations: number;
      fromCache: boolean;
      deceasedTemplate?: boolean;
    }
  | {
      outcome: 'escalated';
      escalationPath: string;
      iterations: number;
    };

export async function runPipeline(opts: PipelineOptions): Promise<PipelineResult> {
  const {
    chapterId,
    rawChapter,
    priorFacts,
    callClaude,
    outputDir = 'content/chapters',
    escalationDir,
    reviewsDir = 'content/chapters/_reviews',
    cachePath,
    llmReviewers = [],
    authorPrompt = defaultAuthorPrompt,
  } = opts;

  // Empty raw → status:deceased template, no LLM call. Auster's structural
  // device: certain chapter slots (F2 after Part 2, F3 in 7.3) exist in the
  // table of contents but are blank in the source — split-fb2.ts emits these
  // as zero-byte files. Running the LLM on empty input would hallucinate.
  // Idempotent on file existence so hand-tuned summaries survive reruns.
  if (rawChapter.trim().length === 0) {
    const match = chapterId.match(/^([1-7])\.([1-4])$/);
    if (match) {
      mkdirSync(outputDir, { recursive: true });
      const chapterPath = join(outputDir, `${chapterId.replace('.', '-')}.md`);
      if (existsSync(chapterPath)) {
        return {
          outcome: 'success',
          chapterPath,
          iterations: 0,
          fromCache: false,
          deceasedTemplate: true,
        };
      }
      const part = Number(match[1]);
      const ferguson = Number(match[2]) as 1 | 2 | 3 | 4;
      const data: ChapterData = {
        chapter_type: 'ferguson',
        chapter: chapterId,
        part,
        summary: `Ferguson ${ferguson}'s narrative ends here. The source novel preserves this chapter slot but leaves it empty — there is no further story to tell.`,
        ferguson,
        status: 'deceased',
        age: null,
        year: null,
        location: null,
        family: { father: null, mother: null, siblings_and_cousins: [] },
        partner: null,
        key_events: [],
      };
      writeFileSync(chapterPath, renderChapterMarkdown(data));
      return {
        outcome: 'success',
        chapterPath,
        iterations: 0,
        fromCache: false,
        deceasedTemplate: true,
      };
    }
    // Chapter 1.0 (origin) with empty raw is a real bug — fall through to the
    // normal flow so the LLM error surfaces.
  }

  const hash = contentHash({
    rawChapter,
    priorFacts,
    promptVersion: PROMPT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    modelVersion: MODEL_VERSION,
  });

  const cached = cacheLookup(hash, cachePath);
  if (cached && existsSync(cached.output_path)) {
    return {
      outcome: 'success',
      chapterPath: cached.output_path,
      iterations: 0,
      fromCache: true,
    };
  }

  mkdirSync(reviewsDir, { recursive: true });
  const reviewsLog = join(reviewsDir, `${chapterId.replace('.', '-')}.jsonl`);

  const history: Array<{
    iteration: number;
    draft: string;
    failures: ReviewerFailure[];
  }> = [];

  let priorDraft: string | undefined;
  let priorFailures: ReviewerFailure[] | undefined;

  for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
    const { system, user } = authorPrompt({
      chapterId,
      rawChapter,
      priorFacts,
      priorDraft,
      priorFailures,
    });

    const draftText = await callClaude({
      model: 'claude-opus-4-7',
      systemPrompt: system,
      userPrompt: user,
    });

    const failures: ReviewerFailure[] = [];

    let parsed: unknown;
    try {
      parsed = parseAuthorOutput(draftText);
    } catch (err) {
      failures.push({
        reviewer: 'schema-compliance',
        reason: `author output is not valid JSON — ${(err as Error).message}`,
      });
    }

    let validated: ChapterData | null = null;
    if (parsed !== undefined) {
      const schemaResult = reviewSchema(parsed);
      if (schemaResult.verdict === 'fail') {
        failures.push({ reviewer: 'schema-compliance', reason: schemaResult.reason });
      } else {
        validated = schemaResult.data;
      }
    }

    if (validated) {
      for (const reviewer of llmReviewers) {
        const failure = await reviewer.review({
          chapterId,
          draft: validated,
          rawChapter,
          priorFacts,
          callClaude,
        });
        if (failure) failures.push(failure);
      }
    }

    logReview(reviewsLog, {
      chapter_id: chapterId,
      iteration,
      timestamp: new Date().toISOString(),
      failures,
      draft_bytes: draftText.length,
    });

    history.push({ iteration, draft: draftText, failures });

    if (failures.length === 0 && validated) {
      mkdirSync(outputDir, { recursive: true });
      const chapterPath = join(outputDir, `${chapterId.replace('.', '-')}.md`);
      writeFileSync(chapterPath, renderChapterMarkdown(validated));
      cacheWrite(
        hash,
        {
          chapter_id: chapterId,
          written_at: new Date().toISOString(),
          output_path: chapterPath,
        },
        cachePath,
      );
      return { outcome: 'success', chapterPath, iterations: iteration, fromCache: false };
    }

    priorDraft = draftText;
    priorFailures = failures;
  }

  const escalationPath = writeEscalation({
    chapterId,
    draft: history[history.length - 1]?.draft ?? '',
    iterations: history,
    outputDir: escalationDir,
  });

  return {
    outcome: 'escalated',
    escalationPath,
    iterations: history.length,
  };
}

function logReview(path: string, entry: Record<string, unknown>): void {
  appendFileSync(path, JSON.stringify(entry) + '\n');
}

function renderChapterMarkdown(data: ChapterData): string {
  const frontmatter = `---\n${toYaml(data)}---\n\n`;
  return frontmatter;
}

function toYaml(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null) return 'null\n';
  if (typeof value === 'string') {
    const ambiguous =
      /^-?\d+(\.\d+)?$/.test(value) ||
      /^(true|false|null|yes|no|on|off)$/i.test(value) ||
      value === '';
    const needsQuote = ambiguous || /[:#&*!|>'"%@`]|^\s|\s$/.test(value) || value.includes('\n');
    const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return needsQuote ? `"${escaped}"\n` : `${value}\n`;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return `${value}\n`;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]\n';
    return (
      '\n' +
      value
        .map((item) => {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            const entries = Object.entries(item as Record<string, unknown>);
            const [first, ...rest] = entries;
            let out = `${pad}- ${first[0]}: ${toYaml(first[1], indent + 1).trimStart()}`;
            for (const [k, v] of rest) out += `${pad}  ${k}: ${toYaml(v, indent + 1).trimStart()}`;
            return out;
          }
          return `${pad}- ${toYaml(item, indent + 1).trimStart()}`;
        })
        .join('')
    );
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}\n';
    return (
      (indent > 0 ? '\n' : '') +
      entries
        .map(([k, v]) => {
          const rendered = toYaml(v, indent + 1);
          if (rendered.startsWith('\n')) {
            return `${pad}${k}:${rendered}`;
          }
          return `${pad}${k}: ${rendered}`;
        })
        .join('')
    );
  }
  return '\n';
}

function fergusonSystemPrompt(chapterId: string): string {
  return `You are the author agent for the 4 3 2 1 Companion — annotated notes for Paul Auster's 2017 novel.

Your job: produce a JSON object describing a single chapter, matching the exact schema below. Output ONLY the JSON, no prose around it.

Structural convention: chapter IDs look like "P.N" where P is the part (1-7) and N is the Ferguson number (1-4). Chapter "1.1" = Ferguson 1 at part 1. Chapter "2.3" = Ferguson 3 at part 2. The four Fergusons diverge from birth onward — chapter P.N describes Ferguson N's specific timeline, not a "shared pre-divergence" childhood. Always set ferguson=N for chapter P.N (e.g. chapter "1.2" → ferguson: 2). The only exception is origin (chapter 1.0), which has chapter_type="origin".

Schema fields (for chapter_type="ferguson"):
{
  "chapter_type": "ferguson",
  "chapter": string matching /^[1-7]\\.[0-4]$/ (e.g. "1.1"),
  "part": integer 1..7,
  "summary": short paragraph (~3-5 sentences) describing this Ferguson's state at this chapter,
  "ferguson": 1|2|3|4|null,
  "status": "alive"|"deceased"|"absent",
  "age": integer|null,
  "year": integer|null,
  "location": string|null,
  "family": {
    "father": "alive"|"deceased"|"estranged"|null,
    "mother": "alive"|"deceased"|"estranged"|null,
    "siblings_and_cousins": [{"name": string, "relation": string, "status": "alive"|"deceased"|"estranged"|null}]
  },
  "partner": string|null,
  "key_events": [string, ...]
}

Voice: scholarly, emotionally still, 1970s literary quarterly. Short sentences. Ink-on-cream. No exclamation points, no marketing language, no spoiler foreshadowing. Do not include raw quotations from the novel (fair-use posture — paraphrase tightly).

Spoiler-safety: you only know events through chapter ${chapterId} and everything before it. Do not reference people, places, or events that haven't been introduced by the end of the chapter you're summarizing.`;
}

function originSystemPrompt(): string {
  return `You are the author agent for the 4 3 2 1 Companion — annotated notes for Paul Auster's 2017 novel.

Your job: produce a JSON object describing the ORIGIN chapter (1.0), the shared pre-divergence prologue. Output ONLY the JSON, no prose around it.

Schema fields (chapter_type="origin"):
{
  "chapter_type": "origin",
  "chapter": "1.0",
  "part": 1,
  "summary": short paragraph (~3-5 sentences) describing the family seed that gives rise to all four Fergusons
}

The summary should establish: how the family arrived in America (Isaac Reznikoff renamed to Ichabod Ferguson at Ellis Island, 1900), the immigrant struggle through to Stanley's generation in Newark, Stanley meeting Rose Adler in 1943, and the single shared moment — the March 3, 1947 birth of Archibald Isaac Ferguson — from which the narrative splits into four. Stop at the birth.

Voice: scholarly, emotionally still, 1970s literary quarterly. Short sentences. Ink-on-cream. No exclamation points, no marketing language, no spoiler foreshadowing. Do not include raw quotations from the novel (fair-use posture — paraphrase tightly).

Spoiler-safety: you know only the origin chapter, nothing after. Do NOT reference any of the four divergent Ferguson timelines (Ferguson 1, 2, 3, or 4), any post-birth event, or any character or place not introduced in the origin text. The reader's saved position when they read this page is "Origin only — haven't started Part 1," so any hint at a divergent future breaks the spoiler wall.`;
}

function buildFailureBlock(args: AuthorPromptArgs): string {
  return args.priorFailures && args.priorFailures.length > 0
    ? `\n\nREVIEWER FAILURES TO FIX:\n${args.priorFailures.map((f) => `- ${f.reviewer}: ${f.reason}`).join('\n')}\n\nPrior draft (fix this, do not restart from scratch):\n${args.priorDraft ?? ''}`
    : '';
}

export function defaultAuthorPrompt(args: AuthorPromptArgs): { system: string; user: string } {
  if (args.chapterId === '1.0') {
    return {
      system: originSystemPrompt(),
      user: `Write the origin chapter (1.0). This is the shared pre-divergence prologue — stop at the March 3, 1947 birth of Archibald Isaac Ferguson; nothing about the four divergent timelines that follow.

Raw chapter text:
${args.rawChapter}${buildFailureBlock(args)}`,
    };
  }

  return {
    system: fergusonSystemPrompt(args.chapterId),
    user: `Write chapter ${args.chapterId}.

Prior-chapter facts you may reference (cumulative through the end of the immediately preceding chapter):
${args.priorFacts}

Raw chapter text:
${args.rawChapter}${buildFailureBlock(args)}`,
  };
}
