import { describe, expect, it } from 'vitest';
import {
  buildIndex,
  entitiesFromChapter,
  extractEntities,
  SPOILER_INDEX_SCHEMA_VERSION,
  type ChapterEntities,
} from '../../src/lib/spoiler-index';
import type { ChapterData, FergusonChapter, OriginChapter } from '../../src/schemas/chapter';

describe('extractEntities — multi-word runs', () => {
  it('captures two-word capitalized runs', () => {
    expect(extractEntities('She walked to Camp Paradise.')).toContain('Camp Paradise');
  });

  it('captures longer multi-word runs', () => {
    const out = extractEntities('crashed his white Cadillac on the Garden State Parkway');
    expect(out).toContain('Garden State Parkway');
  });

  it('captures runs starting with a digit', () => {
    const out = extractEntities('built up 3 Brothers Home World on Springfield Avenue');
    expect(out).toContain('3 Brothers Home World');
    expect(out).toContain('Springfield Avenue');
  });

  it('captures hyphenated names as one token', () => {
    const out = extractEntities('met Anne-Marie Dumartin in Paris');
    expect(out).toContain('Anne-Marie Dumartin');
    expect(out).toContain('Paris');
  });

  it('captures runs joined by lowercase connectors', () => {
    const out = extractEntities('the Loeb Classical Library carries it');
    expect(out).toContain('Loeb Classical Library');
  });

  it('drops a leading sentence-starter from a multi-word run and lets the solo pass catch the real entity', () => {
    const out = extractEntities('After Nixon resigned, things changed.');
    expect(out).not.toContain('After Nixon');
    expect(out).toContain('Nixon');
  });

  it('drops a sentence-fragment run with a leading preposition but keeps a date run that follows', () => {
    const out = extractEntities('Between January 1958 and March 1959 the family moved.');
    expect(out).not.toContain('Between January 1958');
    // "March 1959" survives — months are valid leading tokens for date runs.
    expect(out).toContain('March 1959');
    // Solo months remain blacklisted.
    expect(out).not.toContain('January');
    expect(out).not.toContain('March');
  });

  it('recovers a trailing date entity when the leading token is a sentence head', () => {
    // "In November 1961" was the canonical 4321 false-negative: the run got
    // dropped wholesale and the date was only registered later in 2.4
    // where it appeared in a cleaner context. The recovery branch trims
    // "In" and keeps "November 1961" as the multi-word entity.
    const out = extractEntities('In November 1961, at fourteen, Ferguson broke his arm.');
    expect(out).toContain('November 1961');
    expect(out).not.toContain('In November 1961');
    // Solo "November" is still blacklisted (it's inside the recovered span).
    expect(out).not.toContain('November');
  });

  it('recovers a trailing multi-word name when the leading token is a sentence head', () => {
    // "After Richard Nixon" — drop "After", keep "Richard Nixon" as a
    // unit (more precise than two solo names).
    const out = extractEntities('After Richard Nixon resigned, the country exhaled.');
    expect(out).toContain('Richard Nixon');
    expect(out).not.toContain('After Richard Nixon');
    // Solo names are inside the recovered span, so not separately captured.
    expect(out).not.toContain('Richard');
  });

  it('does not recover when the trimmed remainder is a single token', () => {
    // "After Nixon" — trim "After" leaves "Nixon" alone, which isn't a
    // multi-word. The recovery is skipped; the solo pass picks "Nixon" up.
    const out = extractEntities('After Nixon resigned, things changed.');
    expect(out).toContain('Nixon');
    expect(out).not.toContain('After Nixon');
  });

  it('does not strip a meaningful prefix that is not blacklisted', () => {
    const out = extractEntities('the Belgian Anne-Marie Dumartin arrived');
    expect(out).toContain('Belgian Anne-Marie Dumartin');
  });
});

describe('extractEntities — solo capitalized words', () => {
  it('captures real names mid-sentence', () => {
    expect(extractEntities('with the housekeeper Cassie')).toContain('Cassie');
  });

  it('captures real names at sentence start', () => {
    expect(extractEntities('Stanley walked into the warehouse.')).toContain('Stanley');
  });

  it('skips articles and pronouns', () => {
    const out = extractEntities('The boy and his cousin walked. They argued.');
    expect(out).not.toContain('The');
    expect(out).not.toContain('They');
  });

  it('skips common subordinating conjunctions and prepositions at sentence start', () => {
    const out = extractEntities('By the close of the chapter, things changed. After that, more.');
    expect(out).not.toContain('By');
    expect(out).not.toContain('After');
  });

  it('skips months as solo tokens', () => {
    const out = extractEntities('She arrived in March. It was warm.');
    expect(out).not.toContain('March');
  });

  it('captures months as part of date runs', () => {
    const out = extractEntities('on March 7, 1923 he died');
    expect(out).toContain('March 7');
  });

  it('does not double-capture solo words already inside a multi-word run', () => {
    const out = extractEntities('met Anne-Marie Dumartin in Paris');
    expect(out).toContain('Anne-Marie Dumartin');
    expect(out).not.toContain('Anne');
    expect(out).not.toContain('Marie');
    expect(out).not.toContain('Dumartin');
  });

  it('returns an alphabetically sorted unique list', () => {
    const out = extractEntities('Newark and Newark and Montclair');
    expect(out).toEqual(['Montclair', 'Newark']);
  });

  it('returns an empty list for prose with no entities', () => {
    expect(extractEntities('the boy walked home alone in the rain')).toEqual([]);
  });
});

describe('entitiesFromChapter', () => {
  const origin: OriginChapter = {
    chapter_type: 'origin',
    chapter: '1.0',
    part: 1,
    summary: 'Isaac Reznikoff arrived at Ellis Island and became Ichabod Ferguson.',
  };

  const ferguson: FergusonChapter = {
    chapter_type: 'ferguson',
    chapter: '1.1',
    part: 1,
    summary: 'Ferguson 1 grew up in Montclair.',
    ferguson: 1,
    status: 'alive',
    age: 9,
    year: 1956,
    location: 'Montclair, New Jersey',
    family: {
      father: 'alive',
      mother: 'alive',
      siblings_and_cousins: [
        { name: 'Francie', relation: 'first cousin', status: 'alive' },
        { name: 'Anne-Marie', relation: 'first cousin', status: 'alive' },
      ],
    },
    partner: null,
    key_events: ['Stanley opens 3 Brothers Home World on Springfield Avenue.'],
  };

  it('extracts only summary entities for origin chapters', () => {
    const out = entitiesFromChapter(origin);
    expect(out).toContain('Isaac Reznikoff');
    expect(out).toContain('Ellis Island');
    expect(out).toContain('Ichabod Ferguson');
  });

  it('combines structured fields, summary, and key_events for ferguson chapters', () => {
    const out = entitiesFromChapter(ferguson);
    // Structured: location parts, sibling names
    expect(out).toContain('Montclair');
    expect(out).toContain('New Jersey');
    expect(out).toContain('Francie');
    expect(out).toContain('Anne-Marie');
    // From key_events
    expect(out).toContain('Stanley');
    expect(out).toContain('3 Brothers Home World');
    expect(out).toContain('Springfield Avenue');
  });

  it('splits comma-separated locations into parts', () => {
    const out = entitiesFromChapter(ferguson);
    expect(out).toContain('Montclair');
    expect(out).toContain('New Jersey');
    expect(out).not.toContain('Montclair, New Jersey');
  });

  it('captures partner when present', () => {
    const withPartner: FergusonChapter = { ...ferguson, partner: 'Amy Schneiderman' };
    expect(entitiesFromChapter(withPartner)).toContain('Amy Schneiderman');
  });

  it('returns sorted unique entities', () => {
    const out = entitiesFromChapter(ferguson);
    const sorted = [...out].sort();
    expect(out).toEqual(sorted);
    expect(new Set(out).size).toBe(out.length);
  });
});

describe('buildIndex', () => {
  const chapters: ChapterEntities[] = [
    { chapter: '1.0', ordinal: 0, entities: ['Ferguson', 'Newark', 'Stanley'] },
    { chapter: '1.1', ordinal: 1, entities: ['Cassie', 'Newark', 'Stanley'] },
    { chapter: '1.2', ordinal: 2, entities: ['Anne-Marie', 'Cassie'] },
  ];

  it('records the first chapter that introduces each entity', () => {
    const idx = buildIndex(chapters).index;
    expect(idx.Ferguson).toBe('1.0');
    expect(idx.Newark).toBe('1.0');
    expect(idx.Stanley).toBe('1.0');
    expect(idx.Cassie).toBe('1.1');
    expect(idx['Anne-Marie']).toBe('1.2');
  });

  it('orders by ordinal, not input order', () => {
    const shuffled: ChapterEntities[] = [chapters[2], chapters[0], chapters[1]];
    expect(buildIndex(shuffled).index).toEqual(buildIndex(chapters).index);
  });

  it('emits keys in alphabetical order for stable diffs', () => {
    const idx = buildIndex(chapters).index;
    expect(Object.keys(idx)).toEqual([...Object.keys(idx)].sort());
  });

  it('stamps the schema version', () => {
    expect(buildIndex(chapters).schema_version).toBe(SPOILER_INDEX_SCHEMA_VERSION);
  });

  it('returns an empty index for no chapters', () => {
    expect(buildIndex([]).index).toEqual({});
  });
});

describe('end-to-end determinism', () => {
  it('produces the same index for the same input', () => {
    const sample: ChapterData = {
      chapter_type: 'ferguson',
      chapter: '1.1',
      part: 1,
      summary: 'Ferguson 1 grew up in Montclair.',
      ferguson: 1,
      status: 'alive',
      age: 9,
      year: 1956,
      location: 'Montclair, New Jersey',
      family: {
        father: 'alive',
        mother: 'alive',
        siblings_and_cousins: [{ name: 'Francie', relation: 'first cousin', status: 'alive' }],
      },
      partner: null,
      key_events: ['Stanley opened the store.'],
    };
    const a = entitiesFromChapter(sample);
    const b = entitiesFromChapter(sample);
    expect(a).toEqual(b);
  });
});
