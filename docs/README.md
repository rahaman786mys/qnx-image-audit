# qnx-report — independent JSON validator

`cli-report/render.mjs` is the independent consumer of the frozen
`qnx-analysis/0` contract. It proves the analyzer's JSON is usable by a separate
implementation and gives CI a cheap summary renderer.

**The product UX is one command:** `node bin/qnx-analyze --image <dir>`. The
analyzer already prints the human report. This renderer is optional.

## Usage

```bash
# Validate and summarize a saved analyzer report
node cli-report/render.mjs analysis.json --summary-only

# Normalized JSON, sorted by severity/id/subject
node cli-report/render.mjs analysis.json --format json

# Full text rendering (useful for tests or a saved report)
node cli-report/render.mjs analysis.json
```

Exit codes:

| Code | Meaning |
|---|---|
| `0` | Report is valid, no errors/warnings (infos allowed) |
| `1` | Report is valid, errors/warnings present |
| `2` | Invalid/unreadable report, schema mismatch, or output write error |

Diagnostics always go to stderr. The renderer mirrors the analyzer's
`0`/`1`/`2` convention.

## Output

Text mode groups checks by severity (`ERRORS`, `WARNINGS`, `INFO`) and prints the
subject, message and evidence location:

```text
QNX image audit · examples/broken-image (x86_64)
buildfile mkifs.build · qnx-image-audit 0.1.0
7 errors · 0 warnings · 2 infos

ERRORS
  missing-library  libmissing.so
    proc/boot/app needs libmissing.so, but it is not in the image
    evidence: proc/boot/app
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
