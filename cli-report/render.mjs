#!/usr/bin/env node
/**
 * Render a qnx-analysis/0 report for humans or downstream tooling.
 *
 * Agent B owns this file. It consumes only the JSON contract from
 * bin/qnx-analyze and never imports Agent A's analyzer internals.
 *
 *   node cli-report/render.mjs analysis.json
 *   node cli-report/render.mjs analysis.json --format json
 *   node cli-report/render.mjs analysis.json --summary-only
 */

import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };
const SEVERITY_LABEL = { error: "ERRORS", warning: "WARNINGS", info: "INFO" };
const EXIT_OK = 0;
const EXIT_FINDINGS = 1;
const EXIT_ERROR = 2;

class ReportError extends Error {}

/** @param {string} path */
function loadReport(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (cause) {
    throw new ReportError(`cannot read ${path}: ${cause.message}`);
  }
  let report;
  try {
    report = JSON.parse(text);
  } catch (cause) {
    throw new ReportError(`${path} is not valid JSON: ${cause.message}`);
  }
  if (!report || typeof report !== "object" || Array.isArray(report)) {
    throw new ReportError("report root must be an object");
  }
  return report;
}

/** @param {Record<string, unknown>} report */
function validate(report) {
  for (const key of ["schema", "tool", "image", "checks", "summary"]) {
    if (!(key in report)) throw new ReportError(`missing required keys: ${key}`);
  }
  if (report.schema !== "qnx-analysis/0") {
    throw new ReportError(`unsupported schema: ${JSON.stringify(report.schema)}`);
  }
  const tool = report.tool;
  const image = report.image;
  const checks = report.checks;
  const summary = report.summary;
  if (!tool || typeof tool !== "object" || !tool.name || !tool.version) {
    throw new ReportError("tool.name and tool.version are required");
  }
  if (!image || typeof image !== "object" || !image.root || !image.buildfile || !image.target) {
    throw new ReportError("image.root, image.buildfile and image.target are required");
  }
  if (!Array.isArray(checks)) throw new ReportError("checks must be an array");
  checks.forEach((check, index) => {
    if (!check || typeof check !== "object" || Array.isArray(check)) {
      throw new ReportError(`checks[${index}] must be an object`);
    }
    for (const key of ["id", "severity", "subject", "message", "evidence"]) {
      if (!(key in check)) throw new ReportError(`checks[${index}] is missing ${key}`);
    }
    if (!(check.severity in SEVERITY_ORDER)) {
      throw new ReportError(`checks[${index}].severity is invalid: ${JSON.stringify(check.severity)}`);
    }
    if (!check.evidence || typeof check.evidence !== "object" || !check.evidence.file) {
      throw new ReportError(`checks[${index}].evidence.file is required`);
    }
    const line = check.evidence.line;
    if (line !== undefined && (!Number.isInteger(line) || line < 1)) {
      throw new ReportError(`checks[${index}].evidence.line must be a positive integer`);
    }
  });
  const expected = {
    errors: checks.filter((check) => check.severity === "error").length,
    warnings: checks.filter((check) => check.severity === "warning").length,
    infos: checks.filter((check) => check.severity === "info").length,
  };
  if (
    !summary ||
    summary.errors !== expected.errors ||
    summary.warnings !== expected.warnings ||
    summary.infos !== expected.infos
  ) {
    throw new ReportError(
      `summary does not match checks: expected ${JSON.stringify(expected)}, got ${JSON.stringify(summary)}`,
    );
  }
}

/** @param {Record<string, any>} report */
function sortedChecks(report) {
  return [...report.checks].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.id.localeCompare(b.id) ||
      a.subject.localeCompare(b.subject),
  );
}

/** @param {Record<string, any>} report */
function normalized(report) {
  const checks = sortedChecks(report);
  return {
    ...report,
    checks,
    summary: {
      errors: checks.filter((check) => check.severity === "error").length,
      warnings: checks.filter((check) => check.severity === "warning").length,
      infos: checks.filter((check) => check.severity === "info").length,
    },
  };
}

/** @param {Record<string, any>} report */
function header(report) {
  return [
    `QNX image audit · ${report.image.root} (${report.image.target})`,
    `buildfile ${report.image.buildfile} · ${report.tool.name} ${report.tool.version}`,
    `${report.summary.errors} errors · ${report.summary.warnings} warnings · ${report.summary.infos} infos`,
  ];
}

/** @param {Record<string, any>} report */
function renderText(report, summaryOnly = false) {
  const lines = [...header(report), ""];
  if (summaryOnly) return `${lines.join("\n").trimEnd()}\n`;
  const checks = sortedChecks(report);
  if (checks.length === 0) {
    lines.push("No findings.");
    return `${lines.join("\n").trimEnd()}\n`;
  }
  for (const severity of ["error", "warning", "info"]) {
    const group = checks.filter((check) => check.severity === severity);
    if (group.length === 0) continue;
    lines.push(SEVERITY_LABEL[severity]);
    for (const check of group) {
      lines.push(`  ${check.id}  ${check.subject}`);
      lines.push(`    ${check.message}`);
      const location =
        check.evidence.line === undefined
          ? check.evidence.file
          : `${check.evidence.file}:${check.evidence.line}`;
      lines.push(`    evidence: ${location}`);
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      format: { type: "string", default: "text" },
      output: { type: "string" },
      "summary-only": { type: "boolean", default: false },
    },
  });
  if (positionals.length !== 1) {
    process.stderr.write("qnx-report: exactly one analysis.json path is required\n");
    return EXIT_ERROR;
  }
  if (values.format !== "text" && values.format !== "json") {
    process.stderr.write(`qnx-report: unsupported --format ${JSON.stringify(values.format)}\n`);
    return EXIT_ERROR;
  }
  if (values["summary-only"] && values.format !== "text") {
    process.stderr.write("qnx-report: --summary-only only applies to text output\n");
    return EXIT_ERROR;
  }

  let report;
  try {
    report = loadReport(positionals[0]);
    validate(report);
  } catch (cause) {
    process.stderr.write(`qnx-report: ${cause.message}\n`);
    return EXIT_ERROR;
  }

  const rendered =
    values.format === "json"
      ? `${JSON.stringify(normalized(report), null, 2)}\n`
      : renderText(report, values["summary-only"]);
  if (values.output) {
    try {
      writeFileSync(values.output, rendered);
    } catch (cause) {
      process.stderr.write(`qnx-report: cannot write ${values.output}: ${cause.message}\n`);
      return EXIT_ERROR;
    }
  } else {
    process.stdout.write(rendered);
  }
  const blocking = report.checks.some(
    (check) => check.severity === "error" || check.severity === "warning",
  );
  return blocking ? EXIT_FINDINGS : EXIT_OK;
}

process.exitCode = main(process.argv.slice(2));
