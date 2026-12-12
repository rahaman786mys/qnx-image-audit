import { MACHINE_IDS } from "./elf.js";

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };
const LIB_DIRS = ["proc/boot", "usr/lib", "lib", "usr/lib/dll"];

function finding(id, severity, subject, message, file, line) {
  return {
    id,
    severity,
    subject,
    message,
    evidence: line ? { file, line } : { file },
  };
}

function basename(path) {
  return path.split("/").pop() ?? path;
}

function resolveLib(image, name) {
  if (!name) return null;
  for (const directory of LIB_DIRS) {
    const candidate = image.resolve(`${directory}/${name}`);
    if (candidate && image.has(candidate)) return candidate;
  }
  return null;
}

function normalizeTarget(target) {
  if (!target) return null;
  const value = target.toLowerCase().replace(/(le|be)$/, "");
  const machine = MACHINE_IDS[value];
  if (!machine) return { name: value, machine: null, class: value.endsWith("64") ? 64 : null };
  return {
    name: value,
    machine,
    class: ["x86_64", "aarch64", "ppc64"].includes(value) ? 64 : value === "riscv" ? null : 32,
  };
}

function detectTarget(elves) {
  const counts = new Map();
  const samples = new Map();
  for (const [, elf] of elves) {
    const key = `${elf.machineName}/${elf.class}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!samples.has(key)) samples.set(key, elf);
  }
  let best = null;
  for (const [key, count] of counts) {
    if (!best || count > best.count) best = { key, count };
  }
  if (!best) return null;
  const sample = samples.get(best.key);
  return { name: sample.machineName, machine: sample.machine, class: sample.class };
}

function findCycles(components) {
  const byName = new Map(components.map((component) => [component.name, component]));
  const state = new Map();
  const stack = [];
  const cycles = [];
  const seen = new Set();

  const visit = (name) => {
    const status = state.get(name) ?? 0;
    if (status === 1) {
      const start = stack.indexOf(name);
      if (start !== -1) {
        const cycle = [...stack.slice(start), name];
        const key = [...new Set(cycle)].sort().join("|");
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(cycle);
        }
      }
      return;
    }
    if (status === 2) return;
    state.set(name, 1);
    stack.push(name);
    for (const dependency of byName.get(name)?.depends ?? []) {
      if (byName.has(dependency)) visit(dependency);
    }
    stack.pop();
    state.set(name, 2);
  };

  for (const component of components) visit(component.name);
  return cycles;
}

/**
 * Run every static check. Pure: takes parsed inputs, returns findings.
 */
export function runChecks({ image, buildfile, slm, target }) {
  const findings = [];
  const elves = image.elfEntries();

  // Parser warnings are informational: they never fail a build on their own.
  for (const warning of buildfile?.parsed?.warnings ?? []) {
    findings.push(
      finding(
        "parser-warning",
        "info",
        basename(buildfile.path),
        warning.message,
        buildfile.path,
        warning.line,
      ),
    );
  }
  for (const warning of slm?.parsed?.warnings ?? []) {
    findings.push(finding("parser-warning", "info", basename(slm.path), warning.message, slm.path, warning.line));
  }

  const seenDest = new Map();
  for (const entry of buildfile?.parsed?.entries ?? []) {
    if (entry.kind === "script") continue;
    const dest = image.resolve(entry.dest);
    if (!dest) continue;
    if (seenDest.has(dest)) {
      findings.push(
        finding(
          "duplicate-path",
          "warning",
          entry.dest,
          `duplicate buildfile destination (also line ${seenDest.get(dest)})`,
          buildfile.path,
          entry.line,
        ),
      );
    } else {
      seenDest.set(dest, entry.line);
    }

    if (entry.kind === "link") {
      const linkTarget = image.resolve(entry.source ?? "");
      if (!linkTarget || !image.has(linkTarget)) {
        findings.push(
          finding(
            "missing-link-target",
            "error",
            entry.source ?? entry.dest,
            `link ${entry.dest} points at a target that is not in the image`,
            buildfile.path,
            entry.line,
          ),
        );
      }
      continue;
    }

    if (entry.dest.endsWith("/")) continue;
    if (!image.has(dest)) {
      findings.push(
        finding(
          "missing-file",
          "error",
          entry.dest,
          `buildfile entry ${entry.dest} is not present in the image`,
          buildfile.path,
          entry.line,
        ),
      );
    }
  }

  for (const script of buildfile?.parsed?.scripts ?? []) {
    for (const warning of script.warnings ?? []) {
      findings.push(
        finding(
          "parser-warning",
          "info",
          script.name,
          warning.message,
          buildfile.path,
          warning.line,
        ),
      );
    }
    for (const command of script.commands ?? []) {
      const resolved = image.resolve(command.path);
      if (!resolved || !image.has(resolved)) {
        findings.push(
          finding(
            "missing-command",
            "error",
            command.path,
            `startup script ${script.name} runs a file that is not in the image`,
            buildfile.path,
            command.line,
          ),
        );
      }
    }
  }

  const components = slm?.parsed?.components ?? [];
  if (components.length > 0) {
    const names = new Set(components.map((component) => component.name));
    for (const component of components) {
      for (const dependency of component.depends) {
        if (!names.has(dependency)) {
          findings.push(
            finding(
              "slm-missing-dependency",
              "error",
              dependency,
              `SLM component ${component.name} depends on a component that is not defined`,
              slm.path,
              component.line,
            ),
          );
        }
      }
      if (component.command) {
        const resolved = image.resolve(component.command);
        if (!resolved || !image.has(resolved)) {
          findings.push(
            finding(
              "missing-command",
              "error",
              component.command,
              `SLM component ${component.name} runs a file that is not in the image`,
              slm.path,
              component.line,
            ),
          );
        }
      }
    }
    for (const cycle of findCycles(components)) {
      findings.push(
        finding(
          "slm-dependency-cycle",
          "error",
          cycle.join(" -> "),
          "SLM dependency cycle: these components can never reach a runnable order",
          slm.path,
          components.find((component) => component.name === cycle[0])?.line,
        ),
      );
    }
  }

  // ELF identity and dependency checks.
  const sonames = new Map();
  const names = image.nameIndex();
  for (const [path, elf] of elves) {
    if (elf.soname) sonames.set(elf.soname, path);
  }

  const expected = target ? normalizeTarget(target) : detectTarget(elves);
  if (target && expected && expected.machine === null) {
    findings.push(
      finding("invalid-target", "error", target, `unknown target architecture: ${target}`, "qnx-analyze"),
    );
  }

  for (const [path, elf] of elves) {
    for (const needed of elf.needed) {
      const resolved = sonames.has(needed)
        ? sonames.get(needed)
        : names.has(needed)
          ? names.get(needed)[0]
          : resolveLib(image, needed);
      if (!resolved) {
        findings.push(
          finding(
            "missing-library",
            "error",
            needed,
            `${path} needs ${needed}, but it is not in the image`,
            path,
          ),
        );
      }
    }

    if (elf.interp) {
      const resolved = image.resolve(elf.interp);
      if (!resolved || !image.has(resolved)) {
        findings.push(
          finding(
            "missing-interpreter",
            "error",
            elf.interp,
            `${path} requests an ELF interpreter that is not in the image`,
            path,
          ),
        );
      }
    }

    if (expected && expected.machine !== null) {
      const classMismatch = expected.class !== null && elf.class !== expected.class;
      if (elf.machine !== expected.machine || classMismatch) {
        findings.push(
          finding(
            "arch-mismatch",
            "error",
            path,
            `${path} is ${elf.machineName}/${elf.class}-bit; image target is ${expected.name}/${expected.class ?? "any"}-bit`,
            path,
          ),
        );
      }
    }
  }

  // Unused shared libraries: cheap signal, but only for libraries.
  const neededBy = new Set();
  for (const [, elf] of elves) {
    for (const needed of elf.needed) {
      neededBy.add(needed);
      neededBy.add(basename(needed));
    }
  }
  for (const [path, elf] of elves) {
    if (!elf.soname) continue;
    if (!path.startsWith("usr/lib/") && !path.startsWith("lib/") && !path.startsWith("proc/boot/")) continue;
    if (elf.soname.startsWith("ldqnx") || elf.soname.startsWith("libc.so")) continue;
    const referenced = neededBy.has(elf.soname) || neededBy.has(basename(elf.soname));
    if (!referenced) {
      findings.push(
        finding(
          "unused-library",
          "info",
          elf.soname,
          `${path} is present but no scanned binary needs it`,
          path,
        ),
      );
    }
  }

  findings.sort((a, b) => {
    const severity = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (severity !== 0) return severity;
    if (a.id !== b.id) return a.id.localeCompare(b.id);
    if (a.subject !== b.subject) return a.subject.localeCompare(b.subject);
    return (a.evidence.file ?? "").localeCompare(b.evidence.file ?? "");
  });

  const summary = {
    errors: findings.filter((item) => item.severity === "error").length,
    warnings: findings.filter((item) => item.severity === "warning").length,
    infos: findings.filter((item) => item.severity === "info").length,
  };

  return {
    schema: "qnx-analysis/0",
    tool: { name: "qnx-image-audit", version: "0.1.0" },
    image: {
      root: image.root,
      buildfile: buildfile?.path ?? "",
      target: expected?.name ?? "",
    },
    checks: findings,
    summary,
  };
}
