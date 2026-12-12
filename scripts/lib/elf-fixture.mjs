// Build a tiny ELF64 file for tests and examples.
// Layout: ehdr (64) + 3 phdrs (168) + interp (0x100) + dynstr (0x200) + dynamic (0x300).

const PT_LOAD = 1;
const PT_DYNAMIC = 2;
const PT_INTERP = 3;
const DT_NULL = 0;
const DT_NEEDED = 1;
const DT_STRTAB = 5;
const DT_STRSZ = 10;
const DT_SONAME = 14;

export function buildElf({
  machine = 62,
  needed = [],
  soname = null,
  interp = "/proc/boot/ldqnx-64.so.2",
  type = 3,
} = {}) {
  const INTERP_OFF = 0x100;
  const STR_OFF = 0x200;
  const DYN_OFF = 0x300;
  const SIZE = 0x400;

  const strings = [Buffer.from([0])];
  const offsets = new Map();
  let stringLength = 1;
  const addString = (value) => {
    if (offsets.has(value)) return offsets.get(value);
    const buffer = Buffer.from(`${value}\0`, "utf8");
    offsets.set(value, stringLength);
    strings.push(buffer);
    stringLength += buffer.length;
    return offsets.get(value);
  };

  const neededOffsets = needed.map((name) => addString(name));
  const sonameOffset = soname ? addString(soname) : null;
  const dynstr = Buffer.concat(strings);

  const dynamic = [];
  for (const offset of neededOffsets) dynamic.push([DT_NEEDED, offset]);
  if (sonameOffset !== null) dynamic.push([DT_SONAME, sonameOffset]);
  dynamic.push([DT_STRTAB, STR_OFF]);
  dynamic.push([DT_STRSZ, dynstr.length]);
  dynamic.push([DT_NULL, 0]);

  const buffer = Buffer.alloc(SIZE);
  // e_ident
  buffer[0] = 0x7f;
  buffer[1] = 0x45;
  buffer[2] = 0x4c;
  buffer[3] = 0x46;
  buffer[4] = 2; // 64-bit
  buffer[5] = 1; // little endian
  buffer[6] = 1; // version
  // e_type, e_machine, e_version
  buffer.writeUInt16LE(type, 16);
  buffer.writeUInt16LE(machine, 18);
  buffer.writeUInt32LE(1, 20);
  // e_entry = 0, e_phoff = 64, e_shoff = 0
  buffer.writeBigUInt64LE(0n, 24);
  buffer.writeBigUInt64LE(64n, 32);
  buffer.writeBigUInt64LE(0n, 40);
  // e_flags, e_ehsize, e_phentsize, e_phnum, e_shentsize, e_shnum, e_shstrndx
  buffer.writeUInt32LE(0, 48);
  buffer.writeUInt16LE(64, 52);
  buffer.writeUInt16LE(56, 54);
  buffer.writeUInt16LE(3, 56);
  buffer.writeUInt16LE(0, 58);
  buffer.writeUInt16LE(0, 60);
  buffer.writeUInt16LE(0, 62);

  const writePhdr = (index, pType, pOffset, pVaddr, pFilesz, pFlags) => {
    const base = 64 + index * 56;
    buffer.writeUInt32LE(pType, base);
    buffer.writeUInt32LE(pFlags, base + 4);
    buffer.writeBigUInt64LE(BigInt(pOffset), base + 8);
    buffer.writeBigUInt64LE(BigInt(pVaddr), base + 16);
    buffer.writeBigUInt64LE(BigInt(pVaddr), base + 24);
    buffer.writeBigUInt64LE(BigInt(pFilesz), base + 32);
    buffer.writeBigUInt64LE(BigInt(pFilesz), base + 40);
    buffer.writeBigUInt64LE(0x1000n, base + 48);
  };

  writePhdr(0, PT_LOAD, 0, 0, SIZE, 5);
  writePhdr(1, PT_INTERP, INTERP_OFF, INTERP_OFF, interp.length + 1, 4);
  writePhdr(2, PT_DYNAMIC, DYN_OFF, DYN_OFF, dynamic.length * 16, 6);

  buffer.write(`${interp}\0`, INTERP_OFF, "utf8");
  dynstr.copy(buffer, STR_OFF);
  dynamic.forEach(([tag, value], index) => {
    const base = DYN_OFF + index * 16;
    buffer.writeBigInt64LE(BigInt(tag), base);
    buffer.writeBigUInt64LE(BigInt(value), base + 8);
  });

  return buffer;
}
