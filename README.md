# 0x3f LeetCode Tracker

A lightweight, cross-platform desktop app (built with **Tauri v2**, **Rust**, and **React**) inspired by [AtCoder Problems](https://kenkoooo.com/atcoder/) to track your progress through **0x3f's curated LeetCode problem sets** on `leetcode.com`.

## Features

- **Native LeetCode Login**: Opens an embedded `leetcode.com` login window and captures `HttpOnly` session cookies locally on your machine — no remote server, no manual DevTools copy-paste required (with an optional *Advanced* manual cookie import fallback).
- **Full Progress Sync**: Syncs your complete `AC` / `Attempted` / `Unsolved` status from `leetcode.com` automatically on launch and on demand, with local caching and a built-in WebView fallback for Cloudflare challenges.
- **Roadmap View**: Browse all 12 core 0x3f algorithm topics as worlds on a map, each with a level path and deduplicated `AC / Total` counts.
- **AtCoder Problems-Style Tracking**: Accepted problems highlight green with a checkmark; click any problem to open it directly in your default browser.
- **Hide Premium Toggle**: Exclude LeetCode Premium problems from both the list and `AC / Total` progress denominators.
- **Light and Dark Themes**: Follows your system by default; switch any time from the top bar.
- **100% English**: Curated English topic/section headings and official `leetcode.com` English problem titles (CN-only problems filtered out).

## Install (macOS)

Requires macOS 13 or later, on Apple Silicon or Intel, and [Homebrew](https://brew.sh/).

```bash
brew install --cask pyjuan91/tap/0x3f-tracker
```

This app is not signed with an Apple Developer ID or notarized, so Apple has not checked it. Only allow it if you trust this repository. Each release is built from the tagged source by GitHub Actions.

macOS blocks the app until you allow it. Either run:

```bash
xattr -dr com.apple.quarantine "/Applications/0x3f LeetCode Tracker.app"
```

or open the app once, then go to **System Settings > Privacy & Security** and click **Open Anyway**.

**Update:** run `brew upgrade --cask pyjuan91/tap/0x3f-tracker`. You may need to allow the app again, and macOS may ask again for permission to use its keychain item.

**Uninstall:** sign out in the app first, which removes your saved session from the keychain. Then run `brew uninstall --zap --cask pyjuan91/tap/0x3f-tracker`.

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

# Release script tests
npm run release:test

# Rust backend tests
cargo test --manifest-path src-tauri/Cargo.toml

# Refresh bundled 0x3f dataset from upstream
npm run dataset:build
```

## Releasing

1. Set the new version in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`. Merge to `main`, then push a tag such as `v0.1.0`.
2. GitHub Actions builds a draft release. Download its `.dmg`, open the app, and check that sign-in survives a restart.
3. Publish the release.
4. Run `scripts/update-tap.sh 0.1.0` to point the Homebrew tap at it.
5. Install it through Homebrew as a user would.

To rehearse the build without making a release, run the **Release** workflow by hand from the Actions tab.

## Privacy

All session cookies (`LEETCODE_SESSION`, `csrftoken`, `cf_clearance`) and progress caches stay strictly on your local machine (the keychain on macOS, with a private `0600` file as fallback there and on other platforms). This app has no backend server and collects no telemetry.

## License

[MIT](LICENSE)
