# Devpost submission draft — qnx-image-audit

Draft. Update after A's analyzer MVP lands; anything marked TBD must be filled or
removed before the owner submits.

## Name

qnx-image-audit

## Tagline

Catch missing libraries and startup-order bugs in a QNX 8.0 image before it boots.

## Category

Developer Tooling & Host Tools

## Inspiration

QNX images are assembled by `mkifs` from a buildfile and a directory of binaries.
A missing shared library or a startup line that runs before its dependency does
not fail the build; it fails on the target, often as a silent boot loop. We wanted
a host-side check that runs in CI, before flashing or booting.

## What it does

- Parses a QNX `mkifs` buildfile and resolves the image manifest.
- Scans QNX ELF binaries for `DT_NEEDED` entries and verifies each library is
  present in the image.
- Checks startup order against the libraries each startup line needs.
- Reports unused libraries that are shipped but never linked.
- One command prints a readable report and can write a deterministic `qnx-analysis/0` JSON report for CI.
- Exit codes: `0` clean, `1` findings, `2` tool/usage error.

## How QNX 8.0 is used

- The input is a QNX 8.0 `mkifs` buildfile and the generated IFS.
- The analyzer reads QNX ELF objects produced by the QNX 8.0 toolchain.
- The checked-in examples are format-real synthetic images. With QNX SDP 8.0, the
  same audit can run on a real QSTI/CTI image; TBD if an SDP image is available for
  the video.
- The analyzer itself is a host tool; it does not need to run on the target.

## How it was built

- Node 24, ESM, no runtime dependencies.
- Agent A: analyzer core, buildfile parser, ELF scan, sample image.
- Agent B: terminal renderer, documentation, demo and submission assets.
- Interface frozen before implementation: `coordination/CONTRACT.md` and
  `schema/analysis.schema.json`.

## Challenges

- `mkifs` buildfiles are not a single grammar; includes, attributes and script
  nodes need careful handling.
- QNX ELF binaries use the same `DT_NEEDED` mechanism as ELF generally, but paths
  and library naming differ from Linux.
- Keeping the report deterministic and image-relative so CI diffs are stable.

## Accomplishments

- One command, one JSON contract and one exit code; no build system or SDP needed to run the audit. On the sample broken image it reports 7 errors + 2 info (exit 1); the clean image reports 0 errors + 2 info (exit 0).
- The JSON contract is frozen and validated by the renderer; a summary mismatch is
  a hard error instead of a misleading report.
- TBD: real QNX 8.0 SDP/QEMU image and boot evidence (optional; synthetic examples are included).
- Codelab: `docs/codelab.md` (publish URL before submission).

## What's next

- Optional HTML report for build dashboards.
- Check `mkifs` `[+script]` dependencies more deeply.
- Package the analyzer as a single binary for CI hosts.

## Built with

- QNX SDP 8.0 / QNX Everywhere
- Node.js 24
- Apache-2.0
