# qnx-image-audit

Static analysis for QNX 8.0 boot images: parse the `mkifs` buildfile, scan binaries for
dependencies, and report missing libraries, startup-order problems and unused libraries.

**Status:** scaffold. The interface is frozen in `../coordination/CONTRACT.md`.

```
bin/qnx-analyze --image <dir> [--json <path>] [--pretty]
```

Exit `0` no findings, `1` findings, `2` usage/tool error.

## Layout

```
core/        analyzer (mkifs parser, dependency scan, checks)
build/       Makefile / CMake
tests/       unit tests + fixtures
schema/      analysis.json JSON Schema
bin/         qnx-analyze entry point
```

## Build

See `build/README.md` (Agent A). The analyzer must run on the host; QNX SDP 8.0 and QEMU are
used to produce and validate the sample image.

## Licence

Apache-2.0 (see `LICENSE`, added before submission).
