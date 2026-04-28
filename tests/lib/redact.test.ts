import { describe, expect, it } from 'vitest';
import { buildRedactedBlock, chapterOrdinal, redact, redactLines } from '../../src/lib/redact';

describe('redact', () => {
  it('replaces words with same-length hash runs', () => {
    expect(redact('Hello world')).toBe('##### #####');
  });

  it('preserves punctuation and quotes', () => {
    expect(redact('Hello, world! "Quoted."')).toBe('#####, #####! "######."');
  });

  it('preserves em-dashes around words', () => {
    expect(redact('alone — quiet')).toBe('##### — #####');
  });

  it('preserves line breaks', () => {
    expect(redact('line one\nline two')).toBe('#### ###\n#### ###');
  });

  it('redacts numbers as words', () => {
    expect(redact('Age 9, 1956')).toBe('### #, ####');
  });

  it('treats straight apostrophes inside words as part of the word', () => {
    expect(redact("don't")).toBe('#####');
  });

  it('treats curly apostrophes inside words as part of the word', () => {
    expect(redact('don’t')).toBe('#####');
  });

  it('handles unicode letters with marks (accents) as one grapheme each', () => {
    // "café" is 4 user-perceived characters; redaction should produce 4 hashes
    expect(redact('café')).toBe('####');
  });

  it('preserves multi-paragraph rhythm', () => {
    const input = 'A sentence here.\n\nAnother sentence.';
    expect(redact(input)).toBe('# ######## ####.\n\n####### ########.');
  });

  it('returns an empty string for empty input', () => {
    expect(redact('')).toBe('');
  });
});

describe('redactLines', () => {
  it('redacts each line independently', () => {
    expect(redactLines(['Hello world', 'Goodbye now'])).toEqual(['##### #####', '####### ###']);
  });

  it('does not mutate the input array', () => {
    const input = ['one', 'two'];
    redactLines(input);
    expect(input).toEqual(['one', 'two']);
  });
});

describe('buildRedactedBlock', () => {
  it('joins summary and key events with em-dash bullets', () => {
    const out = buildRedactedBlock('A short summary.', ['First event', 'Second event']);
    expect(out).toBe('# ##### #######.\n\n— ##### #####\n— ###### #####');
  });

  it('handles empty key_events', () => {
    expect(buildRedactedBlock('Just the summary.', [])).toBe('#### ### #######.\n');
  });
});

describe('chapterOrdinal', () => {
  it('maps origin (1.0) to 0', () => {
    expect(chapterOrdinal('1.0')).toBe(0);
  });

  it('maps part-1 ferguson chapters to 1..4', () => {
    expect(chapterOrdinal('1.1')).toBe(1);
    expect(chapterOrdinal('1.2')).toBe(2);
    expect(chapterOrdinal('1.3')).toBe(3);
    expect(chapterOrdinal('1.4')).toBe(4);
  });

  it('maps part-2 ferguson chapters to 5..8', () => {
    expect(chapterOrdinal('2.1')).toBe(5);
    expect(chapterOrdinal('2.2')).toBe(6);
    expect(chapterOrdinal('2.3')).toBe(7);
    expect(chapterOrdinal('2.4')).toBe(8);
  });

  it('throws on malformed chapter ids', () => {
    expect(() => chapterOrdinal('weird')).toThrow();
  });
});
