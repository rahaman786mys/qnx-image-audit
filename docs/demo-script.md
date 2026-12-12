# Demo script — 2:40 target

Internal draft. Replace the analyzer command with A's exact deterministic command
once it lands; the renderer command is final.

| Time | Screen | Voice / caption |
|---|---|---|
| 0:00 | Title card: `qnx-image-audit` | “QNX images fail at boot for boring reasons: a missing library, a startup line in the wrong order, a binary that was never actually used.” |
| 0:10 | Slide/terminal showing a `mkifs.build` and an IFS tree | “`mkifs` builds the image, but it doesn't tell you whether every `DT_NEEDED` library is present or whether your startup order is sane.” |
| 0:25 | Terminal: run the analyzer | `bin/qnx-analyze --image sample-image --json analysis.json` |
| 0:40 | Terminal: render the report | `node cli-report/render.mjs analysis.json` |
| 0:50 | Highlight the report header and summary | “One command, a deterministic report: errors first, then warnings, then informational findings. Exit code 1 when anything needs attention.” |
| 1:05 | Highlight `missing-library libfoo.so` | “`app` links `libfoo.so`; it isn't in the image. That's a boot-time failure caught before the target.” |
| 1:20 | Highlight `startup-order devb-sdmmc` | “`devb-sdmmc` starts before `io-blk.so`; the buildfile line is in the evidence.” |
| 1:35 | Highlight `unused-library libbar.so` | “And this library is shipped but nothing links it — dead weight in a constrained image.” |
| 1:45 | Edit buildfile/add the missing lib; rerun analyzer | “Fix the buildfile, rebuild, rerun. Exit code 0, no findings.” |
| 2:00 | QNX/QEMU boot clip or still | “The same image boots on the QNX 8.0 target. This is a host-side tool; QNX SDP and QEMU are only needed to produce and validate the sample image.” |
| 2:15 | Diagram: mkifs → analyzer → report | “The interface is one JSON file and one exit code, so it drops into CI or a build script.” |
| 2:30 | Repo URL + licence | “Apache-2.0, reproducible sample image, one command.” |

Screens to capture:

1. analyzer invocation + JSON creation
2. renderer text output with all three severities
3. the fixed buildfile rerun with exit 0
4. QNX 8.0 target boot evidence

No background music with unclear rights; captions in English.
