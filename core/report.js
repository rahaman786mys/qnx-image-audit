const COLORS = {
  reset: "\u001b[0m",
  bold: "\u001b[1m",
  dim: "\u001b[2m",
  red: "\u001b[31m",
  yellow: "\u001b[33m",
  cyan: "\u001b[36m",
  green: "\u001b[32m",
};

const SEVERITY_LABEL = { error: "ERROR", warning: "WARNING", info: "INFO" };
const SEVERITY_COLOR = { error: "red", warning: "yellow", info: "cyan" };

function paint(text, color, enabled) {
  if (!enabled) return text;
  return `${COLORS[color]}${text}${COLORS.reset}`;
}

export function summaryLine(analysis) {
  const { errors, warnings, infos } = analysis.summary;
  const parts = [];
  if (errors) parts.push(`${errors} error${errors === 1 ? "" : "s"}`);
  if (warnings) parts.push(`${warnings} warning${warnings === 1 ? "" : "s"}`);
  if (infos) parts.push(`${infos} info`);
  return parts.length === 0 ? "no findings" : parts.join(", ");
}

export function humanReport(analysis, { color = false } = {}) {
  const lines = [];
  lines.push(paint(`qnx-image-audit ${analysis.tool.version}`, "bold", color));
  lines.push(`${paint("image:", "dim", color)} ${analysis.image.root || "(unknown)"}`);
  lines.push(`${paint("buildfile:", "dim", color)} ${analysis.image.buildfile || "(none)"}`);
  lines.push(`${paint("target:", "dim", color)} ${analysis.image.target || "(auto)"}`);
  lines.push("");

  if (analysis.checks.length === 0) {
    lines.push(paint("No findings.", "green", color));
    return `${lines.join("\n")}\n`;
  }

  for (const severity of ["error", "warning", "info"]) {
    const group = analysis.checks.filter((check) => check.severity === severity);
    if (group.length === 0) continue;
    const label = `${SEVERITY_LABEL[severity]}S (${group.length})`;
    lines.push(paint(label, SEVERITY_COLOR[severity], color));
    for (const check of group) {
      lines.push(`  ${check.id}  ${check.subject}`);
      lines.push(`    ${check.message}`);
      if (check.evidence?.file) {
        const location = check.evidence.line
          ? `${check.evidence.file}:${check.evidence.line}`
          : check.evidence.file;
        lines.push(`    ${paint(`at ${location}`, "dim", color)}`);
      }
    }
    lines.push("");
  }

  lines.push(
    `${paint(summaryLine(analysis), analysis.summary.errors ? "red" : analysis.summary.warnings ? "yellow" : "green", color)}`,
  );
  return `${lines.join("\n")}\n`;
}

export function jsonReport(analysis, { pretty = false } = {}) {
  return `${JSON.stringify(analysis, null, pretty ? 2 : 0)}\n`;
}
