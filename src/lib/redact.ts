/**
 * Build-time spoiler-wall redaction.
 *
 * Replaces every word with same-length runs of `#`, preserving punctuation,
 * em-dashes, line breaks, and inter-word spacing. Sentences keep their
 * rhythm — the reader can sense the prose breathing under the redaction
 * without reading it. See DESIGN.md → "Spoiler Wall — Shape-Preserving
 * Redaction" for the full spec and rationale.
 *
 * Pure function. Run at build time only — never on rendered DOM at runtime.
 */

// A "word" is a Unicode-aware run of letters, marks, digits, or apostrophes
// (straight or curly). Everything else (spaces, punctuation, dashes, line
// breaks) passes through unchanged.
const WORD_RE = /[\p{L}\p{M}\p{N}'‘’]+/gu;

export function redact(text: string): string {
  return text.replace(WORD_RE, (word) => '#'.repeat([...word].length));
}

export function redactLines(lines: readonly string[]): string[] {
  return lines.map((l) => redact(l));
}

/**
 * Combine summary + key_events into the single mono-styled block that the
 * spoiler wall shows in place of the structured prose. Bullets are preserved
 * with an em-dash prefix to mirror the real chapter view's `events li::before`.
 */
export function buildRedactedBlock(summary: string, keyEvents: readonly string[]): string {
  const head = redact(summary);
  const bullets = keyEvents.map((e) => `— ${redact(e)}`);
  return [head, '', ...bullets].join('\n');
}

/**
 * Map a chapter id (e.g. "1.0", "1.3", "2.4") to its reading-order ordinal.
 * Origin (1.0) → 0; Ferguson chapters → 1..N. v1 covers Parts 1-2 only,
 * giving ordinals 0..8. Future parts add 4 per part (Part 4's missing
 * Ferguson must be handled when those chapters land).
 */
export function chapterOrdinal(chapter: string): number {
  if (chapter === '1.0') return 0;
  const [partStr, fergStr] = chapter.split('.');
  const part = Number.parseInt(partStr, 10);
  const ferg = Number.parseInt(fergStr, 10);
  if (!Number.isFinite(part) || !Number.isFinite(ferg)) {
    throw new Error(`chapterOrdinal: invalid chapter id ${JSON.stringify(chapter)}`);
  }
  return (part - 1) * 4 + ferg;
}
