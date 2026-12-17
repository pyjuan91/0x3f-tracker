import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findMismatches } from "./check-version.mjs";

const same = {
  "package.json": "0.1.0",
  "Cargo.toml": "0.1.0",
  "tauri.conf.json": "0.1.0",
};

const runCli = (...args) =>
  spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./check-version.mjs", import.meta.url)), ...args],
    { encoding: "utf8" }
  );

test("findMismatches accepts a tag that matches every file", () => {
  assert.deepEqual(findMismatches("v0.1.0", same), []);
});

test("findMismatches names the file that disagrees", () => {
  assert.deepEqual(
    findMismatches("v0.1.0", { ...same, "Cargo.toml": "0.2.0" }),
    ["Cargo.toml"]
  );
});

test("findMismatches requires the v prefix", () => {
  assert.deepEqual(findMismatches("0.1.0", same), Object.keys(same));
});

test("CLI accepts the repo's own version and rejects another", () => {
  const { version } = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8")
  );
  const ok = runCli(`v${version}`);
  assert.equal(ok.status, 0, ok.stderr);

  const bad = runCli("v99.0.0");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Cargo\.toml/);
});

test("CLI fails without a tag", () => {
  assert.equal(runCli().status, 1);
});
