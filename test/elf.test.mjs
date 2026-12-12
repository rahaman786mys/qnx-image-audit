import test from "node:test";
import assert from "node:assert/strict";
import { parseElf } from "../core/elf.js";
import { buildElf } from "../scripts/lib/elf-fixture.mjs";

test("parses needed libraries, soname and interpreter", () => {
  const elf = parseElf(
    buildElf({
      needed: ["libc.so.4", "libfoo.so"],
      soname: "libapp.so.1",
      interp: "/proc/boot/ldqnx-64.so.2",
    }),
  );
  assert.equal(elf.ok, true);
  assert.equal(elf.class, 64);
  assert.equal(elf.machineName, "x86_64");
  assert.deepEqual(elf.needed, ["libc.so.4", "libfoo.so"]);
  assert.equal(elf.soname, "libapp.so.1");
  assert.equal(elf.interp, "/proc/boot/ldqnx-64.so.2");
});

test("parses aarch64 machine", () => {
  const elf = parseElf(buildElf({ machine: 183 }));
  assert.equal(elf.ok, true);
  assert.equal(elf.machineName, "aarch64");
});

test("rejects a non-ELF buffer", () => {
  const elf = parseElf(Buffer.from("not an elf at all"));
  assert.equal(elf.ok, false);
});
