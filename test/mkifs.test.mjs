import test from "node:test";
import assert from "node:assert/strict";
import { parseBuildfile, parseSlm, parseScript } from "../core/mkifs.js";

const BUILD = `# a comment
[+script] startup-script = {
    SOCK=/dev/socket
    /proc/boot/app &
    /proc/boot/net
}

[type=link] /bin/app=/proc/boot/app
[type=file uid=0 gid=0 perms=0644] etc/app.conf={
name=demo
}

proc/boot/app=app
proc/boot/libfoo.so=libfoo.so
`;

test("parses modules, links, inline files and scripts", () => {
  const parsed = parseBuildfile(BUILD);
  assert.equal(parsed.warnings.length, 0);
  const kinds = parsed.entries.map((entry) => entry.kind).sort();
  assert.deepEqual(kinds, ["file", "link", "module", "module", "script"]);
  const script = parsed.scripts.find((entry) => entry.name === "startup-script");
  assert.ok(script);
  assert.deepEqual(
    script.commands.map((command) => command.path),
    ["/proc/boot/app", "/proc/boot/net"],
  );
  const inline = parsed.entries.find((entry) => entry.dest === "etc/app.conf");
  assert.match(inline.inline, /name=demo/);
});

test("honours defines in #if blocks", () => {
  const text = `#if defined(OPT_SLM_yes)
proc/boot/slm=slm
#else
proc/boot/startup=startup
#endif
`;
  const withDefine = parseBuildfile(text, { defines: ["OPT_SLM_yes"] });
  assert.deepEqual(withDefine.entries.map((entry) => entry.dest), ["proc/boot/slm"]);
  const without = parseBuildfile(text);
  assert.deepEqual(without.entries.map((entry) => entry.dest), ["proc/boot/startup"]);
});

test("parses SLM components, dependencies and commands", () => {
  const slm = parseSlm(`
<SLM:component name="root-fs">
  <SLM:command launch="builtin">system</SLM:command>
</SLM:component>
<SLM:component name="network">
  <SLM:depend state="stateless">root-fs</SLM:depend>
  <SLM:command>/proc/boot/net</SLM:command>
</SLM:component>
`);
  assert.equal(slm.components.length, 2);
  assert.deepEqual(slm.components[1].depends, ["root-fs"]);
  assert.equal(slm.components[1].command, "/proc/boot/net");
  assert.equal(slm.components[0].command, null);
});

test("script parser ignores env assignments and builtins", () => {
  const parsed = parseScript(`SOCK=/dev/socket
procmgr_symlink /a /b
/proc/boot/app &
/usr/bin/net -v
`);
  assert.deepEqual(parsed.commands.map((command) => command.path), ["/proc/boot/app", "/usr/bin/net"]);
});
