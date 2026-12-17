import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./update-tap.sh", import.meta.url));
const hasRuby = spawnSync("ruby", ["--version"]).status === 0;

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "update-tap-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function render(t) {
  const dmg = join(tempDir(t), "app.dmg");
  writeFileSync(dmg, "dmg");
  return spawnSync(script, ["--render", "0.1.0", dmg], { encoding: "utf8" });
}

// Puts a fake `gh` first on PATH that logs its calls, so nothing reaches GitHub.
function runWithStubGh(t, body, input = "") {
  const dir = tempDir(t);
  const log = join(dir, "calls.log");
  const gh = join(dir, "gh");
  writeFileSync(gh, `#!/bin/bash\necho "$*" >> "${log}"\n${body}\n`);
  chmodSync(gh, 0o755);
  const result = spawnSync(script, ["0.1.0"], {
    encoding: "utf8",
    input,
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
  });
  return { ...result, calls: existsSync(log) ? readFileSync(log, "utf8") : "" };
}

test("--render fills in the version and checksum", (t) => {
  const { status, stdout, stderr } = render(t);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /version "0\.1\.0"/);
  const sha = createHash("sha256").update("dmg").digest("hex");
  assert.ok(stdout.includes(`sha256 "${sha}"`));
  assert.ok(!stdout.includes("__"));
});

test("--render prints valid Ruby", { skip: !hasRuby }, (t) => {
  const { stdout } = render(t);
  const check = spawnSync("ruby", ["-c"], { input: stdout, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  assert.match(stdout, /^cask "0x3f-tracker" do/);
});

test("rejects versions that are not X.Y.Z", () => {
  for (const version of ["0.1", "v0.1.0"]) {
    const { status, stderr } = spawnSync(script, [version], { encoding: "utf8" });
    assert.equal(status, 1, version);
    assert.match(stderr, /X\.Y\.Z/);
  }
});

test("stops before downloading when the release is a draft or missing", (t) => {
  for (const body of ["echo true", "exit 1"]) {
    const { status, stderr, calls } = runWithStubGh(t, body);
    assert.equal(status, 1);
    assert.match(stderr, /not published/);
    assert.match(calls, /^release view v0\.1\.0/);
    assert.doesNotMatch(calls, /download|clone/);
  }
});

test("pushes to the tap only after a y", (t) => {
  const dir = tempDir(t);
  const tap = join(dir, "tap.git");
  const git = (...args) => spawnSync("git", args, { encoding: "utf8" });
  git("init", "--bare", "--initial-branch=main", tap);
  const stub = `case "$1 $2" in
  "release view") echo false ;;
  "release download") printf dmg > "$9/0x3f-tracker_0.1.0_universal.dmg" ;;
  "repo clone")
    git clone --quiet "${tap}" "$4"
    git -C "$4" config user.name Test
    git -C "$4" config user.email test@example.com
    git -C "$4" config commit.gpgsign false ;;
esac`;
  const cask = () => git("-C", tap, "show", "main:Casks/0x3f-tracker.rb").stdout;

  const no = runWithStubGh(t, stub, "n\n");
  assert.equal(no.status, 0, no.stderr);
  assert.match(no.stdout, /Nothing was pushed/);
  assert.equal(cask(), "");

  const yes = runWithStubGh(t, stub, "y\n");
  assert.equal(yes.status, 0, yes.stderr);
  assert.match(cask(), /version "0\.1\.0"/);

  const again = runWithStubGh(t, stub);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /already has version 0\.1\.0/);
});
