import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const RENDER = fileURLToPath(new URL("../render.mjs", import.meta.url));
const FIXTURE = fileURLToPath(new URL("../../../coordination/fixtures/sample-analysis.json", import.meta.url));

function run(args) {
  return spawnSync(process.execPath, [RENDER, ...args], { encoding: "utf8" });
}

test("text report groups checks and exits 1", () => {
  const result = run([FIXTURE]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /QNX image audit/);
  assert.match(result.stdout, /1 errors · 1 warnings · 1 infos/);
  assert.match(result.stdout, /ERRORS/);
  assert.match(result.stdout, /missing-library/);
  assert.match(result.stdout, /app\/app\.links:4/);
  assert.match(result.stdout, /WARNINGS/);
  assert.match(result.stdout, /INFO/);
});

test("json is normalized and sorted", () => {
  const result = run([FIXTURE, "--format", "json"]);
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(
    report.checks.map((check) => check.severity),
    ["error", "warning", "info"],
  );
  assert.deepEqual(report.summary, { errors: 1, warnings: 1, infos: 1 });
});

test("summary-only has no groups", () => {
  const result = run([FIXTURE, "--summary-only"]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /1 errors · 1 warnings · 1 infos/);
  assert.doesNotMatch(result.stdout, /ERRORS/);
});

test("clean report exits 0", () => {
  const dir = mkdtempSync(join(tmpdir(), "qnx-report-"));
  const path = join(dir, "clean.json");
  writeFileSync(
    path,
    JSON.stringify({
      schema: "qnx-analysis/0",
      tool: { name: "qnx-image-audit", version: "0.1.0" },
      image: { root: "clean", buildfile: "clean/mkifs.build", target: "aarch64le" },
      checks: [],
      summary: { errors: 0, warnings: 0, infos: 0 },
    }),
  );
  const result = run([path]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No findings\./);
});

test("info-only report exits 0", () => {
  const dir = mkdtempSync(join(tmpdir(), "qnx-report-"));
  const path = join(dir, "info.json");
  writeFileSync(
    path,
    JSON.stringify({
      schema: "qnx-analysis/0",
      tool: { name: "qnx-image-audit", version: "0.1.0" },
      image: { root: "info", buildfile: "info/mkifs.build", target: "x86_64" },
      checks: [
        {
          id: "unused-library",
          severity: "info",
          subject: "libunused.so",
          message: "present but unused",
          evidence: { file: "proc/boot/libunused.so" },
        },
      ],
      summary: { errors: 0, warnings: 0, infos: 1 },
    }),
  );
  const result = run([path]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /INFO/);
});

test("summary mismatch is a tool error", () => {
  const dir = mkdtempSync(join(tmpdir(), "qnx-report-"));
  const path = join(dir, "bad.json");
  writeFileSync(
    path,
    JSON.stringify({
      schema: "qnx-analysis/0",
      tool: { name: "qnx-image-audit", version: "0.1.0" },
      image: { root: "bad", buildfile: "bad/mkifs.build", target: "aarch64le" },
      checks: [
        {
          id: "missing-library",
          severity: "error",
          subject: "libfoo.so",
          message: "missing",
          evidence: { file: "app/app.links", line: 1 },
        },
      ],
      summary: { errors: 0, warnings: 0, infos: 0 },
    }),
  );
  const result = run([path]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /summary does not match checks/);
});
