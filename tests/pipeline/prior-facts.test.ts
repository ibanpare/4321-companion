import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { priorFactsForChapter } from '../../scripts/pipeline/prior-facts';

const ORIGIN = 'Isaac Reznikoff arrives at Ellis Island in 1900. Archibald born 1947-03-03.';

const VALID_1_1_MD = `---
chapter_type: ferguson
chapter: "1.1"
part: 1
summary: "Ferguson 1 grows up in Montclair after a move from Newark."
ferguson: 1
status: alive
age: 9
year: 1956
location: Montclair, New Jersey
family:
  father: alive
  mother: alive
  siblings_and_cousins:
    - name: Francie
      relation: first cousin
      status: alive
partner: null
key_events:
  - Family relocates to Montclair.
  - Rose opens Roseland Photo.
---

`;

describe('priorFactsForChapter', () => {
  let dir: string;

  beforeEach(() => {
    dir = join(tmpdir(), `prior-facts-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    mkdirSync(dir, { recursive: true });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('chapter 1.3 → only origin (no part-0 chapter exists for any Ferguson)', () => {
    writeFileSync(join(dir, '1-1.md'), VALID_1_1_MD);
    const out = priorFactsForChapter('1.3', ORIGIN, { contentDir: dir });

    expect(out).toContain('ORIGIN');
    expect(out).toContain('Isaac Reznikoff');
    expect(out).not.toContain('CHAPTER 1.1');
    expect(out).not.toContain('Roseland');
  });

  it('chapter 2.1 → origin plus chapter 1.1 (same Ferguson, prior part)', () => {
    writeFileSync(join(dir, '1-1.md'), VALID_1_1_MD);
    const out = priorFactsForChapter('2.1', ORIGIN, { contentDir: dir });

    expect(out).toContain('ORIGIN');
    expect(out).toContain('Isaac Reznikoff');
    expect(out).toContain('CHAPTER 1.1 (Ferguson 1)');
    expect(out).toContain('Ferguson 1 grows up in Montclair');
    expect(out).toContain('Rose opens Roseland Photo');
    expect(out).toContain('Age 9, Year 1956');
  });

  it('chapter 2.2 → only origin when 1.2 is not yet authored', () => {
    writeFileSync(join(dir, '1-1.md'), VALID_1_1_MD);
    const out = priorFactsForChapter('2.2', ORIGIN, { contentDir: dir });

    expect(out).toContain('ORIGIN');
    expect(out).not.toContain('CHAPTER 1.1');
    expect(out).not.toContain('CHAPTER 1.2');
  });

  it('does not leak other Fergusons into prior facts', () => {
    writeFileSync(
      join(dir, '1-1.md'),
      VALID_1_1_MD.replace('Ferguson 1 grows up in Montclair', 'F1-marker'),
    );
    writeFileSync(
      join(dir, '1-2.md'),
      VALID_1_1_MD
        .replace('chapter: "1.1"', 'chapter: "1.2"')
        .replace('ferguson: 1', 'ferguson: 2')
        .replace('Ferguson 1 grows up in Montclair', 'F2-marker'),
    );
    const out = priorFactsForChapter('2.1', ORIGIN, { contentDir: dir });

    expect(out).toContain('F1-marker');
    expect(out).not.toContain('F2-marker');
  });

  it('throws on invalid chapter id', () => {
    expect(() => priorFactsForChapter('foo', ORIGIN, { contentDir: dir })).toThrow();
    expect(() => priorFactsForChapter('1.5', ORIGIN, { contentDir: dir })).toThrow();
  });
});
