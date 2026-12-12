# qnx-report — terminal renderer

`cli-report/render.mjs` turns the analyzer's `analysis.json` into a readable terminal
report. It is deliberately thin: it consumes only the frozen JSON contract and
exit code from `bin/qnx-analyze`; it never imports Agent A's analyzer internals.

## Usage

From the repository root:

```bash
# Human-readable report (this is the demo output)
node cli-report/render.mjs analysis.json

# Normalized JSON, sorted by severity/id/subject
node cli-report/render.mjs analysis.json --format json

# Write the rendered output to a file instead of stdout
node cli-report/render.mjs analysis.json --format json --output report.json

# CI-friendly: header + summary only, no check groups
node cli-report/render.mjs analysis.json --summary-only
```

Exit codes:

| Code | Meaning |
|---|---|
| `0` | Report is valid and has no checks |
| `1` | Report is valid and has findings |
| `2` | Invalid/unreadable report, schema mismatch, or output write error |

Diagnostics always go to stderr. The renderer mirrors the analyzer's
`0`/`1`/`2` convention, so a shell pipeline can use either command.

## Output

Text mode groups checks by severity (`ERRORS`, `WARNINGS`, `INFO`) and prints the
subject, message and evidence location:

```text
QNX image audit · sample-image (aarch64le)
buildfile sample-image/mkifs.build · qnx-image-audit 0.1.0
1 errors · 1 warnings · 1 infos

ERRORS
  missing-library  libfoo.so
    libfoo.so is required by app but not present in the image
    evidence: app/app.links:4
...
```

JSON mode validates the report, re-sorts `checks`, recomputes `summary`, and emits
the same `qnx-analysis/0` object. It does not invent fields.

## Validation rules

- Root object with `schema`, `tool`, `image`, `checks`, `summary`.
- `schema` must be `qnx-analysis/0`.
- `severity` must be `error`, `warning` or `info`.
- Every check must have `id`, `subject`, `message` and `evidence.file`;
  `evidence.line` is optional but must be positive when present.
- `summary` must exactly match the check counts; a mismatch exits `2`.
- Checks are sorted by severity (error → warning → info), then `id`, then `subject`.

## Not in scope

The renderer does not parse buildfiles, inspect ELF files, or run QEMU. Those
belong to Agent A's analyzer. No QNX SDP is needed to render a saved report.
