import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chapterOrdinal } from '../../src/lib/redact';
import {
  MAX_POSITION,
  STORAGE_KEY,
  advancePosition,
  readPosition,
  writePosition,
  type StorageLike,
} from '../../src/lib/reader-position';

class FakeStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

class ThrowingStorage implements StorageLike {
  getItem(): string {
    throw new Error('storage disabled (private mode simulation)');
  }
  setItem(): void {
    throw new Error('storage disabled');
  }
}

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
});

describe('MAX_POSITION tracks shipped content', () => {
  // Regression guard: content shipped through Part 6 in May 2026 while
  // MAX_POSITION stayed at 8 (end of Part 2), so the picker capped readers
  // three parts below the chapters they could see and everything from 3.1
  // on stayed permanently redacted. Fail loudly the next time a part lands
  // without a matching bump.
  it('equals the ordinal of the last authored Ferguson chapter', () => {
    const chapters = readdirSync(join(process.cwd(), 'content/chapters'))
      .filter((f) => /^\d+-\d+\.md$/.test(f))
      .map((f) => f.replace(/\.md$/, '').replace('-', '.'))
      .filter((c) => c !== '1.0');

    const highest = Math.max(...chapters.map(chapterOrdinal));
    expect(MAX_POSITION).toBe(highest);
  });
});

describe('readPosition', () => {
  it('returns 0 when no value is stored', () => {
    expect(readPosition(storage)).toBe(0);
  });

  it('returns the stored ordinal when present and valid', () => {
    storage.setItem(STORAGE_KEY, '5');
    expect(readPosition(storage)).toBe(5);
  });

  it('returns 0 for non-numeric stored values', () => {
    storage.setItem(STORAGE_KEY, 'banana');
    expect(readPosition(storage)).toBe(0);
  });

  it('returns 0 for negative stored values', () => {
    storage.setItem(STORAGE_KEY, '-3');
    expect(readPosition(storage)).toBe(0);
  });

  it('clamps stored values above the maximum', () => {
    storage.setItem(STORAGE_KEY, '999');
    expect(readPosition(storage)).toBe(MAX_POSITION);
  });

  it('returns 0 when storage throws (private-mode simulation)', () => {
    expect(readPosition(new ThrowingStorage())).toBe(0);
  });

  it('parses string-with-trailing-cruft as a base-10 integer', () => {
    storage.setItem(STORAGE_KEY, '4abc');
    expect(readPosition(storage)).toBe(4);
  });
});

describe('writePosition', () => {
  it('writes a valid ordinal and returns true', () => {
    expect(writePosition(storage, 3)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBe('3');
  });

  it('writes 0 (origin only) successfully', () => {
    expect(writePosition(storage, 0)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBe('0');
  });

  it('writes the maximum successfully', () => {
    expect(writePosition(storage, MAX_POSITION)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBe(String(MAX_POSITION));
  });

  it('rejects negative ordinals without writing', () => {
    expect(writePosition(storage, -1)).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('rejects ordinals above MAX_POSITION without writing', () => {
    expect(writePosition(storage, MAX_POSITION + 1)).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('rejects NaN without writing', () => {
    expect(writePosition(storage, Number.NaN)).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('returns false when storage throws (quota / private mode)', () => {
    expect(writePosition(new ThrowingStorage(), 4)).toBe(false);
  });
});

describe('round-trip', () => {
  it('every ordinal in [0, MAX_POSITION] writes and reads back unchanged', () => {
    for (let i = 0; i <= MAX_POSITION; i++) {
      const fresh = new FakeStorage();
      writePosition(fresh, i);
      expect(readPosition(fresh)).toBe(i);
    }
  });
});

describe('advancePosition (monotonic)', () => {
  it('advances when target is greater than current', () => {
    writePosition(storage, 2);
    expect(advancePosition(storage, 5)).toBe(5);
    expect(readPosition(storage)).toBe(5);
  });

  it('does not regress when target is less than current', () => {
    writePosition(storage, 5);
    expect(advancePosition(storage, 2)).toBe(5);
    expect(readPosition(storage)).toBe(5);
  });

  it('does not write when target equals current', () => {
    writePosition(storage, 5);
    const setSpy = vi.spyOn(storage, 'setItem');
    expect(advancePosition(storage, 5)).toBe(5);
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('clamps target to MAX_POSITION', () => {
    expect(advancePosition(storage, 999)).toBe(MAX_POSITION);
    expect(readPosition(storage)).toBe(MAX_POSITION);
  });

  it('starts from 0 when nothing is stored and advances normally', () => {
    expect(advancePosition(storage, 3)).toBe(3);
    expect(readPosition(storage)).toBe(3);
  });

  it('refuses NaN target and leaves position unchanged', () => {
    writePosition(storage, 4);
    expect(advancePosition(storage, Number.NaN)).toBe(4);
    expect(readPosition(storage)).toBe(4);
  });
});
