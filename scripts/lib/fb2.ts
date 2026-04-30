/**
 * Pure FB2 parsing helpers used by `scripts/split-fb2.ts`.
 *
 * FB2 is XML wrapped in some named/numeric entities. The book this project
 * targets has flat sections (no nesting), so the regex-based extraction is
 * safe here. Helpers are pure and dependency-free so they can be unit-tested
 * without spinning up the full split-fb2 CLI against a real .fb2 file.
 */

export function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

export function stripInlineTags(s: string): string {
  return s.replace(/<[^>]+>/g, '');
}

export function extractParagraphs(body: string): string[] {
  const out: string[] = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const text = decodeEntities(stripInlineTags(m[1])).replace(/\s+/g, ' ').trim();
    if (text) out.push(text);
  }
  return out;
}
