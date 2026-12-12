import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseScript, parseSlm } from "../core/mkifs.js";

const reference = join(process.cwd(), "examples", "cti-reference");

test("parses a real QNX CTI startup snippet", () => {
  const text = readFileSync(join(reference, "ifs_start.builtin"), "utf8");
  const parsed = parseScript(text);
  assert.ok(parsed.commands.some((command) => command.path === "/proc/boot/startup.sh"));
});

test("parses the real QNX CTI SLM network components", () => {
  const text = readFileSync(join(reference, "slm.network.xml"), "utf8");
  const parsed = parseSlm(text);
  const names = parsed.components.map((component) => component.name);
  assert.ok(names.includes("ca-trust-init"));
  assert.ok(names.includes("pam"));
  assert.ok(names.includes("apk_start"));
  const trust = parsed.components.find((component) => component.name === "ca-trust-init");
  assert.deepEqual(trust.depends, ["set-host", "root-fs"]);
});
