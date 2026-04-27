import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const CACHE_PATH = '.cache/pipeline.json';

export const PROMPT_VERSION = 'author-reviewers/3';
export const MODEL_VERSION = 'opus-4-7+sonnet-4-6/1';

type CacheEntry = {
  chapter_id: string;
  written_at: string;
  output_path: string;
};

type CacheFile = Record<string, CacheEntry>;

export function contentHash(parts: {
  rawChapter: string;
  priorFacts: string;
  promptVersion: string;
  schemaVersion: string;
  modelVersion: string;
}): string {
  const h = createHash('sha256');
  h.update(parts.rawChapter);
  h.update('\0');
  h.update(parts.priorFacts);
  h.update('\0');
  h.update(parts.promptVersion);
  h.update('\0');
  h.update(parts.schemaVersion);
  h.update('\0');
  h.update(parts.modelVersion);
  return h.digest('hex');
}

function loadCache(cachePath: string = CACHE_PATH): CacheFile {
  if (!existsSync(cachePath)) return {};
  try {
    return JSON.parse(readFileSync(cachePath, 'utf8')) as CacheFile;
  } catch {
    return {};
  }
}

function saveCache(data: CacheFile, cachePath: string = CACHE_PATH): void {
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(cachePath, JSON.stringify(data, null, 2));
}

export function cacheLookup(hash: string, cachePath: string = CACHE_PATH): CacheEntry | null {
  return loadCache(cachePath)[hash] ?? null;
}

export function cacheWrite(
  hash: string,
  entry: CacheEntry,
  cachePath: string = CACHE_PATH,
): void {
  const data = loadCache(cachePath);
  data[hash] = entry;
  saveCache(data, cachePath);
}
