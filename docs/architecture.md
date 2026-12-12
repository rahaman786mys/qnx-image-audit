# Architecture

The tool is a static pipeline over one QNX image tree. No code from the image is executed.

```
bin/qnx-analyze
  core/main.js        argument parsing, file loading, output, exit code
  core/image.js       tree scan, path resolution, ELF index, basename index
  core/mkifs.js       mkifs buildfile parser + SLM XML parser
  core/elf.js         ELF32/64 reader: machine, interpreter, DT_NEEDED, SONAME
  core/checks.js      rules, dependency/cycle graph, deterministic sort
  core/report.js      human report + JSON serialisation
```

## Input

- A directory that represents the image root. Paths beginning with `/` are resolved
  relative to it. `__IFS_PATH__` resolves to `/proc/boot`.
- The `mkifs` buildfile: modules, `[type=link]`, `[type=file]` inline blocks, `[+script]`
  startup scripts, `#if`/`#else` with an explicit `--define` set.
- An SLM XML config, if present: components, dependencies, commands.
- ELF files: identity, interpreter, needed libraries, SONAME.

## Checks

| id | Severity | Meaning |
|---|---|---|
| `missing-library` | error | an ELF `DT_NEEDED` entry has no matching SONAME, basename or known lib directory in the image |
| `missing-interpreter` | error | an ELF requests a `PT_INTERP` path absent from the image |
| `arch-mismatch` | error | ELF machine/class differs from the image target |
| `missing-file` | error | a buildfile destination is not present in the image |
| `missing-link-target` | error | a `[type=link]` target is absent |
| `missing-command` | error | a startup script or SLM component runs a path absent from the image |
| `slm-missing-dependency` | error | an SLM component depends on an undefined component |
| `slm-dependency-cycle` | error | SLM dependencies form a cycle |
| `duplicate-path` | warning | the same buildfile destination appears twice |
| `unused-library` | info | a shared library no scanned binary needs |
| `parser-warning` | info | a construct the tolerant parser skipped |

Findings are sorted by severity, id, subject and evidence; the JSON summary is derived from
the same list, so it cannot drift.

## Why these checks

A QNX boot image fails before it prints anything when the loader cannot find a shared
library, when the buildfile references a file that was not staged, or when SLM cannot
resolve a dependency. Those are exactly the failures that cost a flash cycle and a serial
console. The audit moves them to the host.

## QNX-specific evidence

- `mkifs` syntax and startup scripts: modelled on the official QNX Custom Target Image
  project (`qnx/custom-target-image-builds/repo`, Apache-2.0); see `NOTICE`.
- QNX ELF: the reader handles standard ELF32/64 with `DT_NEEDED`/`DT_SONAME`/`PT_INTERP`,
  which is the format QNX 8.0 uses.
- SLM: the XML component/dependency format used by the CTI boot.
- The checked-in images are synthetic fixtures; `examples/README.md` says so explicitly.

## Limits

- Static only; no execution, no QEMU, no timing.
- It does not prove that a boot succeeds.
- It does not resolve every `mkifs` feature; unknown constructs become `parser-warning`.
- The `unused-library` check is a heuristic; a library loaded by `dlopen` will be reported.
