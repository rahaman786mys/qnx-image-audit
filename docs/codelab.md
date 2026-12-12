# Codelab — audit a QNX boot image before flashing

A 10-step, host-only exercise. No QNX target is required; the sample image is a
format-real QNX image tree with a `mkifs` buildfile and QNX ELF binaries.

## 1. Prerequisites

- Node.js 20+ on Linux, macOS or Windows.
- A clone of this repository.
- Optional: QNX SDP 8.0 if you want to audit a real image you built. The codelab
  uses the checked-in synthetic fixture; the audit does not need SDP or QEMU.

```bash
git clone https://github.com/rahaman786mys/qnx-image-audit.git
cd qnx-image-audit
node --version   # 20+
```

## 2. Audit the broken image

```bash
node bin/qnx-analyze --image examples/broken-image
echo $?
```

The command exits `1` when it has errors or warnings. The sample broken image reports **7 errors + 2 info**. The report is grouped by severity:
errors first, then warnings, then informational checks.

## 3. Read the error

Find the `missing-library` check. It names the binary and the shared library it
needs, plus the evidence location (`file:line`) that introduced the dependency.

Ask: is the library supposed to be in this image, or is the binary linking the
wrong build?

## 4. Inspect the buildfile evidence

Open the buildfile line from the evidence. In a real QNX image this is the
`mkifs` line that includes the binary or library. Confirm the path is the one you
expected.

## 5. Fix the dependency

Make a disposable copy if you want to edit the sample:

```bash
cp -r examples/broken-image /tmp/qnx-audit-lab
node bin/qnx-analyze --image /tmp/qnx-audit-lab
```

Add the missing library to the image manifest (or correct the binary's link
line), then rerun. Repeat until the `missing-library` error is gone.

## 6. Read the SLM boot-graph error

Find the `slm-dependency-cycle` or `slm-missing-dependency` check. It names the
components that can never reach a runnable order and points at the SLM file.

A cycle is not a startup-order preference: no order can satisfy it. Remove the
back-edge, or add the missing component, then rerun.

## 7. Audit the clean image

```bash
node bin/qnx-analyze --image examples/clean-image
echo $?
```

A clean image exits `0`. The sample clean image still prints **2 info** (unused
libraries); only errors and warnings fail the audit. If it still reports an
error, use the `file:line` evidence to decide whether the report or the buildfile
is wrong.

## 8. Produce the CI artifact

```bash
node bin/qnx-analyze --image examples/broken-image --json report.json
echo $?   # 1
```

`report.json` follows the frozen `qnx-analysis/0` schema. The renderer validates
it independently and can print only the summary:

```bash
node cli-report/render.mjs report.json --summary-only
```

## 9. Gate a build

A minimal CI step is just the exit code:

```bash
node bin/qnx-analyze --image "$IMAGE_DIR" --json qnx-audit.json
status=$?
# status 0 = no errors/warnings, 1 = errors/warnings, 2 = tool/input error
exit $status
```

Upload `qnx-audit.json` as the build artifact so a reviewer can see the exact
evidence.

## 10. Next steps

- Add the audit before your image-packaging step.
- Keep a known-good `qnx-audit.json` and diff new reports in review.
- Read `docs/README.md` for the JSON contract and the independent renderer.
- Remember: this checks static invariants; it does not prove the image boots.
