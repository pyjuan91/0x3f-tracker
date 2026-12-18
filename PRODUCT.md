# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(A Tauri v2 desktop app whose UI is a web view. Releases are macOS only.)

## Users

The owner, a LeetCode practitioner working through 0x3f's curated topic lists
on leetcode.com; later, other people following the same lists who install the
app through the Homebrew tap. (Secondary audience is our reading, not
confirmed in detail.) They open it to see where they stand and to pick the
next problem.

## Product Purpose

Track `leetcode.com` progress (solved, attempted, to do) across 0x3f's 12
English-curated algorithm topics, so the person always knows how far along
each topic is and where to continue. Success: one glance shows overall and
per-topic progress, and the next problem is one or two clicks away.

## Positioning

Built around 0x3f's own topic → chapter → section structure, with progress
pulled from the person's own leetcode.com account. Strictly local: no backend,
no telemetry.

## Operating Context

Used next to leetcode.com in a browser: the person picks a problem here, the
app opens it on leetcode.com, they solve it there, then sync. Sign-in happens
in an embedded LeetCode login window; a manual session-cookie import exists as
an advanced fallback.

## Capabilities and Constraints

- Statuses: `ac` (solved), `notac` (attempted), `todo`.
- Hide Premium removes premium problems from every count and list.
- Counts deduplicate problems that appear in several sections.
- Dataset is bundled at build time; progress is cached locally.
- Window minimum 900×600.
- Credentials never leave the machine except to leetcode.com.

## Brand Commitments

Name "0x3f LeetCode Tracker" (short: 0x3f Tracker). No logo beyond a "0x3f"
text mark.

## Evidence on Hand

Real dataset in `src-tauri/resources/problemset.json` (12 topics, 3,635
problem entries). No testimonials, screenshots or usage data; do not invent
any.

## Product Principles

- The plain problem list is never more than one click away.
- Show progress honestly: counts come only from real sync data.
- Calm by default; motion and color mark state, not decoration.
- Local-only and private.
