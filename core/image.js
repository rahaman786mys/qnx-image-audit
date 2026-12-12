import { readdirSync, readFileSync, statSync, lstatSync, readlinkSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { isElfMagic, parseElf } from "./elf.js";

const SKIP_DIRS = new Set([".git", "node_modules", ".cache", "dist"]);

function toPosix(path) {
  return path.split(sep).join("/");
}

export class ImageTree {
  constructor(root) {
    this.root = root;
    this.files = new Map();
    this.symlinks = new Map();
    this.elf = new Map();
    this.basename = new Map();
    this.scan();
  }

  scan() {
    const walk = (directory) => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const absolute = join(directory, entry.name);
        const relativePath = toPosix(relative(this.root, absolute));
        if (entry.isDirectory()) {
          walk(absolute);
        } else if (entry.isSymbolicLink()) {
          this.symlinks.set(relativePath, readlinkSync(absolute));
          this.indexBasename(relativePath);
        } else if (entry.isFile()) {
          this.files.set(relativePath, absolute);
          this.indexBasename(relativePath);
          this.indexElf(relativePath, absolute);
        }
      }
    };
    walk(this.root);
  }

  indexBasename(path) {
    const name = path.split("/").pop();
    if (!name) return;
    if (!this.basename.has(name)) this.basename.set(name, []);
    this.basename.get(name).push(path);
  }

  indexElf(relativePath, absolute) {
    let stat;
    try {
      stat = statSync(absolute);
    } catch {
      return;
    }
    if (stat.size < 4 || stat.size > 256 * 1024 * 1024) return;
    let header;
    try {
      header = readFileSync(absolute, { encoding: null }).subarray(0, 4);
    } catch {
      return;
    }
    if (!isElfMagic(header)) return;
    try {
      const parsed = parseElf(readFileSync(absolute));
      if (parsed.ok) this.elf.set(relativePath, parsed);
    } catch {
      // A truncated binary is reported by the image checks only if referenced.
    }
  }

  has(path) {
    return this.files.has(path) || this.symlinks.has(path);
  }

  read(path) {
    const absolute = this.files.get(path);
    return absolute ? readFileSync(absolute, "utf8") : null;
  }

  /** Resolve a QNX image path to a key in this tree. */
  resolve(path) {
    if (!path) return null;
    let value = path.trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    value = value.replace(/^__IFS_PATH__/, "/proc/boot");
    value = value.replace(/^\$QNX_TARGET\//, "");
    value = value.replace(/^\/+/, "");
    const parts = [];
    for (const part of value.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") parts.pop();
      else parts.push(part);
    }
    return parts.join("/");
  }

  findBuildfile(explicit) {
    if (explicit) return explicit;
    const candidates = [];
    for (const [path] of this.files) {
      if (path === "mkifs.build" || path.endsWith("/mkifs.build")) candidates.push(path);
    }
    if (candidates.length === 0) {
      for (const [path] of this.files) {
        if (path.endsWith(".build")) candidates.push(path);
      }
    }
    candidates.sort((a, b) => a.length - b.length || a.localeCompare(b));
    return candidates[0] ?? null;
  }

  findSlm(explicit) {
    if (explicit) return explicit;
    const candidates = ["proc/boot/slm.cfg", "system/etc/slm.cfg", "etc/slm.cfg", "slm.cfg"];
    for (const candidate of candidates) if (this.has(candidate)) return candidate;
    for (const [path] of this.files) if (path.endsWith("slm.cfg")) return path;
    return null;
  }

  hasElf(path) {
    return this.elf.has(path);
  }

  elfEntries() {
    return [...this.elf.entries()];
  }

  nameIndex() {
    return this.basename;
  }
}

export function loadImage(root, options = {}) {
  const stat = statSync(root);
  if (!stat.isDirectory()) throw new Error(`image root is not a directory: ${root}`);
  const tree = new ImageTree(root);
  const buildfile = tree.findBuildfile(options.buildfile);
  const slm = tree.findSlm(options.slm);
  return { tree, buildfile, slm };
}
