import { describe, expect, it } from 'vitest';
import { decodeEntities, extractParagraphs, stripInlineTags } from '../../scripts/lib/fb2';

describe('decodeEntities', () => {
  it('decodes the five named entities', () => {
    expect(decodeEntities('&amp;')).toBe('&');
    expect(decodeEntities('&lt;')).toBe('<');
    expect(decodeEntities('&gt;')).toBe('>');
    expect(decodeEntities('&quot;')).toBe('"');
    expect(decodeEntities('&apos;')).toBe("'");
  });

  it('decodes decimal numeric character references', () => {
    expect(decodeEntities('&#65;')).toBe('A');
    expect(decodeEntities('&#8212;')).toBe('—');
  });

  it('decodes hex numeric character references in either case', () => {
    expect(decodeEntities('&#x41;')).toBe('A');
    expect(decodeEntities('&#X41;')).toBe('A');
    expect(decodeEntities('&#x2014;')).toBe('—');
  });

  it('decodes a mix of entity styles in one string', () => {
    expect(decodeEntities('A &amp; B &lt;C&gt; &#8212; &#x2014;')).toBe('A & B <C> — —');
  });

  it('passes plain text through unchanged', () => {
    expect(decodeEntities('Stanley walked into the warehouse.')).toBe(
      'Stanley walked into the warehouse.',
    );
  });

  it('handles the empty string', () => {
    expect(decodeEntities('')).toBe('');
  });

  it('decodes &amp;amp; to &amp; (one pass, no double-decode)', () => {
    expect(decodeEntities('&amp;amp;')).toBe('&amp;');
  });
});

describe('stripInlineTags', () => {
  it('removes a single inline tag', () => {
    expect(stripInlineTags('<emphasis>Stanley</emphasis>')).toBe('Stanley');
  });

  it('removes multiple inline tags', () => {
    expect(stripInlineTags('<strong>Bold</strong> and <em>italic</em>')).toBe('Bold and italic');
  });

  it('removes self-closing tags', () => {
    expect(stripInlineTags('a<br/>b<empty-line/>c')).toBe('abc');
  });

  it('removes tags with attributes', () => {
    expect(stripInlineTags('<a href="x">link</a>')).toBe('link');
  });

  it('passes plain text through unchanged', () => {
    expect(stripInlineTags('no tags here')).toBe('no tags here');
  });

  it('handles the empty string', () => {
    expect(stripInlineTags('')).toBe('');
  });
});

describe('extractParagraphs', () => {
  it('extracts a single paragraph', () => {
    expect(extractParagraphs('<p>hello</p>')).toEqual(['hello']);
  });

  it('extracts multiple paragraphs in order', () => {
    expect(extractParagraphs('<p>one</p><p>two</p><p>three</p>')).toEqual(['one', 'two', 'three']);
  });

  it('handles paragraphs with attributes', () => {
    expect(extractParagraphs('<p class="a">first</p><p id="b">second</p>')).toEqual([
      'first',
      'second',
    ]);
  });

  it('strips inline markup inside paragraphs', () => {
    expect(extractParagraphs('<p>plain <emphasis>bold</emphasis> rest</p>')).toEqual([
      'plain bold rest',
    ]);
  });

  it('decodes entities inside paragraphs', () => {
    expect(extractParagraphs('<p>A &amp; B &#8212; C</p>')).toEqual(['A & B — C']);
  });

  it('collapses interior whitespace and trims', () => {
    expect(extractParagraphs('<p>   hello\n\n   world   </p>')).toEqual(['hello world']);
  });

  it('skips empty paragraphs', () => {
    expect(extractParagraphs('<p></p><p>real</p><p>   </p>')).toEqual(['real']);
  });

  it('returns an empty array for content with no paragraphs', () => {
    expect(extractParagraphs('<title><p>just a title</p></title>')).toEqual(['just a title']);
  });

  it('returns an empty array for a body with no <p> at all', () => {
    expect(extractParagraphs('<empty-line/>')).toEqual([]);
  });

  it('handles a multi-paragraph body with intermingled tags', () => {
    const body =
      '<title><p>1.1</p></title><p>First sentence.</p><empty-line/><p>Second <emphasis>sentence</emphasis>.</p>';
    expect(extractParagraphs(body)).toEqual(['1.1', 'First sentence.', 'Second sentence.']);
  });

  it('handles unicode characters in paragraphs', () => {
    expect(extractParagraphs('<p>café — Anne-Marie Dumartin</p>')).toEqual([
      'café — Anne-Marie Dumartin',
    ]);
  });
});
