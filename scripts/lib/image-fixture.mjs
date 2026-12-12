import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildElf } from "./elf-fixture.mjs";

function write(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

export function makeImage(root, { broken = false } = {}) {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });

  const buildfile = broken
    ? `# synthetic broken image
[+script] startup-script = {
    SOCK=/dev/socket
    /proc/boot/app &
    /proc/boot/nope &
}

[type=link] /bin/app=/proc/boot/app
[type=file uid=0 gid=0 perms=0644] etc/app.conf={
name=demo
}

proc/boot/app=app
proc/boot/libfoo.so=libfoo.so
proc/boot/libunused.so=libunused.so
etc/missing.conf=missing.conf
`
    : `# synthetic clean image
[+script] startup-script = {
    SOCK=/dev/socket
    /proc/boot/app &
    /proc/boot/net &
}

[type=link] /bin/app=/proc/boot/app
[type=file uid=0 gid=0 perms=0644] etc/app.conf={
name=demo
}

proc/boot/app=app
proc/boot/libfoo.so=libfoo.so
proc/boot/libunused.so=libunused.so
`;
  write(join(root, "mkifs.build"), buildfile);

  write(
    join(root, "proc/boot/slm.cfg"),
    broken
      ? `<SLM:component name="root-fs">
  <SLM:command>/proc/boot/app</SLM:command>
</SLM:component>
<SLM:component name="network">
  <SLM:depend>root-fs</SLM:depend>
  <SLM:command>/proc/boot/net</SLM:command>
</SLM:component>
<SLM:component name="storage">
  <SLM:depend>missing-service</SLM:depend>
  <SLM:command>/proc/boot/storage</SLM:command>
</SLM:component>
<SLM:component name="cycle-a">
  <SLM:depend>cycle-b</SLM:depend>
</SLM:component>
<SLM:component name="cycle-b">
  <SLM:depend>cycle-a</SLM:depend>
</SLM:component>
`
      : `<SLM:component name="root-fs">
  <SLM:command>/proc/boot/app</SLM:command>
</SLM:component>
<SLM:component name="network">
  <SLM:depend>root-fs</SLM:depend>
  <SLM:command>/proc/boot/net</SLM:command>
</SLM:component>
`,
  );

  write(
    join(root, "proc/boot/app"),
    buildElf({ machine: 62, needed: broken ? ["libfoo.so", "libmissing.so"] : ["libfoo.so"] }),
  );
  write(join(root, "proc/boot/net"), buildElf({ machine: 62 }));
  write(join(root, "proc/boot/libfoo.so"), buildElf({ machine: 62, soname: "libfoo.so" }));
  write(join(root, "proc/boot/libunused.so"), buildElf({ machine: 62, soname: "libunused.so" }));
  write(join(root, "proc/boot/ldqnx-64.so.2"), buildElf({ machine: 62, soname: "ldqnx-64.so.2" }));
  if (!broken) write(join(root, "proc/boot/libmissing.so"), buildElf({ machine: 62, soname: "libmissing.so" }));
  if (broken) write(join(root, "proc/boot/libarm.so"), buildElf({ machine: 183, soname: "libarm.so" }));
  write(join(root, "etc/app.conf"), "name=demo\n");

  return root;
}
