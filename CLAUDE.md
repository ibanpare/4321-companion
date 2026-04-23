# CLAUDE.md — 4 3 2 1 Companion

Instructions for Claude Code when working in this repo.

## Project

Open-source companion web app for readers of Paul Auster's 2017 novel *4 3 2 1*. Answers "which Ferguson am I on?" with a strict spoiler wall, plus a divergence view showing all four parallel lives at the same chapter index.

- **Stack:** Astro + Content Collections + Zod + Tailwind. Static site. Deployed to Cloudflare Pages.
- **Licenses:** MIT (code), CC BY-NC-SA 4.0 (content).
- **v1 scope:** Parts 1–2 (8 chapters) — see the approved design doc at `~/.gstack/projects/ibanpare-4321-companion-app/ivan.parenti-main-design-20260423-155146.md` for full context.

## Design System

Always read `DESIGN.md` before making any visual or UI decision. All font choices, colors, spacing, and aesthetic direction are defined there. Do not deviate without explicit user approval. In QA mode (`/qa`, `/design-review`), flag any code that doesn't match DESIGN.md tokens.

Quick reference:
- Aesthetic: "Four Parallel Presses" — 1970s literary quarterly, cream + ink + four muted Ferguson accents, all-serif, no decoration.
- Display font: **Fraunces** (OFL). Body: **Source Serif 4** (OFL). Mono: **JetBrains Mono** (OFL). Load from Google Fonts. No sans-serif anywhere.
- Background: `#F3EBD8` (cream). Body ink: `#1A1613`. Muted: `#6B5E4F`.
- Ferguson accents: F1 `#8A6A3B`, F2 `#A23B2A`, F3 `#2E5C4E`, F4 `#3C4A6B` — used only on left-rules, large numerals, focus rings. Never as backgrounds or on body text.
- Spacing: 4px base. Scale `2 4 8 12 16 24 32 48 64 96 128 192`.
- Border radius: 0 everywhere. Shadows: none. Motion: one 200ms crossfade on tap-to-reveal; nothing else.

## Content Pipeline

LLM author agent + LLM reviewer agents (spoiler-check, schema-compliance) in a PR-review-style loop. Max 3 iterations; failure writes to `content/chapters/_escalations/` and skips commit. Pipeline caching keyed on `hash(raw_chapter + prompt_version + schema_version + LLM_MODEL_ID)` — bumping the Claude model invalidates cache automatically. Details in the approved design doc.

## Key Constraints

- **Strict spoiler wall.** Honor-system UX — all rendered HTML ships to browser, JS+CSS gate by reader position. Hidden chapters render as monospace hash-mark redactions (shape-preserving), not CSS blur. See DESIGN.md → "Spoiler Wall".
- **No backend, no accounts.** Reader position lives in `localStorage` only.
- **Fair-use posture.** Summaries + structured facts + limited quotation only. Never full chapter text in the repo. `source.fb2` is gitignored; contributors obtain their own copy.
- **Unfurl hardening.** `/chapter/[id]` and `/divergence/[part-chapter]` emit `<meta name="robots" content="noindex, nofollow">`; OG tags are site-generic (never chapter-specific). `robots.txt` disallows `/chapter/` and `/divergence/`.

## Skill Routing

When the user's request matches an available skill, invoke it using the Skill tool as the FIRST action. Do not answer directly; do not use other tools first.

- Product ideas, "is this worth building", brainstorming → `/office-hours`
- Bugs, errors, "why is this broken" → `/investigate`
- Ship, deploy, push, create PR → `/ship`
- QA, test the site, find bugs → `/qa`
- Code review, check my diff → `/review`
- Visual audit, design polish on the live site → `/design-review`
- Plan architecture review → `/plan-eng-review`
- Save progress, resume session → `/checkpoint` (native `/rewind` + `/context-save`)
- Update design system → `/design-consultation`
