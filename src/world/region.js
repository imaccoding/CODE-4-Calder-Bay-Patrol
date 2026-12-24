// Real-map regions (OpenStreetMap, 1:1 scale) placed out in the bay, and the sea bridges that link them to the city
import { CURB, areas, nodes, node, addNode, addRoad, joinNode, cumul, yaws, project, strip } from './layout.js'; import { clamp, smooth } from '../core/util.js';
/** world position of each map's centre, metres */
const AT = { patong: [-2180, 420], phukettown: [-2100, 2790] };
export const regions = [], links = [];
const R0 = 128, RS = 28, LS = 16, DS = 40; // raster coding, see tools/osm.mjs
export class Region {
  constructor(j, raw) {
    this.id = j.id; this.th = j.th; this.en = j.en; this.j = j; const [cx, cz] = AT[j.id]; this.cx = cx; this.cz = cz; this.gx = cx + j.x0; this.gz = cz + j.z0; this.w = j.w; this.h_ = j.h; this.x0 = this.gx; this.z0 = this.gz; this.x1 = this.gx + j.w; this.z1 = this.gz + j.h; this.shore = j.shore;
    const N = j.w * j.h, px = this.px = new Uint8Array(N * 4); for (let k = 0; k < 4; k++) for (let y = 0, i = 0; y < j.h; y++) { let v = 0; for (let x = 0; x < j.w; x++, i++) { v = v + raw[k * N + i] & 255; px[i * 4 + k] = v; } }
    this.buildings = j.buildings.map(([p, l, k]) => { const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i] + cx, p[i + 1] + cz]); return { p: P, l, k }; }); this.places = j.places.map(([k, x, z, r]) => ({ k, x: x + cx, z: z + cz, r }));
  }
  /** bilinear read of raster k: 0 road, 1 green, 2 land, 3 beach drop */
  raw(k, x, z) { const u = clamp(x - this.gx - .5, 0, this.w - 1.001), v = clamp(z - this.gz - .5, 0, this.h_ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, w = this.w * 4, o = j * w + i * 4 + k, P = this.px; return (P[o] * (1 - a) + P[o + 4] * a) * (1 - b) + (P[o + w] * (1 - a) + P[o + w + 4] * a) * b; }
  /** signed distance to the edge of the carriageway, metres (negative on the road, clamped to about 4.5) */
  road(x, z) { return (this.raw(0, x, z) - R0) / RS; }
  land(x, z) { return (this.raw(2, x, z) - 128) / LS; }
  drop(x, z) { return this.raw(3, x, z) / DS; }
  green(x, z) { return this.raw(1, x, z) / 255; }
  /** open the ground under a road that was not on the map (bridge approaches) */
  carve(P, hw) { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (!this.in(a[0], a[1], 12) && !this.in(b[0], b[1], 12)) continue; const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, m = hw + 5; for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1]) - m - this.gz)); j < Math.min(this.h_, Math.max(a[1], b[1]) + m - this.gz); j++) for (let k = Math.max(0, Math.floor(Math.min(a[0], b[0]) - m - this.gx)); k < Math.min(this.w, Math.max(a[0], b[0]) + m - this.gx); k++) { const x = k + .5 + this.gx, z = j + .5 + this.gz, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - hw, o = (j * this.w + k) * 4; this.px[o] = Math.min(this.px[o], clamp(Math.round(R0 + d * RS), 0, 255)); if (d < 4) this.px[o + 2] = Math.max(this.px[o + 2], clamp(Math.round(128 + (4 - d) * LS), 0, 200)); this.px[o + 1] = d < 2 ? 0 : this.px[o + 1]; } } }
  h(x, z) { if (this.raw(0, x, z) < R0) return 0; if (this.raw(2, x, z) < 128) return -3; return CURB - this.raw(3, x, z) / DS; }
  in(x, z, m = 0) { return x > this.x0 - m && x < this.x1 + m && z > this.z0 - m && z < this.z1 + m; }
  gps(x, z) { return [this.j.lat - (z - this.cz) / this.j.kz, this.j.lon + (x - this.cx) / this.j.kx]; }
  network() {
    const j = this.j, N = this.nodes = j.nodes.map(([x, z, c, r]) => addNode({ x: x + this.cx, z: z + this.cz, sig: c === 1, ring: c === 4 ? r : 0, edge: r === -1, rg: this })); this.edges = [];
    const nm = j.edges.map(e => e.n >= 0 ? j.names[e.n] : null).map(n => n && { th: n[0] || n[1], en: (n[1] || '').replace(/[^\x20-\x7e]/g, '').trim() || 'Soi' }); // unnamed lanes borrow the name of the street they leave
    for (let k = 0; k < 8; k++) { const at = new Map(); j.edges.forEach((e, i) => { if (nm[i]) for (const n of [e.a, e.b]) if (!at.has(n) || !nm[i].off) at.set(n, nm[i]); }); let left = 0; j.edges.forEach((e, i) => { if (nm[i]) return; const q = at.get(e.a) || at.get(e.b); if (q) nm[i] = q.off ? q : { th: 'ซอยแยก' + q.th, en: 'Soi off ' + q.en, off: 1 }; else left++; }); if (!left) break; }
    j.edges.forEach((e, i) => { const P = []; for (let q = 0; q < e.p.length; q += 2) P.push([e.p[q] + this.cx, e.p[q + 1] + this.cz]); const a = N[e.a], b = N[e.b], n = nm[i] || { th: 'ซอยไม่มีชื่อ', en: 'Unnamed Soi' }; this.edges.push(addRoad(a, b, { P, hw: e.hw, f: e.f, r: e.r, rank: e.c, name: n.en, th: n.th, t: e.t, sd: -1, rg: this, no: i * 7 % 60 * 2 })); });
    for (const n of N) { const L = [...new Set(n.arms)].sort((a, b) => b.rank - a.rank), u = [...new Set(L.map(g => g.name))], t = [...new Set(L.map(g => g.th))]; n.name = u.length > 1 ? `${u[0]} / ${u[1]}` : u[0] || this.en; n.th = t.length > 1 ? `${t[0]} ตัด ${t[1]}` : t[0] || this.th; n.minor = n.arms.length < 3; }
  }
}
/** Catmull-Rom through the control points, a vertex every few metres */
function curve(K, step = 6) { const o = []; for (let i = 0; i < K.length - 1; i++) { const a = K[i - 1] || [2 * K[0][0] - K[1][0], 2 * K[0][1] - K[1][1]], b = K[i], c = K[i + 1], d = K[i + 2] || [2 * c[0] - b[0], 2 * c[1] - b[1]], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } o.push(K[K.length - 1]); return o; }
/** a road over the sea. cross: distance along it where traffic changes sides (the city keeps right, the islands keep left) */
export class Link {
  constructor(o) {
    Object.assign(this, { hw: 7.5, rise: 5.6, ramp: 190 }, o); const P = this.P = curve(o.pts), C = this.C = cumul(P); this.len = C[C.length - 1]; this.Y = yaws(P); const xs = P.map(p => p[0]), zs = P.map(p => p[1]); this.x0 = Math.min(...xs) - 12; this.x1 = Math.max(...xs) + 12; this.z0 = Math.min(...zs) - 12; this.z1 = Math.max(...zs) + 12;
    this.ix = new Map(); for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], S = new Set(); for (const [x, z] of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) for (const dx of [-11, 0, 11]) for (const dz of [-11, 0, 11]) S.add(Math.floor((x + dx) / 24) * 8192 + Math.floor((z + dz) / 24)); for (const k of S) (this.ix.get(k) || this.ix.set(k, []).get(k)).push(i); }
  }
  top(s) { return this.rise * smooth(this.s0 || 0, this.ramp, s) * smooth(this.s1 || 0, this.ramp, this.len - s); }
  /** { s, d } of the nearest centre-line point, or null when well off the deck */
  near(x, z) { const L = this.ix.get(Math.floor(x / 24) * 8192 + Math.floor(z / 24)); if (!L) return null; let bd = 1e9, bs = 0; for (const i of L) { const a = this.P[i - 1], b = this.P[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) { bd = d; bs = this.C[i - 1] + (this.C[i] - this.C[i - 1]) * t; } } return { s: bs, d: bd }; }
  h(x, z) { const q = this.near(x, z); return q && q.d < this.hw + .9 ? this.top(q.s) : null; }
  network() { const { a, b, P, C, len } = this, e = { hw: this.hw - .7, f: 2, r: 2, rank: 5, mph: 45, name: this.en, th: this.th, link: this }; const cut = (s0, s1) => strip(P, C, s0, s1); const x = this.cross; this.edges = []; if (x) { const p = strip(P, C, x - 1, x + 1)[0], X = this.X = addNode({ x: p[0], z: p[1], cross: true, sig: true, fix: true, ctl: 'signal', name: `${this.en} crossover`, th: `จุดสลับฝั่ง ${this.th}` }); this.edges.push(addRoad(a, X, { ...e, P: cut(0, x), sd: this.sa, t: [this.ta, 27] }), addRoad(X, b, { ...e, P: cut(x, len), sd: this.sb, t: [27, this.tb] })); joinNode(X); X.minor = false; } else this.edges.push(addRoad(a, b, { ...e, P, sd: this.sa, t: [this.ta, this.tb] })); }
}
async function load(id) { const base = import.meta.env.BASE_URL + 'assets/maps/' + id; const [j, b] = await Promise.all([fetch(base + '.json').then(r => r.json()), fetch(base + '.bin').then(r => r.arrayBuffer())]); const raw = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); return new Region(j, raw); }
/** nearest free end of a region's street network to a point given in map coordinates */
const end = (r, x, z) => { let b = null, bd = 1e9; r.j.nodes.forEach((n, i) => { const d = Math.hypot(n[0] - x, n[1] - z); if (d < bd && r.nodes[i].arms.length === 1) { bd = d; b = r.nodes[i]; } }); return b; };
/** heading out of a dead-end node */
const outOf = n => { const g = n.arms[0], P = g.n0 === n ? g.P : [...g.P].reverse(), q = P[Math.min(3, P.length - 1)], l = Math.hypot(P[0][0] - q[0], P[0][1] - q[1]) || 1; return [(P[0][0] - q[0]) / l, (P[0][1] - q[1]) / l]; };
export const loadRegions = () => Promise.all(Object.keys(AT).map(load));
/** adds the loaded maps and the bridges to the road network */
export function buildRegions(L) {
  const [pt, ph] = L; regions.push(pt, ph); for (const r of regions) r.network();
  const go = (n, u, d) => [n.x + u[0] * d, n.z + u[1] * d];
  { const a = node(0, 3), b = end(pt, 992, -940), u = outOf(b); links.push(new Link({ en: 'Andaman Bridge', th: 'สะพานอันดามัน', a, b, pts: [[a.x, a.z], [a.x - 60, 0], [a.x - 190, -14], go(b, u, 330), go(b, u, 150), [b.x, b.z]], sa: 1, sb: -1, cross: 300, ta: 13, tb: 2, s0: 24 })); }
  { const a = end(pt, -523, 1081), b = end(ph, -348, -766), u = outOf(a), v = outOf(b); links.push(new Link({ en: 'Chalong Causeway', th: 'สะพานฉลอง', a, b, pts: [[a.x, a.z], go(a, u, 90), go(b, v, 260), go(b, v, 90), [b.x, b.z]], sa: -1, ta: 2, tb: 2, rise: 4.6, ramp: 150 })); }
  { const a = node(0, 6), b = end(ph, 992, -605), u = outOf(b); links.push(new Link({ en: 'South Sea Bridge', th: 'สะพานทะเลใต้', a, b, pts: [[a.x, a.z], [a.x - 60, a.z], [a.x - 200, a.z + 60], [a.x - 330, a.z + 420], [a.x - 330, a.z + 1100], go(b, u, 230), go(b, u, 90), [b.x, b.z]], sa: 1, sb: -1, cross: 420, ta: 13, tb: 2, s0: 24 })); }
  for (const l of links) { l.network(); areas.push(l); } for (const r of regions) areas.push(r); const done = new Set(); for (const n of nodes) if ((n.gen && !n.cross) || links.some(l => l.a === n || l.b === n)) { if (!done.has(n)) joinNode(n); done.add(n); }
}
/** the region a point belongs to, counting the bridges to the nearer end */
export const regionOf = (x, z) => regions.find(r => r.in(x, z)) || null;
