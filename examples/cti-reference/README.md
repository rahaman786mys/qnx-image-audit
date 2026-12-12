# CTI reference snippets

Two small, unmodified snippets from the official QNX Custom Target Image project:

- `ifs_start.builtin` — `snippets/ifs_start.~30.builtin`
- `slm.network.xml` — `snippets/slm.~60.custom.network`

Upstream: https://gitlab.com/qnx/custom-target-image-builds/repo — Apache-2.0,
Copyright BlackBerry Limited. See the repository `NOTICE`.

They are used by `test/cti.test.mjs` to prove the parser handles real QNX `mkifs`
startup fragments and the real SLM XML component format, not only synthetic fixtures.
