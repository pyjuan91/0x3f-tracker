<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="">

# 0x3f LeetCode Tracker

**0x3f's curated LeetCode lists as a map you can finish.**

12 topics, 2,700+ problems, and your own `leetcode.com` progress, all on your machine.

[![Release](https://img.shields.io/github/v/release/pyjuan91/0x3f-tracker)](https://github.com/pyjuan91/0x3f-tracker/releases/latest)
[![License: MIT](https://img.shields.io/github/license/pyjuan91/0x3f-tracker)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/dark_home.png">
  <img src="screenshots/light_home.png" width="820" alt="Map of the 12 topics, each with a progress ring and solved count, above an overall progress bar">
</picture>

</div>

## Features

- **See where you stand.** Every topic is a world on the map, with its own solved count.
- **Know what's next.** Each world is a path of levels, and *Continue here* marks your spot. Click a problem to open it in your browser.
- **Sync your real progress.** Sign in to LeetCode inside the app. It syncs on launch and whenever you ask.
- **Make it yours.** Hide Premium problems, or switch between light and dark.
- **Read it in English.** Translated topics and sections, with LeetCode's own English titles.

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/dark_map.png">
  <img src="screenshots/light_map.png" width="820" alt="Sliding Window topic: a path of levels on the left, the selected level's problems on the right">
</picture>

</div>

## Install

You need macOS 13 or later and [Homebrew](https://brew.sh/).

```bash
brew install --cask pyjuan91/tap/0x3f-tracker
```

**First launch:** macOS blocks the app because it is not signed with an Apple Developer ID or notarized, so Apple has not checked it. Only allow it if you trust this repository; GitHub Actions builds each release from the tagged source. To allow it, open the app once, then click **Open Anyway** in **System Settings > Privacy & Security**.

<details>
<summary>Allow it from the terminal, update or uninstall</summary>

**Allow from the terminal**

```bash
xattr -dr com.apple.quarantine "/Applications/0x3f LeetCode Tracker.app"
```

**Update.** You may need to allow the app again, and macOS may ask again for permission to use its keychain item.

```bash
brew upgrade --cask pyjuan91/tap/0x3f-tracker
```

**Uninstall.** Sign out in the app first, which removes your saved session from the keychain.

```bash
brew uninstall --zap --cask pyjuan91/tap/0x3f-tracker
```

</details>

## Privacy

There is no backend and no telemetry. Your LeetCode session stays in the macOS keychain, or in a private file (`0600`) if the keychain is unavailable, and is only ever sent to `leetcode.com`.

## Development

Built with [Tauri v2](https://v2.tauri.app/), Rust and React. You need [Rust](https://www.rust-lang.org/tools/install) 1.77+, [Node.js](https://nodejs.org/) 20+ and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform.

```bash
npm install
npm run tauri dev
```

<details>
<summary>Tests and dataset</summary>

| Task | Command |
|------|---------|
| Frontend tests | `npm test` |
| Rust tests | `cargo test --manifest-path src-tauri/Cargo.toml` |
| Dataset pipeline tests | `npm run dataset:test` |
| Release script tests | `npm run release:test` |
| Refresh the bundled dataset | `npm run dataset:build` |

</details>

<details>
<summary>Releasing</summary>

1. Set the new version in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`. Merge to `main`, then push a tag such as `v0.1.0`.
2. GitHub Actions builds a draft release. Download its `.dmg`, open the app, and check that sign-in survives a restart.
3. Publish the release.
4. Run `scripts/update-tap.sh 0.1.0` to point the Homebrew tap at it.
5. Install it through Homebrew as a user would.

To rehearse the build without making a release, run the **Release** workflow by hand from the Actions tab.

</details>

## Credits

Problem lists by 0x3f, via [lc-rating](https://github.com/huxulm/lc-rating). Inspired by [AtCoder Problems](https://kenkoooo.com/atcoder/). Not affiliated with LeetCode.

[MIT](LICENSE) licensed.
