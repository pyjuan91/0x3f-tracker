// Fails when a release tag and the versions in the app's manifests disagree.
// Usage: node scripts/check-version.mjs v0.1.0
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function findMismatches(tag, versions) {
  return Object.keys(versions).filter((file) => tag !== `v${versions[file]}`);
}

function readVersions() {
  const read = (path) =>
    readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const cargoPackage = read("src-tauri/Cargo.toml")
    .split(/^\[/m)
    .find((section) => section.startsWith("package]"));
  return {
    "package.json": JSON.parse(read("package.json")).version,
    "Cargo.toml": cargoPackage?.match(/^version\s*=\s*"([^"]+)"/m)?.[1],
    "tauri.conf.json": JSON.parse(read("src-tauri/tauri.conf.json")).version,
  };
}

function main() {
  const tag = process.argv[2];
  if (!tag) {
    console.error("usage: node scripts/check-version.mjs <tag>");
    return 1;
  }
  const versions = readVersions();
  const mismatches = findMismatches(tag, versions);
  for (const file of mismatches) {
    console.error(`${file} has version ${versions[file]}, but the tag is ${tag}`);
  }
  return mismatches.length > 0 ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
