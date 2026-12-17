/** Bun leaves its own one-size (16px) icon group first in the exe, so Windows shows a blurry icon. Point every group at the full set. */
const path = process.argv[2]!;
const b = Buffer.from(await Bun.file(path).arrayBuffer());
const pe = b.readUInt32LE(0x3c),
  opt = pe + 24,
  sections = opt + b.readUInt16LE(pe + 20);
const rsrc = b.readUInt32LE(opt + 112 + 2 * 8); // data directory 2 = resources (64-bit exe)
let base = 0;
for (let i = 0; i < b.readUInt16LE(pe + 6); i++) {
  const s = sections + i * 40;
  if (b.readUInt32LE(s + 12) === rsrc) base = b.readUInt32LE(s + 20);
}
if (!base) throw new Error("no resources in " + path);
const entries = (dir: number) => Array.from({ length: b.readUInt16LE(dir + 12) + b.readUInt16LE(dir + 14) }, (_, i) => dir + 16 + i * 8);
const leaves = (e: number): number[] => {
  const o = b.readUInt32LE(e + 4);
  return o & 0x80000000 ? entries(base + (o & 0x7fffffff)).flatMap(leaves) : [base + o];
};
const groups = entries(base)
  .filter(e => b.readUInt32LE(e) === 14)
  .flatMap(leaves);
const full = groups.reduce((a, g) => (b.readUInt32LE(g + 4) > b.readUInt32LE(a + 4) ? g : a));
const ref = Buffer.from(b.subarray(full, full + 8));
for (const g of groups) ref.copy(b, g);
await Bun.write(path, b);
console.log(`icon: ${groups.length} groups, ${(ref.readUInt32LE(4) - 6) / 14} sizes`);
