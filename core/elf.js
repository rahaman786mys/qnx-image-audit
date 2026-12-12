// ELF reader for QNX 8.0 images.
//
// QNX binaries are standard ELF (32/64-bit, either endianness). We only need
// the identity, the interpreter, and the dynamic string table to answer the
// questions a boot image audit asks: what does this binary need, what is its
// SONAME, and which loader does it expect?

const PT_LOAD = 1;
const PT_DYNAMIC = 2;
const PT_INTERP = 3;
const DT_NULL = 0;
const DT_NEEDED = 1;
const DT_STRTAB = 5;
const DT_STRSZ = 10;
const DT_SONAME = 14;
const DT_RPATH = 15;
const DT_RUNPATH = 29;

export const MACHINES = {
  3: "x86",
  8: "mips",
  20: "ppc",
  21: "ppc64",
  40: "arm",
  62: "x86_64",
  183: "aarch64",
  243: "riscv",
};

export const MACHINE_IDS = Object.fromEntries(
  Object.entries(MACHINES).map(([id, name]) => [name, Number(id)]),
);

function bad(error) {
  return { ok: false, error };
}

function cstring(buffer, offset, limit = buffer.length) {
  if (offset < 0 || offset >= buffer.length) return null;
  let end = offset;
  while (end < buffer.length && end < limit && buffer[end] !== 0) end += 1;
  if (end >= buffer.length) return null;
  return buffer.toString("utf8", offset, end);
}

/**
 * Parse an ELF image from a Buffer.
 * @param {Buffer} buffer
 * @returns {object} parsed identity or { ok: false, error }
 */
export function parseElf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 52) {
    return bad("too small to be an ELF file");
  }
  if (buffer[0] !== 0x7f || buffer[1] !== 0x45 || buffer[2] !== 0x4c || buffer[3] !== 0x46) {
    return bad("not an ELF file");
  }

  const elfClass = buffer[4];
  const data = buffer[5];
  if (elfClass !== 1 && elfClass !== 2) return bad(`unsupported ELF class ${elfClass}`);
  if (data !== 1 && data !== 2) return bad(`unsupported ELF data encoding ${data}`);

  const is64 = elfClass === 2;
  const le = data === 1;
  const u16 = (offset) => (le ? buffer.readUInt16LE(offset) : buffer.readUInt16BE(offset));
  const u32 = (offset) => (le ? buffer.readUInt32LE(offset) : buffer.readUInt32BE(offset));
  const u64 = (offset) => {
    const value = le ? buffer.readBigUInt64LE(offset) : buffer.readBigUInt64BE(offset);
    return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;
  };

  const type = u16(16);
  const machine = u16(18);
  const headerSize = is64 ? 64 : 52;
  if (buffer.length < headerSize) return bad("truncated ELF header");

  const phoff = is64 ? u64(32) : u32(28);
  const phentsize = u16(is64 ? 54 : 42);
  const phnum = u16(is64 ? 56 : 44);
  if (phoff === null || phentsize === 0 || phoff + phentsize * phnum > buffer.length) {
    return bad("invalid program header table");
  }

  const segments = [];
  const dynamicSegments = [];
  let interp = null;

  for (let index = 0; index < phnum; index += 1) {
    const base = phoff + index * phentsize;
    if (base + phentsize > buffer.length) return bad("truncated program header");

    const pType = u32(base);
    const pOffset = is64 ? u64(base + 8) : u32(base + 4);
    const pVaddr = is64 ? u64(base + 16) : u32(base + 8);
    const pFilesz = is64 ? u64(base + 32) : u32(base + 16);
    if (pOffset === null || pVaddr === null || pFilesz === null) return bad("program header out of range");

    if (pType === PT_LOAD) {
      segments.push({ offset: pOffset, vaddr: pVaddr, size: pFilesz });
    } else if (pType === PT_DYNAMIC) {
      dynamicSegments.push({ offset: pOffset, size: pFilesz });
    } else if (pType === PT_INTERP) {
      interp = cstring(buffer, pOffset, pOffset + pFilesz);
    }
  }

  const needed = [];
  let soname = null;
  let rpath = null;
  let runpath = null;

  for (const dynamic of dynamicSegments) {
    const entrySize = is64 ? 16 : 8;
    if (dynamic.offset + dynamic.size > buffer.length) return bad("dynamic segment out of range");

    let strtab = null;
    let strsz = 0;
    const entries = [];

    for (let offset = dynamic.offset; offset + entrySize <= dynamic.offset + dynamic.size; offset += entrySize) {
      const tag = is64 ? Number(buffer.readBigInt64LE(offset)) : buffer.readInt32LE(offset);
      const value = is64 ? u64(offset + 8) : u32(offset + 4);
      if (tag === DT_NULL) break;
      if (value === null) continue;
      entries.push({ tag, value });
      if (tag === DT_STRTAB) strtab = value;
      if (tag === DT_STRSZ) strsz = value;
    }

    if (strtab === null) continue;
    const strOffset = vaddrToOffset(segments, strtab) ?? (strtab < buffer.length ? strtab : null);
    if (strOffset === null) return bad("cannot map dynamic string table");

    for (const { tag, value } of entries) {
      if (tag !== DT_NEEDED && tag !== DT_SONAME && tag !== DT_RPATH && tag !== DT_RUNPATH) continue;
      const name = cstring(buffer, strOffset + value, strOffset + Math.max(strsz, value + 1));
      if (name === null) continue;
      if (tag === DT_NEEDED) needed.push(name);
      else if (tag === DT_SONAME) soname = name;
      else if (tag === DT_RPATH) rpath = name;
      else runpath = name;
    }
  }

  return {
    ok: true,
    class: is64 ? 64 : 32,
    endian: le ? "little" : "big",
    type,
    machine,
    machineName: MACHINES[machine] ?? `machine-${machine}`,
    interp,
    needed: [...new Set(needed)].sort(),
    soname,
    rpath,
    runpath,
  };
}

function vaddrToOffset(segments, vaddr) {
  for (const segment of segments) {
    if (vaddr >= segment.vaddr && vaddr < segment.vaddr + segment.size) {
      return segment.offset + (vaddr - segment.vaddr);
    }
  }
  return null;
}

export function isElfMagic(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  );
}
