---
name: 0x3f LeetCode Tracker
description: A calm, scannable desktop tracker that presents 12 algorithm topics as a game-like journey.
colors:
  paper: "#f6f4ef"
  paper-panel: "#ffffff"
  paper-line: "#e2ddd2"
  paper-track: "#e8e3d8"
  ink: "#1d1b17"
  ink-mute: "#625c51"
  navy: "#101828"
  navy-panel: "#16223a"
  navy-line: "#26344f"
  navy-track: "#223150"
  navy-ink: "#f1f4f9"
  navy-mute: "#a9b8cc"
  ok: "#15803d"
  ok-dark: "#4ade80"
  warn: "#b45309"
  warn-dark: "#fbbf24"
  hard: "#c0262d"
  hard-dark: "#f87171"
typography:
  title:
    fontFamily: "-apple-system, SF Pro Text, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
  heading:
    fontFamily: "-apple-system, SF Pro Text, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    letterSpacing: "-0.025em"
  body:
    fontFamily: "-apple-system, SF Pro Text, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    fontFeature: "tnum"
  label:
    fontFamily: "-apple-system, SF Pro Text, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    fontFeature: "tnum"
  badge-code:
    fontFamily: "-apple-system, SF Pro Text, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 900
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  badge-outer: "18px"
  badge-inner: "14px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-secondary:
    backgroundColor: "{colors.paper-panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
    typography: "{typography.label}"
  button-primary:
    backgroundColor: "{colors.ok}"
    textColor: "{colors.paper-panel}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  world-badge:
    backgroundColor: "{colors.paper-panel}"
    rounded: "{rounded.badge-outer}"
    size: "60px"
    padding: "4px"
  level-node:
    backgroundColor: "{colors.paper-track}"
    textColor: "{colors.ink-mute}"
    rounded: "{rounded.full}"
    size: "58px"
  level-node-continue:
    size: "70px"
  level-node-side:
    size: "44px"
  problem-card:
    backgroundColor: "{colors.paper-panel}"
    rounded: "{rounded.lg}"
  progress-bar:
    backgroundColor: "{colors.paper-track}"
    rounded: "{rounded.full}"
    height: "8px"
---

# Design System: 0x3f LeetCode Tracker

## Overview

**Creative North Star: "The Trail Map on the Desk"**

Progress through twelve algorithm topics reads as a journey, yet the surface stays a quiet tool. In light, a warm paper ground (#f6f4ef) with white panels and sand hairlines; in dark, deep navy (#101828) with slightly lifted navy panels. The system follows `prefers-color-scheme`; a top-bar button can override it with light or dark. Color is rationed: neutrals carry structure, and saturated color appears only where it carries state (progress rings, completed nodes, path progress, bars, focus).

The game feel comes from structure, not decoration. Home is a world map: twelve rounded-square badges on a two-row dotted route, with an overall progress footer. Opening a world shows a winding level path of circular nodes with chapter banners, beside the selected level's problem list. After a manual sync, newly completed nodes pop once.

The system rejects confetti, mascots, gradients as ornament, and any chrome that is not state. The UI is the system font with tabular numerals throughout.

**Key Characteristics:**
- Warm paper in light, deep navy in dark; one set of semantic variables swaps under `prefers-color-scheme`.
- Twelve per-topic hues, each used only as that world's state color (`--wc`); the neutral `--ok` green carries state where no world is active.
- Flat: depth comes from hairline borders and tonal panels; the only shadows are selection and pulse rings.
- Progress as shape: conic rings, filled bars, dashed path overlay.
- Motion marks state changes and respects `prefers-reduced-motion`.

## Colors

Neutrals do the structural work; hue appears only as progress state.

### Primary
- **Progress Green** (#15803d light, #4ade80 dark): `--ok`. Solved checks, the sign-in button, the "World complete" chip, checkbox accent, and the fallback state color when no world is active. Text on it uses `--on-ok` (#ffffff light, #052e16 dark).

### Secondary
- **World Hues** (per topic, light/dark pairs in `src/lib/theme.ts`): twelve identities, for example Sliding Window orange (#b84a0a / #fb923c), Binary Search blue (#1d5fd1 / #6ea8fe), Dynamic Programming red (#c0262d / #f87171). Exposed as `--wc` via the `dark` variant in `src/index.css`. Unknown topics fall back to slate (#5b6472 / #a9b8cc).

### Tertiary
- **Attempt Amber** (#b45309 / #fbbf24): `--warn`, attempted status and session-expired notice, also `--medium`.
- **Alarm Red** (#c0262d / #f87171): `--hard`, Hard difficulty and sync errors.

### Neutral
- **Paper** (#f6f4ef) and **Deep Navy** (#101828): `--bg` ground.
- **Panel** (#ffffff / #16223a): header, cards, badge faces.
- **Line** (#e2ddd2 / #26344f): hairlines and dividers.
- **Track** (#e8e3d8 / #223150): empty bars, rings, locked nodes, path rail.
- **Ink** (#1d1b17 / #f1f4f9) and **Mute** (#625c51 / #a9b8cc): text.

### Named Rules
**The State-Only Color Rule.** Saturated color appears only when it states progress (ring, node, bar, path, check) or focus. Never use a world hue or `--ok` for decoration or layout.

**The Paired Variable Rule.** Components read `var(--bg|panel|line|track|ink|mute|ok|warn|hard|wc)`; hex lives only in `src/index.css` and `src/lib/theme.ts`, kept in sync.

## Typography

**Font:** system stack (-apple-system, SF Pro Text, system-ui, sans-serif). One family, tabular numerals on the whole body (`font-variant-numeric: tabular-nums`) so counts do not jitter.

### Hierarchy
- **Title** (600, 18px): level name in the panel header.
- **Heading** (600, 16px, tracking -0.025em): screen title in the top bar.
- **Body** (400-500, 14px): problem rows, empty states.
- **Label** (500-700, 12px): counts, buttons, difficulty, node captions, chapter banners.
- **Badge code** (900, 15px): two-to-three letter world code inside map badges, in the world hue.
- Problem ids and scores use the monospace utility at 12px.

## Layout

Full-window flex column (`h-screen`, minimum window 900x600). Home: a top bar, a map region that fills the remaining height, and an overall-progress footer. World badges are absolutely placed by percent on a two-row route (row 1 left to right at roughly y 18-28%, row 2 right to left at y 62-74%).

World screen: a fixed 400px level-path column (scrolls vertically, `border-r`) beside a flexible level panel. Level nodes sit on a winding path (x fractions 0.30-0.66 of the column), 104px between node rows and 56px for chapter banners; optional side levels branch to 16% or 84%. Spacing rhythm is the Tailwind 4px scale: 8/12/16/24 for gaps and panel padding (header px-6 py-4, list p-4, groups spaced 24px). Top bar hides secondary text below 1140px.

## Elevation & Depth

Flat and tonal. Panels are separated from the ground by a 1px line and the panel tone, not shadow.

**Shadow Vocabulary**
- Selected level: `0 0 0 3px var(--bg), 0 0 0 6px var(--ink)` (gap ring plus ink ring).
- Current world badge: `0 0 0 3px var(--bg), 0 0 0 5px var(--wc)`.
- Continue pulse: expanding `box-shadow` of `--wc` at 45% to transparent, 10px spread, 1.6s.

### Named Rules
**The No-Drop-Shadow Rule.** Shadows exist only as concentric selection and pulse rings. Hover lifts a node 3px by transform, never by shadow.

## Shapes

Three families: badges are rounded squares (18px outer, 14px inner face), level nodes are circles, and controls and cards use small radii (6px buttons, 8px cards, 4px chips). Bars and pills are fully rounded (8px tall bars). The map route is a dotted line (stroke 5, dash 1 9, round caps); the level path is a 14px track-colored rail with a dashed world-hue overlay (stroke 5, dash 2 10) up to the continue node.

## Components

### Buttons
Quiet by default. Secondary: panel fill, 1px line border, 6px radius, 12px/500 label, `hover` fills with track. Primary (sign in): `--ok` fill, `--on-ok` text, hover opacity 90%. Disabled drops to 50% opacity. Focus: 2px outline offset 2px in `--wc` or ink.

### World Badge (signature)
60px rounded square, ring made by a conic-gradient of `--wc` to `--p` percent over track, with a panel face carrying the world code. Complete worlds get a 20px world-hue check disc at the top-right. Name and count sit below on bg-colored chips. Current world adds the gap-and-hue ring. Hover lifts 3px. Skeleton: track-colored placeholders in the same slots.

### Level Node (signature)
Circle, 58px (70px continue, 44px optional side). States: done is a solid `--wc` disc with a mark; in progress is a conic ring around a panel center showing the solved count; not started is a track disc with a dot; empty (filter removed everything) is a dashed mute outline with a dash. Continue node carries a pulse ring and a bobbing ink "Continue here" tag. Newly completed nodes pop (scale 1.18, 400ms). Selected adds the ink gap ring.

### Progress Bar
8px track pill with a fill that animates width over 400ms (`cubic-bezier(0.2, 0.8, 0.2, 1)`). World bars use `--wc`; the overall footer bar uses ink.

### Problem List
Grouped cards (panel, line border, 8px radius, rows divided by hairlines). Row grid: status mark, mono id, title button (whole row clickable, external-link icon on hover), difficulty colored text, mono score. Status: solved is a green check disc, attempted an amber dotted circle, unsolved an outlined circle. Row hover tints 10% of `--wc`.

### Navigation / Top Bar
Panel header with a bottom hairline: back button, screen title, thin world progress, counts, Hide Premium toggle, sync and account controls. Warning and error notices are 1px bordered strips tinted 14% of `--warn` or `--hard`.

## Do's and Don'ts

### Do:
- **Do** use `--wc` only for the active world's state and focus, and `--ok` as the neutral state fallback.
- **Do** draw progress as ring, bar, or path fill with the 400ms ease `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- **Do** keep text on `--ink` or `--mute`; keep numerals tabular.
- **Do** disable all animation under `prefers-reduced-motion`.
- **Do** give every state-bearing shape a text or aria equivalent (labels carry solved counts and "current", "optional").

### Don't:
- **Don't** add ornament color, gradients, or illustration; the only gradients are conic progress and a 12% world-hue wash behind the level path.
- **Don't** use drop shadows beyond the three ring shadows listed.
- **Don't** introduce a second font family or proportional digits in counts.
- **Don't** hide the plain problem list behind more than one click.
