# Demo script — 2:40 target

Internal draft. The analyzer commands are the frozen interface; exact report text
comes from A's implementation. Do not record until the broken/clean images exist.

| Time | Screen | Voice / caption |
|---|---|---|
| 0:00 | Title card: `qnx-image-audit` | “QNX images fail at boot for boring reasons: a missing library, an SLM graph that can never start, a binary for the wrong architecture.” |
| 0:10 | Split screen: `mkifs.build` + IFS tree | “`mkifs` builds the image, but it doesn't tell you whether every `DT_NEEDED` library is present or whether the SLM boot graph can resolve.” |
| 0:25 | Terminal: one command on the broken image | `node bin/qnx-analyze --image examples/broken-image` |
| 0:40 | Report on screen (7 errors + 2 info) | “One command. Errors first, then warnings, then informational findings, each with a buildfile or binary path and line.” |
| 0:55 | Highlight the missing-library error | “A binary needs a shared library that isn't in the image. That is a boot failure caught before flashing.” |
| 1:10 | Highlight the SLM cycle error | “Two components depend on each other. No component order can satisfy that, and the evidence points at the exact SLM lines.” |
| 1:25 | Highlight the unused-library info | “This library is shipped but nothing links it — dead weight in a constrained image.” |
| 1:40 | Edit the buildfile; rerun on the fixed image | `node bin/qnx-analyze --image examples/clean-image` |
| 1:55 | Exit 0 with 2 info | “Fix the buildfile, rebuild, rerun. Clean exit: no errors or warnings, two informational unused-library findings remain.” |
| 2:10 | JSON for CI | `node bin/qnx-analyze --image examples/broken-image --json report.json` |
| 2:25 | Diagram: mkifs + ELF → analyzer → text/JSON | “The JSON contract and exit code drop into CI; the independent renderer validates the same report.” |
| 2:35 | Repo URL + Apache-2.0 | “Apache-2.0. One host-side command for QNX 8.0 images.” |

Screens to capture:

1. broken-image invocation and human report
2. the three severity groups with evidence
3. clean-image rerun with exit 0
4. JSON mode + `cli-report/render.mjs report.json --summary-only`
5. Optional: a real QNX SDP image tree, if the owner has one; never claim a boot

No background music with unclear rights; captions in English.
