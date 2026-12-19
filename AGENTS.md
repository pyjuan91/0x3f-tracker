# AGENTS.md

## Project Overview

**0x3f LeetCode Tracker** (`0x3f-tracker` / Rust crate `ox3f-tracker`) is a cross-platform desktop app built with **Tauri v2**, **Rust (edition 2021)**, **React 19**, **TypeScript 5.8 (strict)**, **Tailwind CSS v4**, and **Vite 6**. It tracks `leetcode.com` progress (`ac` / `notac` / `todo`) across 0x3f's 12 English-curated algorithm topics. The app is strictly local-only with no backend server and no telemetry.

## Repository Layout

- `src/` — React + TypeScript frontend:
  - `src/App.tsx` — root state, Tauri event listeners, sync lifecycle, map/world navigation, `ox3f.hidePremium`, `ox3f.lastWorld` and `ox3f.theme` persistence
  - `src/components/{TopBar,WorldMap,LevelPath,LevelPanel}.tsx` — UI panes (world map home; level path + problem list per topic)
  - `src/lib/tauri.ts` — typed wrappers for Tauri IPC commands and events
  - `src/lib/tree.ts` — tree traversal, deduplicated stats, and premium filtering (`src/lib/tree.test.ts`)
  - `src/lib/themePref.ts` — theme choice (system / light / dark)
  - `src/types/tracker.ts` — TypeScript domain types mirroring Rust models
  - `src/test/setup.ts` — Vitest / Testing Library setup
- `src-tauri/` — Rust backend & Tauri v2 configuration:
  - `src-tauri/src/lib.rs` — app setup, `AppState` wiring, `include_str!` dataset embedding, IPC handler registration
  - `src-tauri/src/commands.rs` — Tauri command handlers & `build_problem_url`
  - `src-tauri/src/models.rs` — Rust domain models (`serde`)
  - `src-tauri/src/storage.rs` — atomic `cache.json` persistence & `KeyringCredentialStore` (macOS `KeychainBackend`) / `FileCredentialStore`
  - `src-tauri/src/leetcode.rs` — HTTP sync client (`fetch_progress_http`) & Cloudflare detection (`SyncError::CloudflareChallenge`)
  - `src-tauri/src/auth.rs` — embedded login WebView (`leetcode-login`), cookie extraction, OAuth popup filtering
  - `src-tauri/src/webview_sync.rs` — Cloudflare fallback sync WebView (`leetcode-sync`) using `document.title` chunked IPC
  - `src-tauri/resources/problemset.json` — bundled 0x3f English dataset
  - `src-tauri/capabilities/default.json` — Tauri v2 capability permissions (scoped to `main` window only)
  - `src-tauri/tauri.conf.json` — app config, `devUrl` (`http://localhost:1420`), bundle resources
- `scripts/` — Node.js 20+ ESM dataset pipeline:
  - `scripts/build-dataset.mjs` — fetches upstream 0x3f study plans + `leetcode.com/graphql`, outputs `src-tauri/resources/problemset.json`
  - `scripts/build-dataset.test.mjs` — Node built-in test suite for dataset transforms
  - `scripts/translations.json` — curated Chinese-to-English heading translations
- Release tooling (macOS only; steps in `README.md`):
  - `.github/workflows/release.yml` — builds a draft release from a `v*` tag; a manual run is a rehearsal
  - `scripts/check-version.mjs` — fails when the tag and the manifest versions disagree
  - `scripts/update-tap.sh` + `scripts/cask-template.rb` — point `pyjuan91/homebrew-tap` at a published release

## Commands

| Task | Command |
|------|---------|
| Run desktop app (dev) | `npm run tauri dev` |
| Typecheck & frontend build | `npm run build` |
| Frontend tests (Vitest) | `npm test` |
| Dataset pipeline tests (`node:test`) | `npm run dataset:test` |
| Release script tests (`node:test`) | `npm run release:test` |
| Rust backend tests | `cargo test --manifest-path src-tauri/Cargo.toml` |
| Rebuild bundled dataset (network) | `npm run dataset:build` |

## Architecture & IPC Contracts

- **Compile-time dataset embedding**: `src-tauri/src/lib.rs` embeds `src-tauri/resources/problemset.json` via `include_str!`. Running `npm run dataset:build` requires recompiling the Rust backend before the desktop app reflects updates.
- **Tauri IPC commands** (registered in `src-tauri/src/lib.rs`, implemented in `src-tauri/src/commands.rs`, wrapped in `src/lib/tauri.ts`):
  `get_problemset`, `get_cached_progress`, `get_auth_state`, `start_login`, `import_manual_session`, `sign_out`, `sync_progress`, `open_problem_url`.
- **Tauri IPC events** (emitted from Rust, subscribed via `onAuthChanged` / `onProgressUpdated` in `src/lib/tauri.ts`):
  - `auth-changed` -> `AuthState`
  - `progress-updated` -> `CachedProgress`
- **Rust / TypeScript model parity**: Keep `src-tauri/src/models.rs` and `src/types/tracker.ts` strictly aligned (`SolveStatus`, `Problem`, `CategoryNode`, `ProblemSet`, `CachedProgress`, `AuthState`) using `snake_case` JSON field names and lowercase `SolveStatus` (`"ac" | "notac" | "todo"`).
- **Progress sync flow**: `leetcode::fetch_progress_http` runs first; on `SyncError::CloudflareChallenge`, commands fall back to `webview_sync::fetch_progress_via_webview`, which streams JSON out of the `leetcode-sync` WebView via `document.title` chunks (`__OX3F_*__`).

## Conventions & Invariants

- **TypeScript strictness**: `tsconfig.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`, and `noFallthroughCasesInSwitch`. Always verify frontend changes with `npm run build` (`tsc && vite build`).
- **Testing split**:
  - Frontend tests live under `src/**/*.{test,spec}.{ts,tsx}` and run via `npm test` (Vitest + `jsdom` + Testing Library).
  - Dataset tests live in `scripts/build-dataset.test.mjs` and run via `npm run dataset:test` (`node --test`); Vitest intentionally excludes `scripts/`.
  - Rust unit tests run via `cargo test --manifest-path src-tauri/Cargo.toml` (using `tempfile` for filesystem tests).
- **Tree stats & premium filtering (`src/lib/tree.ts`)**: `computeNodeStats` deduplicates problems by `slug` across descendants and excludes `is_premium` problems from both `ac` and `total` when `hidePremium` is enabled.
- **100% English dataset (`scripts/build-dataset.mjs`)**: CN-only problems absent from the `leetcode.com` catalog are filtered out; any CJK heading missing from `scripts/translations.json` is flagged as untranslated.
- **Fixed Vite dev port**: `vite.config.ts` pins port `1420` with `strictPort: true` to match `devUrl` in `src-tauri/tauri.conf.json`.

## Security & Privacy Guardrails

- **Credential confidentiality**: Session cookies (`LEETCODE_SESSION`, `csrftoken`, `cf_clearance`) are persisted in the macOS keychain (`com.ox3f.tracker` / `leetcode-session`), with a `0600` file (`credentials.json`) as the fallback there and the only store on other platforms. Never log, print, commit, or send credentials to any host other than `leetcode.com`.
- **No silent quarantine removal**: releases are not notarized. The cask must leave the first-launch approval to the user.
- **Atomic cache writes**: `storage::save_cache` writes to a `.json.tmp` sibling and renames atomically; preserve this pattern for local state persistence.
- **WebView capability isolation**: `src-tauri/capabilities/default.json` grants Tauri permissions only to `"windows": ["main"]`. Never grant IPC capabilities to external WebView windows (`leetcode-login`, `leetcode-sync`).
- **Strict URL validation**: `commands::build_problem_url` allows only ASCII lowercase letters, digits, and `-` in problem slugs before opening via `tauri-plugin-opener`. Keep strict validation on any external URL construction.
