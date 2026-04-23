#!/usr/bin/env bun
// Splits the source .fb2 into per-chapter raw text files under
// content/raw-chapters/. Expected output: 29 files (1-0.txt + 1-1..7-4).
// Appendix sections are filtered by the title regex ^\d+\.\d+$.
// One-time script. Idempotent.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `
split-fb2 — split the source .fb2 into per-chapter raw text

Usage:
  bun run scripts/split-fb2.ts [options]

Options:
  --input <path>       Path to .fb2. Default: single *.fb2 at repo root.
  --output-dir <path>  Output directory. Default: content/raw-chapters/.
  --dry-run            Report what would be written; do not write files.
  --help               Show this message and exit.

Expected output: 29 files (1-0.txt, 1-1.txt ... 7-4.txt).
Exits non-zero if the count or IDs don't match.
`.trim();

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function stripInlineTags(s: string): string {
  return s.replace(/<[^>]+>/g, "");
}

function extractParagraphs(body: string): string[] {
  const out: string[] = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const text = decodeEntities(stripInlineTags(m[1])).replace(/\s+/g, " ").trim();
    if (text) out.push(text);
  }
  return out;
}

function resolveInputPath(optInput: string | undefined): string | null {
  if (optInput) return resolve(optInput);
  const matches = readdirSync(REPO_ROOT).filter((f) =>
    f.toLowerCase().endsWith(".fb2"),
  );
  if (matches.length === 0) {
    console.error(`ERROR: no .fb2 file found at ${REPO_ROOT}.`);
    console.error("Place your source .fb2 at the repo root, or pass --input <path>.");
    return null;
  }
  if (matches.length > 1) {
    console.error(`ERROR: multiple .fb2 files at repo root: ${matches.join(", ")}`);
    console.error("Pass --input <path> to disambiguate.");
    return null;
  }
  return join(REPO_ROOT, matches[0]);
}

function main(): number {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string" },
      "output-dir": { type: "string" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    strict: true,
  });

  if (values.help) {
    console.log(HELP);
    return 0;
  }

  const inputPath = resolveInputPath(values.input);
  if (!inputPath) return 2;
  if (!existsSync(inputPath)) {
    console.error(`ERROR: input file not found: ${inputPath}`);
    return 2;
  }

  const outDir = resolve(values["output-dir"] ?? join(REPO_ROOT, "content/raw-chapters"));

  console.error(`  input:  ${inputPath}`);
  console.error(`  output: ${outDir}${values["dry-run"] ? "  (dry-run)" : ""}`);

  const xml = readFileSync(inputPath, "utf8");

  // FB2 sections in this file are flat (nesting depth 1); regex is safe here.
  const sectionRe = /<section[^>]*>([\s\S]*?)<\/section>/g;
  const idRe = /^\s*(\d+)\.(\d+)\s*$/;

  type Chapter = { id: string; filename: string; text: string; words: number };
  const chapters: Chapter[] = [];
  let sectionsSeen = 0;

  for (const m of xml.matchAll(sectionRe)) {
    sectionsSeen++;
    const body = m[1];
    const titleMatch = body.match(/<title[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>[\s\S]*?<\/title>/);
    if (!titleMatch) continue;

    const titleText = decodeEntities(stripInlineTags(titleMatch[1])).trim();
    const idMatch = titleText.match(idRe);
    if (!idMatch) continue;

    const id = `${idMatch[1]}.${idMatch[2]}`;
    const filename = `${idMatch[1]}-${idMatch[2]}.txt`;
    const afterTitle = body.replace(/<title[^>]*>[\s\S]*?<\/title>/, "");
    const paras = extractParagraphs(afterTitle);
    // Blank chapters in the novel (F2 after Part 2, F3 in 7.3) have only
    // <empty-line/> in the source. Emit a zero-byte file so downstream can
    // detect intent via stat().size == 0.
    const text = paras.length ? paras.join("\n\n") + "\n" : "";
    const words = paras.length ? text.split(/\s+/).filter(Boolean).length : 0;
    chapters.push({ id, filename, text, words });
  }

  console.error(`  sections seen: ${sectionsSeen}`);
  console.error(`  sections matched (${idRe.source}): ${chapters.length}`);

  if (chapters.length !== 29) {
    console.error(`ERROR: expected 29 matching sections, got ${chapters.length}.`);
    if (chapters.length) console.error(`  got IDs: ${chapters.map((c) => c.id).join(", ")}`);
    return 3;
  }

  const expected = ["1.0"];
  for (let p = 1; p <= 7; p++) for (let c = 1; c <= 4; c++) expected.push(`${p}.${c}`);
  const got = new Set(chapters.map((c) => c.id));
  const missing = expected.filter((id) => !got.has(id));
  if (missing.length) {
    console.error(`ERROR: missing expected IDs: ${missing.join(", ")}`);
    return 3;
  }

  const blanks = chapters.filter((c) => c.words === 0);
  if (values["dry-run"]) {
    console.error("");
    console.error("Dry-run — would write:");
    for (const c of chapters) {
      const note = c.words === 0 ? "  (0 words — blank in source)" : `  (${c.words.toLocaleString()} words)`;
      console.error(`  ${outDir}/${c.filename}${note}`);
    }
    if (blanks.length) {
      console.error("");
      console.error(`  ${blanks.length} blank chapters: ${blanks.map((c) => c.id).join(", ")}`);
    }
    return 0;
  }

  mkdirSync(outDir, { recursive: true });
  for (const c of chapters) {
    writeFileSync(join(outDir, c.filename), c.text, "utf8");
  }
  const totalWords = chapters.reduce((s, c) => s + c.words, 0);
  console.error("");
  console.error(`Wrote ${chapters.length} files. ${totalWords.toLocaleString()} words total.`);
  if (blanks.length) {
    console.error(`  ${blanks.length} blank chapters (empty in source): ${blanks.map((c) => c.id).join(", ")}`);
  }
  return 0;
}

process.exit(main());
