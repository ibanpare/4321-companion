import { describe, expect, it } from 'vitest';
import {
  SCHEMA_VERSION,
  chapterIdPattern,
  chapterSchema,
  fergusonChapter,
  originChapter,
} from '../../src/schemas/chapter';

const validOrigin = {
  chapter_type: 'origin',
  chapter: '1.0',
  part: 1,
  summary: 'origin prose',
};

const validFerguson = {
  chapter_type: 'ferguson',
  chapter: '1.1',
  part: 1,
  summary: 'ferguson 1 prose',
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
  key_events: ['Stanley opens 3 Brothers Home World on Springfield Avenue.'],
};

describe('chapterIdPattern', () => {
  it('accepts every v1 chapter id (1.0 plus 1.1–7.4)', () => {
    expect('1.0').toMatch(chapterIdPattern);
    for (let p = 1; p <= 7; p++) {
      for (let c = 1; c <= 4; c++) {
        expect(`${p}.${c}`).toMatch(chapterIdPattern);
      }
    }
  });

  it('rejects out-of-range parts', () => {
    expect('0.1').not.toMatch(chapterIdPattern);
    expect('8.1').not.toMatch(chapterIdPattern);
  });

  it('rejects out-of-range chapter sub-ids', () => {
    expect('1.5').not.toMatch(chapterIdPattern);
    expect('2.9').not.toMatch(chapterIdPattern);
  });

  it('rejects malformed strings', () => {
    expect('1').not.toMatch(chapterIdPattern);
    expect('1.').not.toMatch(chapterIdPattern);
    expect('1.1.1').not.toMatch(chapterIdPattern);
    expect('').not.toMatch(chapterIdPattern);
    expect('a.b').not.toMatch(chapterIdPattern);
  });
});

describe('originChapter', () => {
  it('parses a valid origin chapter', () => {
    expect(originChapter.safeParse(validOrigin).success).toBe(true);
  });

  it('rejects an origin chapter with the wrong discriminator', () => {
    const bad = { ...validOrigin, chapter_type: 'ferguson' };
    expect(originChapter.safeParse(bad).success).toBe(false);
  });

  it('rejects an origin chapter missing the summary', () => {
    const { summary, ...rest } = validOrigin;
    expect(originChapter.safeParse(rest).success).toBe(false);
  });

  it('rejects an empty summary', () => {
    expect(originChapter.safeParse({ ...validOrigin, summary: '' }).success).toBe(false);
  });
});

describe('fergusonChapter', () => {
  it('parses a valid ferguson chapter', () => {
    expect(fergusonChapter.safeParse(validFerguson).success).toBe(true);
  });

  it('accepts a null ferguson id (e.g. F2 chapters after death)', () => {
    expect(fergusonChapter.safeParse({ ...validFerguson, ferguson: null }).success).toBe(true);
  });

  it('rejects a ferguson id outside 1–4', () => {
    expect(fergusonChapter.safeParse({ ...validFerguson, ferguson: 5 }).success).toBe(false);
    expect(fergusonChapter.safeParse({ ...validFerguson, ferguson: 0 }).success).toBe(false);
  });

  it('rejects an unknown status enum value', () => {
    const bad = { ...validFerguson, status: 'undead' };
    expect(fergusonChapter.safeParse(bad).success).toBe(false);
  });

  it('accepts each valid status value', () => {
    for (const status of ['alive', 'deceased', 'absent']) {
      expect(fergusonChapter.safeParse({ ...validFerguson, status }).success).toBe(true);
    }
  });

  it('accepts null age, year, location, partner', () => {
    const allNull = {
      ...validFerguson,
      age: null,
      year: null,
      location: null,
      partner: null,
    };
    expect(fergusonChapter.safeParse(allNull).success).toBe(true);
  });

  it('rejects family with a sibling missing a name', () => {
    const bad = {
      ...validFerguson,
      family: {
        ...validFerguson.family,
        siblings_and_cousins: [{ name: '', relation: 'first cousin', status: 'alive' }],
      },
    };
    expect(fergusonChapter.safeParse(bad).success).toBe(false);
  });

  it('accepts a sibling with a null status', () => {
    const ok = {
      ...validFerguson,
      family: {
        ...validFerguson.family,
        siblings_and_cousins: [{ name: 'Francie', relation: 'cousin', status: null }],
      },
    };
    expect(fergusonChapter.safeParse(ok).success).toBe(true);
  });

  it('rejects a sibling with an unknown status enum value', () => {
    const bad = {
      ...validFerguson,
      family: {
        ...validFerguson.family,
        siblings_and_cousins: [{ name: 'Francie', relation: 'cousin', status: 'undead' }],
      },
    };
    expect(fergusonChapter.safeParse(bad).success).toBe(false);
  });

  it('accepts an empty key_events array', () => {
    expect(fergusonChapter.safeParse({ ...validFerguson, key_events: [] }).success).toBe(true);
  });
});

describe('chapterSchema (discriminated union)', () => {
  it('routes chapter_type=origin through originChapter', () => {
    const parsed = chapterSchema.safeParse(validOrigin);
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.chapter_type === 'origin') {
      expect(parsed.data.summary).toBe(validOrigin.summary);
    }
  });

  it('routes chapter_type=ferguson through fergusonChapter', () => {
    const parsed = chapterSchema.safeParse(validFerguson);
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.chapter_type === 'ferguson') {
      expect(parsed.data.ferguson).toBe(1);
    }
  });

  it('rejects an unknown chapter_type', () => {
    const bad = { ...validOrigin, chapter_type: 'epilogue' };
    expect(chapterSchema.safeParse(bad).success).toBe(false);
  });

  it('strips ferguson-shaped extras when chapter_type=origin (schema is permissive on unknown keys)', () => {
    const mixed = { ...validFerguson, chapter_type: 'origin' };
    const parsed = chapterSchema.safeParse(mixed);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      // Parsed origin should not carry Ferguson-only fields.
      expect(parsed.data).not.toHaveProperty('ferguson');
      expect(parsed.data).not.toHaveProperty('status');
      expect(parsed.data).not.toHaveProperty('family');
      expect(parsed.data).not.toHaveProperty('key_events');
    }
  });

  it('rejects an out-of-range part value', () => {
    expect(chapterSchema.safeParse({ ...validOrigin, part: 8 }).success).toBe(false);
    expect(chapterSchema.safeParse({ ...validOrigin, part: 0 }).success).toBe(false);
  });

  it('rejects a malformed chapter id', () => {
    expect(chapterSchema.safeParse({ ...validOrigin, chapter: '1.5' }).success).toBe(false);
  });
});

describe('SCHEMA_VERSION', () => {
  it('has a stable version string used for cache invalidation', () => {
    expect(SCHEMA_VERSION).toBe('chapter-schema/1');
  });
});
