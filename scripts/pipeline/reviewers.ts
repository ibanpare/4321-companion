import type { CallClaude } from './claude';
import type { LLMReviewer } from './pipeline';

type ReviewerVerdict = { verdict: 'pass' } | { verdict: 'fail'; reason: string };

function parseVerdict(raw: string): ReviewerVerdict {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  const body = fenced ? fenced[1] : trimmed;
  try {
    const parsed = JSON.parse(body) as { verdict?: string; reason?: string };
    if (parsed.verdict === 'pass') return { verdict: 'pass' };
    if (parsed.verdict === 'fail') {
      return { verdict: 'fail', reason: parsed.reason ?? 'no reason given' };
    }
    return { verdict: 'fail', reason: `unrecognised verdict: ${JSON.stringify(parsed)}` };
  } catch (err) {
    return { verdict: 'fail', reason: `reviewer output not valid JSON — ${(err as Error).message}` };
  }
}

const REVIEWER_MODEL = 'claude-sonnet-4-6' as const;

const SPOILER_CHECK_SYSTEM = `You are the spoiler-check reviewer for the 4 3 2 1 Companion.

Your job: check a draft chapter summary for spoiler leakage. The reader of this chapter has read up to and including the chapter being summarised, plus everything before it. They have NOT read anything after this chapter.

Spoiler leakage = the draft mentions a person, place, or event that has not yet been introduced by the end of the raw chapter you are given (or the prior-chapter context).

Output EXACTLY one JSON object: {"verdict":"pass"} or {"verdict":"fail","reason":"short explanation"}.
Nothing else. No prose.`;

const FACT_CHECK_SYSTEM = `You are the fact-check reviewer for the 4 3 2 1 Companion.

Your job: check that every specific claim in the draft summary (ages, years, places, relationships, named events) is supported by the raw chapter text or the prior-chapter context. Minor rephrasing and light inference are fine; inventing details is not.

Output EXACTLY one JSON object: {"verdict":"pass"} or {"verdict":"fail","reason":"short explanation pointing to the unsupported claim"}.
Nothing else. No prose.`;

export const spoilerCheckReviewer: LLMReviewer = {
  name: 'spoiler-check',
  async review({ draft, rawChapter, priorFacts, callClaude }) {
    const user = `DRAFT SUMMARY (JSON):
${JSON.stringify(draft, null, 2)}

PRIOR-CHAPTER CONTEXT (origin plus same-Ferguson prior chapters):
${priorFacts}

RAW TEXT of the chapter being summarised:
${rawChapter}

Does the draft reference any person, place, or event not introduced by the end of the raw chapter above (or already established in the prior-chapter context)? Respond with the JSON verdict only.`;
    const result = await callClaude({
      model: REVIEWER_MODEL,
      systemPrompt: SPOILER_CHECK_SYSTEM,
      userPrompt: user,
    });
    const parsed = parseVerdict(result);
    if (parsed.verdict === 'pass') return null;
    return { reviewer: 'spoiler-check', reason: parsed.reason };
  },
};

export const factCheckReviewer: LLMReviewer = {
  name: 'fact-check',
  async review({ draft, rawChapter, priorFacts, callClaude }) {
    const user = `DRAFT SUMMARY (JSON):
${JSON.stringify(draft, null, 2)}

PRIOR-CHAPTER CONTEXT (origin plus same-Ferguson prior chapters):
${priorFacts}

RAW TEXT of the chapter being summarised:
${rawChapter}

Is every specific claim in the draft (ages, years, places, relationships, named events) supported by the raw text or prior context? Respond with the JSON verdict only.`;
    const result = await callClaude({
      model: REVIEWER_MODEL,
      systemPrompt: FACT_CHECK_SYSTEM,
      userPrompt: user,
    });
    const parsed = parseVerdict(result);
    if (parsed.verdict === 'pass') return null;
    return { reviewer: 'fact-check', reason: parsed.reason };
  },
};

export const defaultReviewers: LLMReviewer[] = [spoilerCheckReviewer, factCheckReviewer];
