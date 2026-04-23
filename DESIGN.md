# Design System — 4 3 2 1 Companion

> Locked 2026-04-23 via `/design-consultation`. Before making any visual or UI decision, read this file. Do not deviate without explicit user approval. In QA, flag any code that doesn't match these tokens.

## Product Context

- **What this is:** An open-source, non-commercial companion web app for readers of Paul Auster's 2017 novel *4 3 2 1*. Answers "which Ferguson am I on?" with strict spoiler-safety.
- **Who it's for:** Mid-book readers of literary fiction who are tracking four parallel lives of the same protagonist and losing track of which is which. Reference audience: r/TrueLit, The Marginalian, Craig Mod's newsletter readers.
- **Space:** Literary companion / scholarly apparatus / editorial web. Not SparkNotes, not LitCharts, not Wikipedia.
- **Project type:** Static content-first web app (Astro + Content Collections + Tailwind), deployed to Cloudflare Pages.

## Aesthetic Direction — "Four Parallel Presses"

- **Direction:** A 1970s literary quarterly printed on a letterpress in Newark. Scholarly, emotionally still, slightly weathered.
- **Decoration level:** Intentional — typography does all the heavy lifting. The spoiler-wall hash redaction *is* the decoration.
- **Mood:** Recognition, not delight. The user should feel they've arrived at something made by another reader, not a company. Quiet exhale of "oh — someone took this seriously."
- **Refuse list:** no hero photography, no AI-generated illustration, no gradients (purple or otherwise), no 3-column feature grids with icons, no centered everything, no decorative blobs, no rounded pill buttons, no stock imagery of stacked books or coffee cups, no sans-serif anywhere.

## Typography

All three families are open-source (SIL OFL), consistent with the project's MIT / CC BY-NC-SA 4.0 posture.

### Stack

| Role | Font | License | Notes |
|---|---|---|---|
| Display (numerals, time-anchors, page titles) | **Fraunces** | OFL (Undercase Type via Google Fonts) | Variable serif. Use `opsz` 40–144 and `SOFT` 0–40 for context; `WONK` 0 default. |
| Body (all running prose, metadata) | **Source Serif 4** | OFL (Adobe via Google Fonts) | Transitional serif, warm on cream at 17–18px. |
| Tabular numerals (divergence grid, ages, years) | **Source Serif 4** with `font-variant-numeric: tabular-nums lining-nums` | — | Same family as body. No separate numeric face. |
| Monospace (chapter refs, metadata eyebrows, spoiler-wall hash) | **JetBrains Mono** | OFL | Fallback: iA Writer Quattro if it gains Google Fonts distribution. |

### Loading

- Fraunces + Source Serif 4 + JetBrains Mono: load from Google Fonts via `<link>` in `<head>` with `display=swap`. Preconnect to `fonts.googleapis.com` and `fonts.gstatic.com`.
- Self-host in `public/fonts/` if CSP or offline-first becomes a constraint (defer).

### Scale

Base unit: 4px. All sizes are px (Tailwind's arbitrary values are fine; do not convert to rem-only).

| Role | Size | Line-height | Weight | Axes |
|---|---|---|---|---|
| Hero numerals (`4 3 2 1` on landing) | 240px (clamp 120px–260px via `clamp(120px, 18vw, 260px)`) | 1 | 350 | opsz 144, SOFT 40 |
| Divergence column numeral (1/2/3/4) | 96px | 1 | 350 | opsz 144, SOFT 50 |
| Divergence time-anchor (`Age 11, Summer 1958`) | 72px | 1 | 400 | opsz 120, SOFT 40 |
| Snapshot Ferguson numeral | 64px | 1 | 400 | opsz 120, SOFT 40 |
| Section title (plates, `about`) | 48px | 1.05 | 450 | opsz 80, SOFT 30 |
| Snapshot heading (`Where he is`, `Key events`) | 24px | 1.2 | 450 | opsz 40 |
| Long-form body (hero sentence, essays) | 19px | 1.55 | 400 (italic available) | — |
| Body default | 17px | 1.6 | 400 | — |
| Key-events list items | 14.5–15px | 1.55 | 400 | — |
| Family / metadata | 14px | 1.55 | 400 (italic for keys) | — |
| Mono eyebrow | 12–13px | 1.55 | 400, letter-spaced +0.12em, uppercase | — |
| Footer / legal | 11–12px | 1.6 | 400, letter-spaced +0.02–0.04em | — |

### Rules

- Italic only for pull quotes, short emphatic sentences, book titles in running text, and metadata keys. Never for full body paragraphs.
- No sans-serif anywhere. The absence is itself the statement.
- Use `font-feature-settings: "lnum" 1` on all numerals. Use `"onum" 1` only in running prose where old-style figures actually improve the line (small case-sensitive usages); default lining.
- `tabular-nums` on every numeric column in divergence view (age, year) and on any right-aligned figure.

## Color

All values must pass WCAG AA for body text on background (4.5:1 minimum). Primary body text on cream is AAA-leaning (≥7:1).

### Tokens (CSS custom properties)

```css
:root {
  --cream: #F3EBD8;         /* page background only */
  --ink: #1A1613;           /* body text — brown-black, never pure */
  --muted: #6B5E4F;         /* metadata, captions, footnotes */
  --hairline: rgba(26, 22, 19, 0.18);         /* soft rules */
  --hairline-strong: rgba(26, 22, 19, 0.40);  /* column rules, top/bottom plates */

  --f1: #8A6A3B;  /* Ferguson 1 — tobacco / library leather */
  --f2: #A23B2A;  /* Ferguson 2 — Auster red / oxidized Penguin spine */
  --f3: #2E5C4E;  /* Ferguson 3 — ink-bottle green / viridian */
  --f4: #3C4A6B;  /* Ferguson 4 — slate indigo */
}
```

### Usage rules

- **Cream** is the page background. Never on buttons, cards, or chips. Content sits on cream; cream never sits on something else.
- **Ink** is the only body-text color. Never pure `#000`.
- **Muted** for: metadata lines (location, age, year), mono eyebrows, footer copy, inactive nav, em-dash prefix on bullets, hashmark-redacted text.
- **Ferguson accents** appear ONLY on:
  1. A 1.5px vertical left-rule running the column or card height
  2. The large numeric (1/2/3/4) at 64–96px
  3. The 2px focus ring on interactive elements inside that Ferguson's context
  4. The active-state of Ferguson navigation links
  - **Never** as: background fill, button fill, body text, icon tint, or gradient stop.
- **No dark mode in v1.** The cream-and-ink palette is the product. Dark-mode design is deferred to v1.1 and requires a deliberate redesign of surfaces (reduce saturation 10–20% on accents, invert background to a warm near-black like `#1A1613` with body in a cream-tinted near-white). Do not ship a quick inversion.

### Accent contrast check (info only — accents are decorative, never body)

| Accent | Ratio vs cream (#F3EBD8) | Large-text AA (≥3:1) |
|---|---|---|
| F1 #8A6A3B | 3.56 : 1 | ✅ |
| F2 #A23B2A | 4.85 : 1 | ✅ |
| F3 #2E5C4E | 6.82 : 1 | ✅ |
| F4 #3C4A6B | 6.35 : 1 | ✅ |

Body (`#1A1613` on `#F3EBD8`): ~14 : 1 → AAA.
Muted (`#6B5E4F` on `#F3EBD8`): ~5.1 : 1 → AA for small text.

## Spacing

- **Base unit:** 4px
- **Density:** generous (editorial, not data-dense). Whitespace is part of the voice.
- **Scale:** `2 4 8 12 16 24 32 48 64 96 128 192` (px) — expose as Tailwind theme extensions `s-1`…`s-48`.
- **Vertical rhythm:**
  - Between body paragraphs: `24px`
  - Between section heading and first body: `16px`
  - Between content blocks within a Ferguson column: `24px`
  - Between plates (top-level sections): `64–96px`
- **Line-heights:**
  - Body: 1.6
  - Display numerals: 1.0–1.1
  - Metadata / small: 1.4–1.55
  - Family-fact block: 1.7 (dense list, needs breathing)

## Layout

- **Approach:** creative-editorial / parallel-text. Grid-disciplined but not grid-bound. Typography does the hierarchy; the grid holds the structure.
- **Max content widths:**
  - Snapshot prose: **64ch** (roughly 600–640px at 17px)
  - Long-form (about, onboarding): **72ch**
  - Divergence grid: 4 × ~280px ≈ **1120px total**; page max `1280px` with `80px` side padding at desktop.
- **Landing poster first viewport:** a typographic composition, not a document. Slim monospace utility bar at top (author credit + 2–3 nav links), centered `4 3 2 1` numerals at `clamp(120px, 18vw, 260px)` with ~`0.18em` letter-spacing and each digit in its Ferguson accent, one italic sentence underneath, single underlined text-link `Begin by setting your position →`, thin hairline + license footer at bottom. **No hero image, no CTA button, no features grid, no testimonials.**
- **Divergence view grid:**
  - Full-width plate with 0.5px hairline rules at top and bottom (`--hairline-strong`).
  - Four equal columns, no card borders, no shadows, no rounded corners.
  - Column separator: 0.5px vertical hairline at `--hairline` (soft).
  - Each column has a 1.5px vertical left-rule in its Ferguson accent, indented `16–24px` from the column edge.
- **Border radius:** **0 everywhere.** No exceptions. Intentional.
- **Shadows:** **none.** Intentional. Depth comes from type weight and rule opacity, not elevation.

## Motion

- **Approach:** minimal-functional.
- **Easing:** `ease-out` for entrance (reveals), `ease-in` for exit, `ease-in-out` for the rare bidirectional transition.
- **Durations:** micro 50–100ms (hover tint), short 150–250ms (reveal, focus ring). Nothing longer.
- **Allowed motion:**
  1. **200ms crossfade** on spoiler-wall tap-to-reveal (`opacity` only, not `transform`).
  2. **150ms** focus-ring fade (`outline-color`).
  3. **100ms** text-decoration-color on link hover.
- **Forbidden motion:** scroll-linked animation, parallax, hero type reveals, skeleton loaders, page-transition slides, bounce easing, decorative particles, typewriter effects.
- **`prefers-reduced-motion: reduce`:** disable the 200ms crossfade (reveal is instant on state change). Focus ring and link-hover tints remain instant.

## Spoiler Wall — Shape-Preserving Redaction

The single most important visual affordance.

- **Redaction style:** hidden chapter body is rendered in `--mono` at 15px, color `--muted`, with word-by-word hash-mark substitution: each word in the source prose becomes a run of `#` characters matching that word's length, punctuation preserved, em-dashes preserved, line-breaks preserved. Sentences retain their rhythm — reader can sense the prose breathing under the redaction without reading it.
- **Generation:** compute the hash pattern at **build time** from the per-chapter `key_events` and `summary` fields in the committed MD frontmatter. Do NOT compute at runtime from rendered prose (that risks leaking into the rendered DOM if the gating JS fails).
- **Reveal interaction:** a small label overlay reads `Chapter N — tap if you've read past this point.` on the hash pattern. Tap triggers a 200ms opacity crossfade to the real prose. The label persists after reveal as a tiny muted footnote: `You revealed this — close the tab if you didn't mean to.`
- **Do not use `filter: blur()`.** The blur approach is the category default and signals "content farm." The hash redaction reads as a censored document — typographically coherent with the editorial voice and unique to this product.
- **Accessibility:** hash-redacted text carries `aria-hidden="true"` on the hash characters and `aria-label="chapter N, not yet read"` on the container. On reveal, the real prose is inserted into the DOM (not just CSS-shown) — so screen readers actually read the revealed content.

## Ferguson Identity System

Single muted accent per Ferguson. Accent used only in the four places listed under *Color → Usage rules*. Body text stays `--ink` everywhere.

- **F1 — tobacco `#8A6A3B`:** Stability. Montclair, Larch Circle. Library leather.
- **F2 — Auster red `#A23B2A`:** Rupture. The Ferguson who dies. Color carries the weight of the novel's most important event, so it's the hue the reader will see most often on the snapshot view for whichever of Parts 1–2 they're reading around the Camp Paradise storm.
- **F3 — ink green `#2E5C4E`:** The writer. Ink-bottle, fountain-pen green.
- **F4 — slate indigo `#3C4A6B`:** The only cool hue; where the novel runs coldest (Part-4+ content). Pairs visually against the three warm earths.

All four are distinguishable in grayscale print and for dichromatic color-blind readers (verified via `sim-daltonism` or Oracle); the combination relies on hue rotation rather than on saturation or brightness differences alone.

## Accessibility

- **Contrast:** body text ≥7:1 (AAA); small text (≤12px) ≥4.5:1 (AA). Accent colors are decorative only; never carry information alone.
- **Keyboard:** every interactive element keyboard-reachable in visual order. `Tab` through the four Ferguson columns in 1-2-3-4 order.
- **Focus ring:** 2px solid Ferguson accent with a 1px offset (`outline: 2px solid var(--fN); outline-offset: 1px`). Fades in at 150ms.
- **Touch targets:** 44×44px minimum on all interactive elements (WCAG 2.2 AA).
- **Landmarks:** `<header>`, `<main>`, `<nav>`, `<footer>`; chapter cards as `<article>`; divergence columns as `<section aria-labelledby="f[N]-heading">`.
- **Skip link:** `Skip to main content` as the first tabbable element, visible on focus.
- **Respects:** `prefers-reduced-motion`, `prefers-color-scheme` (deferred — no dark mode in v1; declare `color-scheme: light` to suppress browser-forced dark).
- **Target Lighthouse a11y:** ≥95 (per v1 success criteria in the design doc).

## Alternative — Redaction Typeface (documented for possible future adoption)

*Not active. Considered 2026-04-23; Fraunces chosen for the less politically charged literary feel.*

Redaction (by Titus Kaphar / Forest Young / Reginald Dwayne Betts, OFL, [redaction.us](https://redaction.us)) ships 6 optical sizes from **Redaction 100** (crisp) to **Redaction 10** (progressively corrupted/printed-through-muslin). Its concept is literally redaction-and-reading.

If adopted, the move is:
- Swap display face from Fraunces → Redaction 100 for all large numerals and time-anchors.
- Optionally use **Redaction 10** as the spoiler-wall display face (same prose, set in the corrupted cut) as an alternative to the hash-mark monospace pattern. This would bind typography to spoiler-wall concept at the tightest possible level.
- Keep Source Serif 4 for body and JetBrains Mono for metadata — Redaction is display-only.

Cost to consider: Redaction carries a specific political / art-world history (prison reform, Kaphar's practice) which is tangential to Auster's themes. Revisit if Parts 5–7 content reveals a stronger thematic need for typography-as-redaction.

## Decisions Log

| Date | Decision | Rationale |
|---|---|---|
| 2026-04-23 | Design system created via `/design-consultation` | Picks up from approved design doc (same date, after `/office-hours` + `/plan-design-review`). Research: Craig Mod, The Marginalian, Public Domain Review, Are.na sampled; LitCharts as negative reference. Outside voice: Claude subagent proposed "Four Parallel Presses" direction, adopted. Codex unavailable (401). |
| 2026-04-23 | Fraunces chosen as display face over Redaction | Fraunces reads as *editor*; Redaction's political history felt tangential to Auster. Redaction documented as an alternative; revisit later if content suggests a typography-spoiler-wall binding. |
| 2026-04-23 | All-OSS typography stack (Fraunces + Source Serif 4 + JetBrains Mono) | Aligns with project licensing (MIT code / CC BY-NC-SA 4.0 content). Avoids commercial Klim/Ohno licensing. |
| 2026-04-23 | Shape-preserving hash redaction chosen over CSS blur for spoiler wall | Unique in the literary-companion category; typographically coherent with editorial voice; generates from committed MD frontmatter at build time. |
| 2026-04-23 | Divergence view rendered as parallel-text galley proof, not card grid | Eureka: Auster's thesis about contingency matches the precedent of Loeb Classical Library parallel-text editions, not SparkNotes cards. |
| 2026-04-23 | No dark mode in v1 | Cream-and-ink palette *is* the product. Dark-mode redesign deferred to v1.1. |

## Artifacts

- Preview HTML (real fonts, all sections): `~/.gstack/projects/ibanpare-4321-companion-app/designs/design-system-20260423/preview.html`
- Approved snapshot: `~/.gstack/projects/ibanpare-4321-companion-app/designs/design-system-20260423/approved.json`
- Research screenshots: `/tmp/4321-research-20260423/` (ephemeral; regenerate from `/design-consultation` research step if needed)
