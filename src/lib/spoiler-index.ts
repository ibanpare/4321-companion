/**
 * Build-time spoiler-index generation.
 *
 * Walks the committed chapter frontmatter and emits a deterministic
 * `{ entity: first_introduced_in_chapter }` map. Used as ground truth by the
 * semantic spoiler-wall E2E test (Step 8b): "if a reader is at ordinal N, no
 * entity that first appears in chapter N+k should leak into the rendered DOM."
 *
 * False positives (noisy entities like "Game" or "Cadillac") are harmless —
 * the test only asserts the string DOES NOT appear, and noise won't appear
 * anyway. False negatives are a real risk (missed spoiler leak), so the
 * extractor leans aggressive: solo capitalized words + multi-word runs +
 * structured frontmatter fields. Sentence-initial filtering is handled by
 * the common-word blacklist below, not by parsing sentence boundaries.
 *
 * Pure functions. I/O lives in `scripts/build-spoiler-index.ts`.
 */

import type { ChapterData } from '../schemas/chapter';

export const SPOILER_INDEX_SCHEMA_VERSION = 'spoiler-index/1';

export type ChapterEntities = {
  chapter: string;
  ordinal: number;
  entities: string[];
};

export type SpoilerIndex = {
  schema_version: string;
  index: Record<string, string>;
};

// Solo capitalized words to drop. Months/days are here because solo "March"
// or "Sunday" is rarely a useful entity, but they remain valid as the head of
// a multi-word run ("March 7, 1923") — the leading-drop list below excludes
// them.
const SOLO_BLACKLIST = new Set([
  'A', 'An', 'The',
  'And', 'But', 'Or', 'Nor', 'For', 'So', 'Yet',
  'After', 'Although', 'As', 'Because', 'Before', 'During', 'If',
  'Once', 'Since', 'Though', 'Unless', 'Until', 'When', 'Whenever',
  'Where', 'While', 'Whereas',
  'Across', 'Against', 'Among', 'Around', 'At', 'Below', 'Beneath',
  'Beside', 'Between', 'Beyond', 'By', 'Despite', 'Except', 'From',
  'In', 'Inside', 'Of', 'Off', 'On', 'Onto', 'Out', 'Outside', 'Over',
  'Past', 'Through', 'Throughout', 'To', 'Toward', 'Under', 'Up',
  'With', 'Within', 'Without',
  'He', 'She', 'It', 'They', 'We', 'I', 'You',
  'His', 'Her', 'Their', 'Our', 'Its', 'My', 'Your',
  'This', 'That', 'These', 'Those',
  'Here', 'There', 'Now', 'Then', 'Today', 'Tomorrow', 'Yesterday',
  'Soon', 'Later', 'Often', 'Sometimes', 'Rarely', 'Always', 'Never',
  'All', 'Some', 'Many', 'Most', 'Every', 'Each', 'Both', 'No', 'None',
  'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Have', 'Had', 'Has', 'Is', 'Was', 'Were', 'Be', 'Been', 'Being',
  'Do', 'Did', 'Does',
  'Mr', 'Mrs', 'Ms', 'Dr',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]);

// Tokens that, when leading a multi-word run, mean the run is a sentence
// fragment, not an entity ("After Nixon's", "Between January 1958"). The
// solo pass picks up the real entity inside the dropped span. Months/days
// are intentionally excluded — they are valid date heads.
const LEADING_DROP = new Set(
  [...SOLO_BLACKLIST].filter(
    (t) =>
      ![
        'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ].includes(t),
  ),
);

// A multi-word run starts on a cap-word or digit, continues through one or
// more "steps" of (optional connector words) + (cap-word or digit). The
// pattern guarantees the run ends on a cap-word/digit (never on a dangling
// connector), and that runs contain at least two cap-word/digit tokens.
// Connectors are limited to genuine name-internal joiners. "and" / "&" /
// "the" are excluded — they almost always conjoin two unrelated entities or
// glue a sentence fragment ("December the Newark apartment").
const MULTIWORD_RE =
  /\b(?:[A-Z][A-Za-zÀ-ɏ'’-]*|\d+)(?:(?:\s+(?:of|de|von|van|le|la|du))*\s+(?:[A-Z][A-Za-zÀ-ɏ'’-]*|\d+))+\b/g;

const CONNECTORS = new Set(['of', 'de', 'von', 'van', 'le', 'la', 'du']);

// Continuation allows uppercase so hyphenated names ("Anne-Marie",
// "Jean-Paul") match as a single token. False-positive risk (e.g. "iPhone")
// is negligible in literary prose.
const SOLO_RE = /\b[A-Z][A-Za-zà-ɏ'’-]+\b/g;

export function extractEntities(text: string): string[] {
  const out = new Set<string>();

  // Multi-word runs with a sentence-head lead ("After Nixon's",
  // "In November 1961") get the leading drop-tokens trimmed off. If the
  // remaining suffix is still ≥ 2 meaningful tokens, the trimmed run is
  // added as an entity ("November 1961"). Otherwise the run is discarded
  // entirely and the solo-word pass below picks up the real entity
  // ("Nixon's") on its own.
  const multiSpans: Array<{ start: number; end: number }> = [];
  for (const m of text.matchAll(MULTIWORD_RE)) {
    if (m.index === undefined) continue;
    const tokens = m[0].split(/\s+/);

    let trimIdx = 0;
    while (trimIdx < tokens.length && LEADING_DROP.has(tokens[trimIdx])) trimIdx++;

    if (trimIdx === 0) {
      out.add(m[0]);
      multiSpans.push({ start: m.index, end: m.index + m[0].length });
      continue;
    }

    // Recovery branch: drop the leading sentence-head, validate the
    // remainder is still a real multi-word (≥ 2 non-connector tokens).
    // Dropped lead tokens are all in SOLO_BLACKLIST already, so absorbing
    // them into the multiSpan doesn't change the solo pass's outcome —
    // we keep the full original span for simplicity.
    const recoveredTokens = tokens.slice(trimIdx);
    const meaningful = recoveredTokens.filter((t) => !CONNECTORS.has(t));
    if (meaningful.length < 2) continue;

    out.add(recoveredTokens.join(' '));
    multiSpans.push({ start: m.index, end: m.index + m[0].length });
  }

  for (const m of text.matchAll(SOLO_RE)) {
    if (m.index === undefined) continue;
    const tok = m[0];
    const inside = multiSpans.some(
      (s) => m.index! >= s.start && m.index! + tok.length <= s.end,
    );
    if (inside) continue;
    if (SOLO_BLACKLIST.has(tok)) continue;
    out.add(tok);
  }

  return [...out].sort();
}

export function entitiesFromChapter(c: ChapterData): string[] {
  const out = new Set<string>();

  for (const tok of extractEntities(c.summary)) out.add(tok);

  if (c.chapter_type === 'ferguson') {
    // Structured strings still go through the prose extractor: location may
    // contain parens, semicolons, or LLM prose creep like "died at Camp
    // Paradise"; partner / sibling names are usually clean but defensively
    // tokenized so any future format drift surfaces as entities, not blobs.
    if (c.location) {
      for (const tok of extractEntities(c.location)) out.add(tok);
    }
    if (c.partner) {
      for (const tok of extractEntities(c.partner)) out.add(tok);
    }
    for (const sib of c.family.siblings_and_cousins) {
      for (const tok of extractEntities(sib.name)) out.add(tok);
    }
    for (const ev of c.key_events) {
      for (const tok of extractEntities(ev)) out.add(tok);
    }
  }

  return [...out].sort();
}

export function buildIndex(chapters: readonly ChapterEntities[]): SpoilerIndex {
  const sorted = [...chapters].sort((a, b) => a.ordinal - b.ordinal);
  const seen: Record<string, string> = {};
  for (const ch of sorted) {
    for (const ent of ch.entities) {
      if (!(ent in seen)) seen[ent] = ch.chapter;
    }
  }
  const index: Record<string, string> = {};
  for (const k of Object.keys(seen).sort()) index[k] = seen[k];
  return {
    schema_version: SPOILER_INDEX_SCHEMA_VERSION,
    index,
  };
}
