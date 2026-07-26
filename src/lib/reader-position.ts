/**
 * Reader-position storage helpers.
 *
 * The reader's position is a single integer ordinal in [0, MAX_POSITION]:
 * 0 = origin only, 1 = chapter 1.1, …, 24 = chapter 6.4.
 * Persisted client-side under `4321:rp`. No backend, no accounts.
 *
 * Functions take a `Storage`-shaped argument so they're testable with a
 * Map-backed fake. `localStorage` is the production caller.
 *
 * NOTE: the synchronous pre-paint script in `src/layouts/Base.astro` reads
 * `4321:rp` directly (it can't import — `is:inline` bypasses Astro's
 * bundler). Keep the storage key in sync if it ever changes. The chip
 * hydrator in the same file receives `MAX_POSITION` through `define:vars`
 * rather than hardcoding it, because a stale copy there silently downgrades
 * every reader past the old ceiling to "Set position →".
 */

export const STORAGE_KEY = '4321:rp';

export const MIN_POSITION = 0;

/**
 * Highest reachable ordinal — the last Ferguson chapter with authored content
 * (6.4 = (6-1)*4 + 4). Must be bumped in lockstep with every new part that
 * lands in `content/chapters/`, or the picker silently caps readers below the
 * content they can actually see. `reader-position.test.ts` asserts this
 * against the shipped chapter files so the two can't drift again.
 */
export const MAX_POSITION = 24;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function readPosition(storage: StorageLike): number {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return 0;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < MIN_POSITION) return 0;
    if (n > MAX_POSITION) return MAX_POSITION;
    return n;
  } catch {
    return 0;
  }
}

export function writePosition(storage: StorageLike, n: number): boolean {
  if (!Number.isFinite(n) || n < MIN_POSITION || n > MAX_POSITION) return false;
  try {
    storage.setItem(STORAGE_KEY, String(n));
    return true;
  } catch {
    return false;
  }
}

/**
 * Monotonic advance: only writes if `target` is strictly greater than the
 * current stored position. Used by tap-to-reveal so a reader can't be
 * accidentally rolled backwards by tapping an earlier chapter. The picker
 * on /origin uses `writePosition` directly because manual selection is
 * allowed to lower the position.
 *
 * Returns the position after the call (either advanced or unchanged).
 */
export function advancePosition(storage: StorageLike, target: number): number {
  const current = readPosition(storage);
  if (!Number.isFinite(target) || target <= current) return current;
  const clamped = Math.min(target, MAX_POSITION);
  writePosition(storage, clamped);
  return clamped;
}
