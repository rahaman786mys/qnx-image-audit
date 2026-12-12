import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { loadImage } from "./image.js";
import { parseBuildfile, parseSlm } from "./mkifs.js";
import { runChecks } from "./checks.js";
import { humanReport, jsonReport, summaryLine } from "./report.js";

const VERSION = "0.1.0";

const USAGE = `qnx-image-audit ${VERSION}

Usage:
  qnx-analyze --image <dir> [options]

Options:
  --image <dir>        root of the QNX image tree (required)
  --buildfile <path>   mkifs buildfile (default: find mkifs.build)
  --slm <path>         SLM config (default: find slm.cfg)
  --target <arch>      expected target: x86_64, aarch64, arm, x86, riscv
  --json <path|->      write analysis JSON; '-' writes to stdout
  --pretty             pretty-print JSON
  --no-color           disable ANSI colour
  --version            print the version
  --help               print this help

Exit codes:
  0  no errors or warnings (info findings allowed)
  1  errors or warnings found
  2  usage or tool error

The JSON shape is frozen in CONTRACT.md: qnx-analysis/0.
`;

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--help" || item === "-h") options.help = true;
    else if (item === "--version") options.version = true;
    else if (item === "--pretty") options.pretty = true;
    else if (item === "--no-color") options.noColor = true;
    else if (item.startsWith("--")) {
      const key = item.slice(2);
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`missing value for ${item}`);
      }
      options[key] = value;
      index += 1;
    } else {
      throw new Error(`unexpected argument: ${item}`);
    }
  }
  return options;
}

function readTextFile(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.message}`);
  }
}

function resolveText(tree, path, label) {
  if (!path) return null;
  if (isAbsolute(path)) {
    return { path, text: readTextFile(path) };
  }
  const resolved = tree.resolve(path);
  const text = resolved ? tree.read(resolved) : null;
  if (text === null) throw new Error(`${label} not found in the image: ${path}`);
  return { path: resolved, text };
}

export async function run(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`qnx-analyze: ${error.message}`);
    console.error(USAGE);
    return 2;
  }

  if (options.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`qnx-image-audit ${VERSION}\n`);
    return 0;
  }
  if (!options.image) {
    console.error("qnx-analyze: --image is required");
    console.error(USAGE);
    return 2;
  }

  try {
    const { tree, buildfile: detectedBuildfile, slm: detectedSlm } = loadImage(options.image, {
      buildfile: options.buildfile,
      slm: options.slm,
    });

    if (!detectedBuildfile) {
      throw new Error("no mkifs buildfile found; pass --buildfile <path>");
    }

    const buildfileText = resolveText(tree, detectedBuildfile, "buildfile");
    const slmText = detectedSlm ? resolveText(tree, detectedSlm, "SLM config") : null;

    const buildfile = {
      path: buildfileText.path,
      parsed: parseBuildfile(buildfileText.text),
    };
    const slm = slmText
      ? {
          path: slmText.path,
          parsed: parseSlm(slmText.text),
        }
      : null;

    const analysis = runChecks({
      image: tree,
      buildfile,
      slm,
      target: options.target,
    });

    const hasJson = options.json !== undefined;
    if (hasJson && options.json === "-") {
      process.stdout.write(jsonReport(analysis, { pretty: Boolean(options.pretty) }));
    } else {
      if (hasJson) {
        writeFileSync(options.json, jsonReport(analysis, { pretty: Boolean(options.pretty) }));
      }
      const color = Boolean(process.stdout.isTTY) && !options.noColor && process.env.NO_COLOR !== "1";
      process.stdout.write(humanReport(analysis, { color }));
      if (hasJson) {
        process.stderr.write(`wrote ${options.json} — ${summaryLine(analysis)}\n`);
      }
    }

    return analysis.summary.errors > 0 || analysis.summary.warnings > 0 ? 1 : 0;
  } catch (error) {
    console.error(`qnx-analyze: ${error.message}`);
    return 2;
  }
}
