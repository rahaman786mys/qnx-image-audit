import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeImage } from "../scripts/lib/image-fixture.mjs";

const CLI = join(process.cwd(), "bin", "qnx-analyze");

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
}

test("JSON mode returns exit 1 and the frozen shape for a broken image", () => {
  const root = mkdtempSync(join(tmpdir(), "qnx-audit-cli-broken-"));
  try {
    makeImage(root, { broken: true });
    const result = run(["--image", root, "--json", "-"]);
    assert.equal(result.status, 1);
    const analysis = JSON.parse(result.stdout);
    assert.equal(analysis.schema, "qnx-analysis/0");
    assert.equal(analysis.tool.name, "qnx-image-audit");
    assert.equal(analysis.summary.errors, analysis.checks.filter((check) => check.severity === "error").length);
    assert.ok(result.stderr.length === 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("clean image exits 0", () => {
  const root = mkdtempSync(join(tmpdir(), "qnx-audit-cli-clean-"));
  try {
    makeImage(root, { broken: false });
    const result = run(["--image", root, "--json", "-"]);
    assert.equal(result.status, 0);
    const analysis = JSON.parse(result.stdout);
    assert.equal(analysis.summary.errors, 0);
    assert.equal(analysis.summary.warnings, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("missing --image exits 2", () => {
  const result = run([]);
  assert.equal(result.status, 2);
});
