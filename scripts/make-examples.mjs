#!/usr/bin/env node
// Regenerates the two committed example images. The ELF binaries are tiny
// synthetic fixtures; the buildfile and SLM syntax follow the QNX CTI project.
import { join } from "node:path";
import { makeImage } from "../test/helpers/image.mjs";

const root = join(process.cwd(), "examples");
makeImage(join(root, "broken-image"), { broken: true });
makeImage(join(root, "clean-image"), { broken: false });
console.log("wrote examples/broken-image and examples/clean-image");
