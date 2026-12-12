# Build and run

`qnx-image-audit` is a host tool. It runs on Windows, macOS and Linux with Node.js 20 or
newer. It does **not** need QNX SDP, a QNX target, or QEMU to run: it reads a QNX image
tree that was already produced by `mkifs` / `mkqnximage` and the ELF files inside it.

## Requirements

- Node.js >= 20 (tested on Node 24)
- No runtime dependencies. No `npm install` needed for the tool.
- For a real image: QNX SDP 8.0 / QNX Everywhere (to build the image) is optional for the
  audit itself. The checked-in examples are synthetic fixtures.

## Run

```
node bin/qnx-analyze --image <image-root> [options]
```

Options:

| Option | Meaning |
|---|---|
| `--image <dir>` | root of the QNX image tree (required) |
| `--buildfile <path>` | `mkifs` buildfile; default finds `mkifs.build` |
| `--slm <path>` | SLM config; default finds `slm.cfg` |
| `--target <arch>` | expected architecture: `x86_64`, `aarch64`, `arm`, `x86`, `riscv` |
| `--json <path|->` | write `qnx-analysis/0` JSON; `-` writes to stdout |
| `--pretty` | pretty-print JSON |
| `--no-color` | disable ANSI colour |
| `--version`, `--help` | |

Exit codes: `0` no errors or warnings (info allowed), `1` errors or warnings, `2` usage or
tool error.

## Examples

```
node bin/qnx-analyze --image examples/broken-image
node bin/qnx-analyze --image examples/clean-image
node bin/qnx-analyze --image examples/broken-image --json -
```

Expected: broken exits `1` with 7 errors and 2 info; clean exits `0` with 2 info.

## Real QNX image

1. Produce a QSTI/CTI image with QNX SDP 8.0, or extract an existing image into a directory.
2. Point `--image` at the directory that contains `mkifs.build`, `proc/boot/`, `usr/lib/`
   and the SLM config.
3. Pass `--target x86_64` or `--target aarch64` if the image mixes binaries.

The audit is static. It does not prove that an image boots; it proves that specific
dependencies, paths and SLM edges are consistent. See [limitations](./limitations.md).

## Test

```
npm test
```

The suite uses `node:test` and requires no dependencies.
