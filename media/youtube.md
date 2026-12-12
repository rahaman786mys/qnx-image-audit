# YouTube upload sheet

**Title:** qnx-image-audit — catch a broken QNX 8.0 image before flashing

**Visibility:** Public

**Description:**

Static pre-flash audit for QNX 8.0 boot images. One host command checks the
mkifs buildfile, QNX ELF dependencies and the SLM boot graph, then prints
file:line evidence and a deterministic JSON report for CI.

- Broken example: 7 errors + 2 info, exit 1
- Clean example: 0 errors/warnings + 2 info, exit 0
- No QNX SDP, target or QEMU needed to run the audit
- Apache-2.0

Repo: https://github.com/rahaman786mys/qnx-image-audit
Codelab: https://github.com/rahaman786mys/qnx-image-audit/blob/main/docs/codelab.md

Chapters:
0:00 What fails at boot
0:03 Broken image audit
0:13 Clean image audit
0:19 JSON report + renderer
0:33 Repo and licence

**Tags:** QNX, QNX 8.0, embedded, static analysis, mkifs, ELF, SLM, CI, developer tools

No third-party music or trademarks. Captions are included in `media/demo.srt`;
burned-in captions are in the captioned MP4.
