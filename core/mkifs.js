// Parser for QNX mkifs buildfiles.
//
// The buildfile grammar is line oriented: an optional [attribute...] prefix,
// then a destination path, then an optional "= source". A source may be an
// inline block:  dest={ ... }. Scripts use the +script flag. The real build
// runs this file through a C preprocessor, so #if/#else/#endif are handled
// here with an explicit --define set.
//
// The parser is deliberately tolerant: an unknown construct becomes a warning
// instead of a crash, because the audit must still report useful findings for
// an image whose buildfile uses a newer directive.

const SCRIPT_BUILTINS = new Set([
  "cd",
  "chmod",
  "chown",
  "echo",
  "exec",
  "export",
  "if",
  "then",
  "else",
  "elif",
  "fi",
  "for",
  "while",
  "until",
  "do",
  "done",
  "case",
  "esac",
  "set",
  "shift",
  "test",
  "true",
  "false",
  "waitfor",
  "Slog",
  "Slogf",
  "Slogb",
  "procmgr_symlink",
  "on",
  "off",
]);

function splitLogicalLines(text) {
  const raw = text.split(/\r?\n/);
  const lines = [];
  let current = "";
  let start = 1;
  for (let index = 0; index < raw.length; index += 1) {
    const line = raw[index];
    if (current === "") start = index + 1;
    if (line.endsWith("\\")) {
      current += line.slice(0, -1) + " ";
      continue;
    }
    current += line;
    lines.push({ text: current, line: start });
    current = "";
  }
  if (current !== "") lines.push({ text: current, line: start });
  return lines;
}

function stripComment(text) {
  const index = text.indexOf("#");
  return index === -1 ? text : text.slice(0, index);
}

function parseAttributes(text) {
  const attrs = {};
  const flags = [];
  let rest = text;
  const match = rest.match(/^\s*\[([^\]]*)\]\s*/);
  while (match) {
    for (const token of splitTokens(match[1])) {
      if (token.startsWith("+")) {
        flags.push(token);
        continue;
      }
      const eq = token.indexOf("=");
      if (eq === -1) attrs[token] = true;
      else attrs[token.slice(0, eq)] = token.slice(eq + 1);
    }
    rest = rest.slice(match[0].length);
    const next = rest.match(/^\s*\[([^\]]*)\]\s*/);
    if (!next) break;
    // handle a second bracket without recursion
    for (const token of splitTokens(next[1])) {
      if (token.startsWith("+")) flags.push(token);
      else {
        const eq = token.indexOf("=");
        if (eq === -1) attrs[token] = true;
        else attrs[token.slice(0, eq)] = token.slice(eq + 1);
      }
    }
    rest = rest.slice(next[0].length);
  }
  return { attrs, flags, rest };
}

function splitTokens(text) {
  const tokens = [];
  let current = "";
  let quote = null;
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) tokens.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current) tokens.push(current);
  return tokens;
}

function splitAssignment(text) {
  let depth = 0;
  let quote = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") depth = Math.max(0, depth - 1);
    else if (char === "=" && depth === 0) {
      return { dest: text.slice(0, index).trim(), source: text.slice(index + 1).trim() };
    }
  }
  return { dest: text.trim(), source: null };
}

function stripQuotes(value) {
  if (value === null || value === undefined) return value;
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function tokenizeExpression(expression) {
  const tokens = [];
  let index = 0;
  while (index < expression.length) {
    const char = expression[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === "(" || char === ")" || char === "!") {
      tokens.push(char);
      index += 1;
      continue;
    }
    if (char === "&" && expression[index + 1] === "&") {
      tokens.push("&&");
      index += 2;
      continue;
    }
    if (char === "|" && expression[index + 1] === "|") {
      tokens.push("||");
      index += 2;
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      let end = index + 1;
      while (end < expression.length && /[A-Za-z0-9_]/.test(expression[end])) end += 1;
      tokens.push({ identifier: expression.slice(index, end) });
      index = end;
      continue;
    }
    if (/[0-9]/.test(char)) {
      let end = index + 1;
      while (end < expression.length && /[0-9]/.test(expression[end])) end += 1;
      tokens.push({ number: Number(expression.slice(index, end)) });
      index = end;
      continue;
    }
    index += 1;
  }
  return tokens;
}

function evaluateExpression(expression, defines) {
  const tokens = tokenizeExpression(expression);
  let position = 0;

  const peek = () => tokens[position];
  const consume = () => tokens[position++];
  const isDefined = (name) => defines.has(name);

  function parsePrimary() {
    const token = consume();
    if (!token) return false;
    if (token === "(") {
      const value = parseOr();
      if (peek() === ")") consume();
      return value;
    }
    if (token === "!") return !parsePrimary();
    if (token && token.identifier) {
      if (token.identifier === "defined") {
        let name = null;
        if (peek() === "(") {
          consume();
          const inner = consume();
          if (inner && inner.identifier) name = inner.identifier;
          if (peek() === ")") consume();
        } else {
          const inner = consume();
          if (inner && inner.identifier) name = inner.identifier;
        }
        return name ? isDefined(name) : false;
      }
      return isDefined(token.identifier);
    }
    if (token && typeof token.number === "number") return token.number !== 0;
    return false;
  }

  function parseAnd() {
    let value = parsePrimary();
    while (peek() === "&&") {
      consume();
      const right = parsePrimary();
      value = value && right;
    }
    return value;
  }

  function parseOr() {
    let value = parseAnd();
    while (peek() === "||") {
      consume();
      const right = parseAnd();
      value = value || right;
    }
    return value;
  }

  try {
    return Boolean(parseOr());
  } catch {
    return false;
  }
}

export function parseScript(text) {
  const commands = [];
  const warnings = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index].trim();
    if (!line || line.startsWith("#")) continue;
    line = stripComment(line).trim();
    if (!line) continue;

    if (/^(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*=/.test(line)) continue;
    if (/^(?:if|then|else|elif|fi|for|while|until|do|done|case|esac)\b/.test(line)) continue;
    if (/^procmgr_symlink\b/.test(line)) continue;
    if (/^waitfor\b/.test(line)) continue;

    let command = line.replace(/&+\s*$/, "").trim();
    if (command.startsWith("exec ")) command = command.slice(5).trim();
    const first = command.split(/\s+/)[0];
    if (!first) continue;

    const path = first
      .replace(/^__IFS_PATH__/, "/proc/boot")
      .replace(/^["']|["']$/g, "");
    if (!path.startsWith("/")) {
      if (SCRIPT_BUILTINS.has(path)) continue;
      warnings.push({ line: index + 1, message: `script command is not an absolute path: ${path}` });
      continue;
    }
    if (path.includes("$")) {
      warnings.push({ line: index + 1, message: `unresolved variable in script command: ${path}` });
      continue;
    }
    commands.push({ path, line: index + 1, text: command });
  }
  return { commands, warnings };
}

/**
 * Parse a buildfile.
 * @param {string} text
 * @param {{defines?: Iterable<string>}} [options]
 */
export function parseBuildfile(text, options = {}) {
  const defines = new Set(options.defines ?? []);
  const entries = [];
  const scripts = [];
  const warnings = [];
  const lines = splitLogicalLines(text);

  // Preprocessor state. Each frame remembers whether an ancestor is active.
  const stack = [];
  let active = true;

  let block = null;

  const finishEntry = (entry) => {
    if (!entry) return;
    if (entry.source !== null && entry.source.startsWith("{")) {
      entry.inline = entry.source.slice(1);
      entry.source = null;
    }
    entries.push(entry);
    if (entry.kind === "script") {
      const parsed = parseScript(entry.inline ?? "");
      scripts.push({ name: entry.dest, line: entry.line, inline: entry.inline ?? "", ...parsed });
    }
  };

  for (const { text: logical, line } of lines) {
    if (block) {
      if (logical.trimStart().startsWith("}")) {
        block.lines.push(logical.slice(logical.indexOf("}") + 1));
        finishEntry({
          ...block.entry,
          inline: block.lines.join("\n"),
          source: null,
        });
        block = null;
      } else {
        block.lines.push(logical);
      }
      continue;
    }

    const trimmed = logical.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("#")) {
      if (trimmed.startsWith("#if")) {
        const expression = trimmed.replace(/^#if\s*/, "");
        const value = evaluateExpression(expression, defines);
        stack.push({ parent: active, taken: value });
        active = active && value;
        continue;
      }
      if (trimmed.startsWith("#ifdef")) {
        const name = trimmed.replace(/^#ifdef\s*/, "").trim();
        const value = defines.has(name);
        stack.push({ parent: active, taken: value });
        active = active && value;
        continue;
      }
      if (trimmed.startsWith("#ifndef")) {
        const name = trimmed.replace(/^#ifndef\s*/, "").trim();
        const value = !defines.has(name);
        stack.push({ parent: active, taken: value });
        active = active && value;
        continue;
      }
      if (trimmed.startsWith("#elif")) {
        const frame = stack[stack.length - 1];
        if (!frame) {
          warnings.push({ line, message: "#elif without #if" });
          continue;
        }
        const value = !frame.taken && evaluateExpression(trimmed.replace(/^#elif\s*/, ""), defines);
        frame.taken = frame.taken || value;
        active = frame.parent && value;
        continue;
      }
      if (trimmed.startsWith("#else")) {
        const frame = stack[stack.length - 1];
        if (!frame) {
          warnings.push({ line, message: "#else without #if" });
          continue;
        }
        const value = !frame.taken;
        frame.taken = true;
        active = frame.parent && value;
        continue;
      }
      if (trimmed.startsWith("#endif")) {
        const frame = stack.pop();
        if (!frame) warnings.push({ line, message: "#endif without #if" });
        else active = frame.parent;
        continue;
      }
      if (trimmed.startsWith("#define")) {
        const name = trimmed.replace(/^#define\s+/, "").split(/\s+/)[0];
        if (name) defines.add(name);
        continue;
      }
      if (trimmed.startsWith("#include")) {
        warnings.push({ line, message: "#include is not supported; included file was not parsed" });
        continue;
      }
      // ordinary buildfile comment
      continue;
    }

    if (!active) continue;

    const { attrs, flags, rest } = parseAttributes(trimmed);
    if (!rest) {
      warnings.push({ line, message: "attribute line with no path" });
      continue;
    }

    const { dest, source } = splitAssignment(rest);
    if (!dest) {
      warnings.push({ line, message: "entry with no destination path" });
      continue;
    }

    let kind = "module";
    if (attrs.type === "link") kind = "link";
    else if (flags.includes("+script")) kind = "script";
    else if (attrs.type === "file" || (source && source.startsWith("{"))) kind = "file";

    const entry = {
      kind,
      dest: stripQuotes(dest),
      source: source === null ? null : stripQuotes(source),
      attrs,
      flags,
      line,
      inline: null,
    };

    if (source && source.startsWith("{") && !source.includes("}")) {
      block = { entry, lines: [source.slice(1)] };
      continue;
    }
    if (source && source.startsWith("{") && source.includes("}")) {
      entry.inline = source.slice(1, source.lastIndexOf("}"));
      entry.source = null;
    }
    finishEntry(entry);
  }

  if (block) {
    warnings.push({ line: block.entry.line, message: "unterminated inline block" });
    finishEntry({ ...block.entry, inline: block.lines.join("\n"), source: null });
  }
  if (stack.length > 0) warnings.push({ line: lines.length, message: "unterminated #if block" });

  return { entries, scripts, warnings, defines: [...defines] };
}

/**
 * Parse a QNX SLM configuration (XML components).
 * @param {string} text
 */
export function parseSlm(text) {
  const components = [];
  const warnings = [];
  const lines = text.split(/\r?\n/);
  const lineAt = (index) => text.slice(0, index).split(/\r?\n/).length;

  const componentPattern = /<SLM:component\b([^>]*)>([\s\S]*?)<\/SLM:component>/g;
  for (const match of text.matchAll(componentPattern)) {
    const attrs = match[1];
    const body = match[2];
    const nameMatch = attrs.match(/\bname="([^"]+)"/);
    if (!nameMatch) {
      warnings.push({ line: lineAt(match.index ?? 0), message: "SLM component without a name" });
      continue;
    }
    const name = nameMatch[1];
    const depends = [];
    for (const dep of body.matchAll(/<SLM:depend\b[^>]*>([^<]+)<\/SLM:depend>/g)) {
      depends.push(dep[1].trim());
    }
    let command = null;
    const commandMatch = body.match(/<SLM:command\b([^>]*)>([\s\S]*?)<\/SLM:command>/);
    if (commandMatch) {
      if (!/launch="builtin"/.test(commandMatch[1])) {
        command = commandMatch[2].trim().split(/\s+/)[0] ?? null;
      }
    }
    components.push({ name, depends, command, line: lineAt(match.index ?? 0) });
  }

  if (components.length === 0 && text.includes("SLM:component")) {
    warnings.push({ line: 1, message: "SLM file contains components but none could be parsed" });
  }
  return { components, warnings };
}
