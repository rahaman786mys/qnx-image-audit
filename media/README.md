# Demo media

`demo-terminal.ps1` is the recorded demo script; `record-demo.ps1` opens a
Windows Terminal at a fixed position and records that region with ffmpeg.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File media/record-demo.ps1
```

The resulting `qnx-image-audit-demo.mp4` is intentionally gitignored. It is a
silent screen capture of the real commands and output; add narration or captions
before uploading to YouTube.

The commands shown are the shipped ones:

```
node bin/qnx-analyze --image examples/broken-image
node bin/qnx-analyze --image examples/clean-image
node bin/qnx-analyze --image examples/broken-image --json report.json
node cli-report/render.mjs report.json --summary-only
```
