// Distance LODs: simplified index buffers that reuse the full-detail vertices
import fs from 'node:fs'; import { MeshoptSimplifier as S } from 'meshoptimizer'; await S.ready;
const hd = b => { const n = b.readUInt32LE(0); return [JSON.parse(b.subarray(4, 4 + n).toString().trim()), 4 + n]; };
const simp = (idx, pos, target, err, flags) => new Uint16Array(S.simplify(new Uint32Array(idx), pos, 3, target, err, flags)[0]);
const out = {}, bufs = []; let off = 0; const put = a => { const r = [off, a.length]; bufs.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); off += a.byteLength; if (off % 4) { bufs.push(Buffer.alloc(4 - off % 4)); off += 4 - off % 4; } return r; };
let rep = '';
for (const f of fs.readdirSync('public/assets/cars').filter(f => f.endsWith('.car'))) {
  const b = fs.readFileSync('public/assets/cars/' + f), [h, o0] = hd(b), k = 'car/' + f.slice(0, -4); out[k] = {};
  for (const [p, d] of Object.entries(h.parts)) {
    const at = o0 + d.off, ab = b.buffer.slice(b.byteOffset + at, b.byteOffset + at + d.nv * 12), pos = new Float32Array(ab), io = b.byteOffset + at + d.nv * 24; const idx = new Uint16Array(b.buffer.slice(io, io + d.ni * 2));
    if (p === 'glass' || p === 'decal' || p === 'optics' || p === 'bar') { out[k][p] = null; continue; }
    const r = [[.3, .02], [.09, .08]].map(([t, e]) => simp(idx, pos, Math.floor(d.ni * t / 3) * 3, e, ['Prune'])); out[k][p] = r.map(put); if (p === 'body') rep += `${f} ${d.ni / 3} ${r.map(x => x.length / 3)}\n`;
  }
}
for (const f of fs.readdirSync('public/assets/chars').filter(f => f.endsWith('.chr'))) {
  const b = fs.readFileSync('public/assets/chars/' + f), [h, o0] = hd(b), k = 'chr/' + f.slice(0, -4); const pos = new Float32Array(b.buffer.slice(b.byteOffset + o0, b.byteOffset + o0 + h.nv * 12));
  const io = b.byteOffset + o0 + h.nv * (12 + 4 + 8 + 4 + 4), idx = new Uint16Array(b.buffer.slice(io, io + h.ni * 2));
  out[k] = [.32, .1].map((t, l) => h.groups.map(g => put(simp(idx.subarray(g.s, g.s + g.c), pos, Math.floor(g.c * t / 3) * 3, l ? .06 : .015, ['Prune'])))); rep += `${f} ${h.ni / 3} ${out[k].map(l => l.reduce((a, x) => a + x[1] / 3, 0))}\n`;
}
const j = Buffer.from(JSON.stringify(out)); const pad = Buffer.alloc((4 - (j.length + 4) % 4) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(j.length + pad.length);
fs.writeFileSync('public/assets/lods.bin', Buffer.concat([n, j, pad, ...bufs])); console.log(rep, (off / 1024 | 0) + ' KB');
