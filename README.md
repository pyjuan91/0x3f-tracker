# 0x3f LeetCode Tracker

A lightweight, cross-platform desktop app (built with **Tauri v2**, **Rust**, and **React**) inspired by [AtCoder Problems](https://kenkoooo.com/atcoder/) to track your progress through **0x3f's curated LeetCode problem sets** on `leetcode.com`.

## Features

- **Native LeetCode Login**: Opens an embedded `leetcode.com` login window and captures `HttpOnly` session cookies locally on your machine — no remote server, no manual DevTools copy-paste required (with an optional *Advanced* manual cookie import fallback).
- **Full Progress Sync**: Syncs your complete `AC` / `Attempted` / `Unsolved` status from `leetcode.com` automatically on launch and on demand, with local caching and a built-in WebView fallback for Cloudflare challenges.
- **File-System Topic Tree**: Browse all 12 core 0x3f algorithm topics in a collapsible hierarchical tree with deduplicated `AC / Total` counts at every level.
- **AtCoder Problems-Style Tracking**: Accepted problems highlight green with a checkmark; click any problem to open it directly in your default browser.
- **Hide Premium Toggle**: Exclude LeetCode Premium problems from both the list and `AC / Total` progress denominators.
- **100% English**: Curated English topic/section headings and official `leetcode.com` English problem titles (CN-only problems filtered out).

## Development

### Prerequisites

- [Rust](https://www.rust-lang.org/tools/install) (1.77+ / Cargo)
- [Node.js](https://nodejs.org/) (20+)
- Platform WebView dependencies for [Tauri v2](https://v2.tauri.app/start/prerequisites/)

### Run Locally

```bash
npm install
npm run tauri dev
```

### Tests & Dataset Rebuild

```bash
# Frontend unit & UI integration tests
npm test

# Dataset pipeline tests
npm run dataset:test

# Rust backend tests
cargo test --manifest-path src-tauri/Cargo.toml

# Refresh bundled 0x3f dataset from upstream
npm run dataset:build
```

## Privacy

All session cookies (`LEETCODE_SESSION`, `csrftoken`, `cf_clearance`) and progress caches stay strictly on your local machine (OS keychain with private `0600` file fallback). This app has no backend server and collects no telemetry.
