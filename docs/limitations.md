# Limitations

`qnx-image-audit` is a static pre-flash audit, not a boot proof.

- **No execution.** It never runs the image, QEMU, or a QNX target. Passing the audit means
  the checked invariants hold, not that the image boots.
- **Not a full `mkifs` implementation.** Unknown attributes or directives become
  `parser-warning` findings; they are not silently accepted.
- **SLM only when present.** Without an `slm.cfg`, the boot-graph checks are skipped.
- **`unused-library` is a heuristic.** Libraries loaded with `dlopen` or by a plugin path
  will be reported even though they are used at runtime.
- **Path resolution is literal.** Symlinks inside the image are recorded but not followed.
  A buildfile path that depends on a host-side staging step may need `--buildfile` and a
  staged tree.
- **Architecture inference.** Without `--target`, the majority ELF machine/class is used;
  pass `--target` when an image intentionally contains mixed binaries.
- **Synthetic examples.** The checked-in images are fixtures, not QNX binaries. Real QNX
  SDP output is supported, but not bundled.
- **No third-party audit.** The tool is a hackathon prototype; review it before relying on
  it in a release process.

What it does catch, with `file:line` evidence:

- a `DT_NEEDED` library that is absent from the image
- an ELF interpreter that is absent
- an ELF for the wrong machine/class
- a buildfile destination that is not in the image
- a `[type=link]` target that is absent
- a startup command or SLM command that is absent
- an undefined SLM dependency or an SLM dependency cycle
- duplicate buildfile destinations
