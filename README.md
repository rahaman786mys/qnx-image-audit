# qnx-image-audit

Catch an unbootable QNX 8.0 image before you flash it.

`qnx-image-audit` is a host-side static auditor for QNX boot images. It parses the
`mkifs` buildfile and the image tree, reads QNX ELF binaries, and reports the
problems that waste a board bring-up day:

- a binary links a shared library that is not in the image;
- a startup line runs before the service it depends on;
- the buildfile references a file that is not present;
- a library is shipped but nothing links it;
- the same module appears twice.

It emits a human report and a deterministic `qnx-analysis/0` JSON report for CI.

## Quick start

Requires Node 24+ (no runtime dependencies).

```bash
node bin/qnx-analyze --image examples/broken-image
# exit 1: 7 errors + 2 info on the sample broken image

node bin/qnx-analyze --image examples/clean-image
# exit 0: 2 info, no errors/warnings

node bin/qnx-analyze --image examples/broken-image --json report.json
# machine-readable report for CI
```

One command is the product UX. `cli-report/render.mjs` is an independent JSON
validator/summary renderer used by tests and CI, not a second required step:

```bash
node cli-report/render.mjs report.json --summary-only
node cli-report/render.mjs report.json --format json
```

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Analysis completed, no errors or warnings (infos allowed) |
| `1` | Analysis completed, errors or warnings present |
| `2` | Usage, input or tool error |

## QNX 8.0 evidence

The input is a QNX 8.0 `mkifs` buildfile and the image it describes. The analyzer
reads QNX ELF `DT_NEEDED`/`DT_SONAME` data and the `mkifs` startup/`[+script]`
sections. The checked-in examples are format-real synthetic fixtures; a real
QSTI/CTI image can be audited when QNX SDP 8.0 is available. See
[`docs/build-and-run.md`](docs/build-and-run.md).

The analyzer is a host tool, so it does not need to run on the QNX target. It is
eligible under **Developer Tooling & Host Tools**.

## Tests

```bash
node --test test/
node --test cli-report/tests/render.test.mjs
```

## Docs

- [`docs/README.md`](docs/README.md) — renderer and JSON contract
- [`docs/build-and-run.md`](docs/build-and-run.md) — QNX image/QEMU steps
- [`docs/codelab.md`](docs/codelab.md) — audit a boot image before flashing
- [`docs/demo-script.md`](docs/demo-script.md) — video storyboard
- [`docs/submission.md`](docs/submission.md) — Devpost copy draft

## Status

MVP in progress: the CLI, `mkifs` parser, QNX ELF reader and checks are landing on
`main`; the renderer and docs are ready. Apache-2.0 licence is added at the repo
root before submission.
