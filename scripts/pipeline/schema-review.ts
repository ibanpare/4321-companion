import { chapterSchema, type ChapterData } from '../../src/schemas/chapter';

export type ReviewResult =
  | { verdict: 'pass'; data: ChapterData }
  | { verdict: 'fail'; reason: string };

export function reviewSchema(raw: unknown): ReviewResult {
  const result = chapterSchema.safeParse(raw);
  if (result.success) {
    return { verdict: 'pass', data: result.data };
  }
  const issues = result.error.issues
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
  return { verdict: 'fail', reason: `schema validation failed — ${issues}` };
}

export function parseAuthorOutput(text: string): unknown {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  const body = fencedMatch ? fencedMatch[1] : trimmed;
  return JSON.parse(body);
}
