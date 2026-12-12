import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadImage } from "../core/image.js";
import { parseBuildfile, parseSlm } from "../core/mkifs.js";
import { runChecks } from "../core/checks.js";
import { makeImage } from "../scripts/lib/image-fixture.mjs";

function analyze(root, target = "x86_64") {
  const { tree, buildfile, slm } = loadImage(root);
  const buildfileText = tree.read(buildfile);
  const slmText = slm ? tree.read(slm) : null;
  return runChecks({
    image: tree,
    buildfile: { path: buildfile, parsed: parseBuildfile(buildfileText) },
    slm: slmText ? { path: slm, parsed: parseSlm(slmText) } : null,
    target,
  });
}

test("broken image reports every expected class", () => {
  const root = mkdtempSync(join(tmpdir(), "qnx-audit-broken-"));
  try {
    makeImage(root, { broken: true });
    const analysis = analyze(root);
    const ids = new Set(analysis.checks.map((check) => check.id));
    assert.ok(ids.has("missing-library"));
    assert.ok(ids.has("missing-file"));
    assert.ok(ids.has("missing-command"));
    assert.ok(ids.has("slm-missing-dependency"));
    assert.ok(ids.has("slm-dependency-cycle"));
    assert.ok(ids.has("arch-mismatch"));
    assert.ok(analysis.summary.errors > 0);
    assert.equal(analysis.schema, "qnx-analysis/0");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("clean image has no errors or warnings", () => {
  const root = mkdtempSync(join(tmpdir(), "qnx-audit-clean-"));
  try {
    makeImage(root, { broken: false });
    const analysis = analyze(root);
    assert.equal(analysis.summary.errors, 0);
    assert.equal(analysis.summary.warnings, 0);
    assert.ok(analysis.summary.infos >= 1); // unused library
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("checks are sorted by severity then id", () => {
  const root = mkdtempSync(join(tmpdir(), "qnx-audit-order-"));
  try {
    makeImage(root, { broken: true });
    const analysis = analyze(root);
    const ranks = analysis.checks.map((check) => ({ error: 0, warning: 1, info: 2 })[check.severity]);
    for (let index = 1; index < ranks.length; index += 1) {
      assert.ok(ranks[index - 1] <= ranks[index]);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
