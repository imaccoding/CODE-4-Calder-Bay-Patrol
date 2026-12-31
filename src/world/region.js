// Real-map cities (OpenStreetMap, 1:1 scale), where they stand in the compressed country, and the highways that join them
import { CURB, land, areas, addNode, addRoad, joinNode, cumul, yaws, strip } from './layout.js'; import { clamp, smooth, TH } from '../core/util.js'; import { country } from './country.js'; import { buildByways } from './byways.js';
/** byways: ring roads, country roads and the streets that run on from a city (byways.js) */
export const regions = [], links = [], byways = [];
export const mapEv = { n: 0 }; /* goes up whenever the maps have something new to draw */
/** highways and byways that may pass a point, looked up by 256 m squares */
const ways = new Map(), NONE = [], wk = (i, j) => i * 4096 + j; export const roadsAt = (x, z) => ways.get(wk(Math.floor(x / 256), Math.floor(z / 256))) || NONE;
export function addWay(l) { const S = new Set(); for (const p of l.P) for (const a of [-40, 40]) for (const b of [-40, 40]) S.add(wk(Math.floor((p[0] + a) / 256), Math.floor((p[1] + b) / 256))); for (const k of S) (ways.get(k) || ways.set(k, []).get(k)).push(l); l.wk = S; }
export function dropWay(l) { for (const k of l.wk || []) { const A = ways.get(k); A.splice(A.indexOf(l), 1); } }
const R0 = 128, RS = 28, LS = 16, DS = 40; // raster coding, see tools/osm.mjs
export const baseUrl = f => import.meta.env.BASE_URL + 'assets/maps/' + f; const URL_ = baseUrl;
/** a city: its streets are known from the start, ground and buildings are fetched when somebody comes near */
export class Region {
  constructor(j, at) {
    this.id = j.id; this.th = j.th; this.en = j.en; TH.set(j.en, j.th); this.j = j; const { x: cx, z: cz } = at; this.cx = cx; this.cz = cz; this.gx = cx + j.x0; this.gz = cz + j.z0; this.w = j.w; this.h_ = j.h; this.x0 = this.gx; this.z0 = this.gz; this.x1 = this.gx + j.w; this.z1 = this.gz + j.h; this.shore = j.shore; this.style = j.style; this.px = null; this.buildings = [];
    this.places = j.places.map(([k, x, z, r, n]) => ({ k, x: x + cx, z: z + cz, r, n })); this.marks = (j.marks || []).map(m => ({ ...m, x: m.x + cx, z: m.z + cz, yaw: m.yaw * Math.PI / 180 })); this.rail = (j.rail || []).map(r => { const p = []; for (let i = 0; i < r.p.length; i += 2) p.push([r.p[i] + cx, r.p[i + 1] + cz]); return { e: r.e, p }; });
    this.sites = {}; for (const k in j.sites) { const q = j.sites[k]; if (q) this.sites[k] = { ...q, x: q.x + cx, z: q.z + cz, c: Math.cos(q.yaw), s: Math.sin(q.yaw), rg: this }; }
  }
  /** fetch and unpack ground and buildings */
  load() { return this.loading ||= (async () => { const bl = fetch(URL_(this.id + '.bld.json')).then(r => r.json()), px = await new Promise((ok, no) => { const W = new Worker(new URL('./raster.worker.js', import.meta.url), { type: 'module' }); W.onmessage = ({ data }) => { W.terminate(); data.px ? ok(data.px) : no(new Error('map ' + this.id + ': ' + data.error)); }; W.onerror = e => { W.terminate(); no(new Error('map worker ' + e.message)); }; W.postMessage({ url: new URL(URL_(this.id + '.bin'), location.href).href, w: this.w, h: this.h_ }); }); const { cx, cz } = this; this.buildings = (await bl).map(([p, l, k]) => { const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i] + cx, p[i + 1] + cz]); return { p: P, l, k }; }); this.px = px; mapEv.n++; /* the houses are here: the little map lies still and would not be drawn again by itself */ for (const l of [...links, ...byways]) if (l.a.rg === this || l.b.rg === this) this.carve(l.P, l.hw + (l.way ? .05 : .5)); return this; })().catch(e => { this.loading = null; throw e; }); }
  unload() { this.px = null; this.mapH = null; this.buildings = []; this.loading = null; }
  /** inside one of the police lots? m: margin */
  lot(x, z, m = 0) { for (const k in this.sites) { const q = this.sites[k], dx = x - q.x, dz = z - q.z, u = dx * q.c - dz * q.s, v = -(dx * q.s + dz * q.c); if (Math.abs(u) < q.w / 2 + m && v > -m && v < q.d + m) return q; } return null; }
  /** bilinear read of raster k: 0 road, 1 green, 2 land, 3 beach drop */
  raw(k, x, z) { if (!this.px) return k === 1 || k === 3 ? 0 : 255; const u = clamp(x - this.gx - .5, 0, this.w - 1.001), v = clamp(z - this.gz - .5, 0, this.h_ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, w = this.w * 4, o = j * w + i * 4 + k, P = this.px; return (P[o] * (1 - a) + P[o + 4] * a) * (1 - b) + (P[o + w] * (1 - a) + P[o + w + 4] * a) * b; }
  /** signed distance to the edge of the carriageway, metres (negative on the road, clamped to about 4.5) */
  road(x, z) { return (this.raw(0, x, z) - R0) / RS; }
  land(x, z) { return (this.raw(2, x, z) - 128) / LS; }
  drop(x, z) { return this.raw(3, x, z) / DS; }
  green(x, z) { return this.raw(1, x, z) / 255; }
  /** open the ground under a road that was not on the map (bridge approaches) */
  carve(P, hw) { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (!this.in(a[0], a[1], 12) && !this.in(b[0], b[1], 12)) continue; const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, m = hw + 5; for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1]) - m - this.gz)); j < Math.min(this.h_, Math.max(a[1], b[1]) + m - this.gz); j++) for (let k = Math.max(0, Math.floor(Math.min(a[0], b[0]) - m - this.gx)); k < Math.min(this.w, Math.max(a[0], b[0]) + m - this.gx); k++) { const x = k + .5 + this.gx, z = j + .5 + this.gz, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - hw, o = (j * this.w + k) * 4; this.px[o] = Math.min(this.px[o], clamp(Math.round(R0 + d * RS), 0, 255)); if (d < 4) this.px[o + 2] = Math.max(this.px[o + 2], clamp(Math.round(128 + (4 - d) * LS), 0, 200)); this.px[o + 1] = d < 2 ? 0 : this.px[o + 1]; } } }
  h(x, z) { if (!this.px) return CURB; if (this.raw(0, x, z) < R0) return 0; if (this.raw(2, x, z) < 128) return -3; return CURB - this.raw(3, x, z) / DS; }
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
/** a highway between two cities; it climbs onto a bridge where it meets water */
export class Link {
  constructor(o) {
    Object.assign(this, { hw: 7.5, sh: 2.3, rise: 4.4, ramp: 120 }, o); this.shape(curve(o.pts)); }
  /** keep only the part between two arc lengths */
  recut(a, b) { dropWay(this); this.shape(strip(this.P, this.C, a, b)); addWay(this); }
  shape(P) { this.P = P; const C = this.C = cumul(P); this.len = C[C.length - 1]; this.Y = yaws(P); const xs = P.map(p => p[0]), zs = P.map(p => p[1]); this.x0 = Math.min(...xs) - 16; this.x1 = Math.max(...xs) + 16; this.z0 = Math.min(...zs) - 16; this.z1 = Math.max(...zs) + 16;
    this.ix = new Map(); const S = [], mark = (x, z) => { for (let u = Math.floor((x - 15) / 24), U = Math.floor((x + 15) / 24); u <= U; u++) for (let v = Math.floor((z - 15) / 24), V = Math.floor((z + 15) / 24); v <= V; v++) { const k = u * 8192 + v; if (!S.includes(k)) S.push(k); } }; /* every 24 m square within 15 m of either end of a piece, or of its middle */ for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; S.length = 0; mark(a[0], a[1]); mark(b[0], b[1]); mark((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); for (const k of S) (this.ix.get(k) || this.ix.set(k, []).get(k)).push(i); }
    // spans over water
    this.spans = []; let a = -1; for (let i = 0; i < P.length; i++) { const wet = country.coast(P[i][0], P[i][1]) < 14 && C[i] > 60 && C[i] < this.len - 60; if (wet && a < 0) a = C[i]; if ((!wet || i === P.length - 1) && a >= 0) { const l = this.spans[this.spans.length - 1]; if (l && a - l[1] < 260) l[1] = C[i]; else this.spans.push([a, C[i]]); a = -1; } }
  }
  top(s) { let y = 0; for (const [a, b] of this.spans) { const r = Math.min(this.ramp, a - 14, this.len - b - 14); y = Math.max(y, this.rise * smooth(a - r, a, s) * smooth(b + r, b, s)); } return y; }
  /** { s, d } of the nearest centre-line point, or null when well off the deck */
  near(x, z) { const L = this.ix.get(Math.floor(x / 24) * 8192 + Math.floor(z / 24)); if (!L) return null; let bd = 1e9, bs = 0; for (const i of L) { const a = this.P[i - 1], b = this.P[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) { bd = d; bs = this.C[i - 1] + (this.C[i] - this.C[i - 1]) * t; } } return { s: bs, d: bd }; }
  h(x, z) { const q = this.near(x, z); if (!q || country.inCity(x, z)) return null; const e = this.hw + this.sh; if (q.d < e) return this.top(q.s); if (q.d > e + 3.4) return null; const y = this.top(q.s), g = country.h(x, z); return y > 1.2 ? null : y + (g - y) * (q.d - e) / 3.4; }
  /** split into pieces of a few hundred metres, so that traffic, routes and addresses stay local */
  network() {
    const { a, b, P, C, len } = this, S = [{ s: 0, n: a, t: 2 }, ...(this.cuts || []).sort((p, q) => p.s - q.s), { s: len, n: b, t: 2 }], T = [S[0]]; for (let k = 1; k < S.length; k++) { const p = S[k - 1], q = S[k], m = Math.max(1, Math.round((q.s - p.s) / 620)); for (let i = 1; i < m; i++) { const s = p.s + (q.s - p.s) * i / m, o = strip(P, C, s, s + .5)[0]; T.push({ s, t: 2, n: addNode({ x: o[0], z: o[1], link: this, minor: true, name: this.en, th: this.th }) }); } T.push(q); } this.st = T; this.nodes = T.slice(1, -1).map(q => q.n); this.edges = []; const n = T.length - 1;
    for (let k = 0; k < n; k++) { const p = T[k], q = T[k + 1]; this.edges.push(addRoad(p.n, q.n, { hw: this.hw - .7, f: 2, r: 2, rank: 5, mph: n < 2 || p.s < 200 || q.s > len - 200 ? 38 : 56, name: this.en, th: this.th, link: this, s0: p.s, P: strip(P, C, p.s, q.s), sd: -1, t: [p.t, q.t] })); }
  }
}
/** a two-lane road; flat, and a low concrete bridge where it meets water */
export class Way extends Link {
  constructor(o) { super({ hw: 3.9, sh: 1.1, rise: 0, way: 1, ...o }); this.cuts = []; }
  /** climbs only where it meets a highway on its bridge */ top(s) { return this.y1 > .01 ? this.y1 * smooth(this.len - 170, this.len - 12, s) : 0; }
  /** over water at arc length s? */
  wet(s) { const q = Math.max(0, Math.min(s, this.len - .5)), p = strip(this.P, this.C, q, q + .4)[0]; return country.coast(p[0], p[1]) < 9 && !country.inCity(p[0], p[1]); }
  network() {
    const st = [{ s: 0, n: this.a, t: this.ta ?? 2 }, ...this.cuts.sort((p, q) => p.s - q.s), { s: this.len, n: this.b, t: this.tb ?? 2 }]; this.st = st; this.edges = []; this.nodes = this.cuts.map(c => c.n);
    for (let k = 1; k < st.length; k++) { const p = st[k - 1], q = st[k]; if (q.s - p.s < 3) continue; this.edges.push(addRoad(p.n, q.n, { hw: this.hw, f: 1, r: 1, rank: this.rank, name: this.en, th: this.th, way: this, s0: p.s, no: this.no * 14 % 90, P: strip(this.P, this.C, p.s, q.s), sd: -1, t: [p.t, q.t] })); }
  }
}
/** loads the plan of the country and the street plans of every city */
export async function loadCountry() { const [plan, raw] = await Promise.all([fetch(URL_('country.json')).then(r => r.json()), fetch(URL_('country.bin')).then(r => r.arrayBuffer())]); const bytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); country.init(plan, bytes); const J = await Promise.all(plan.cities.map(c => fetch(URL_(c.id + '.json')).then(r => r.json()))); return { plan, J }; }
/** adds the cities and highways to the road network */
export function buildNetwork({ plan, J }) {
  J.forEach((j, i) => regions.push(new Region(j, plan.cities[i]))); for (const r of regions) r.network(); const by = id => regions.find(r => r.id === id);
  for (const l of plan.links) { const pts = []; for (let i = 0; i < l.pts.length; i += 2) pts.push([l.pts[i], l.pts[i + 1]]); const A = by(l.a), B = by(l.b); links.push(new Link({ en: l.en, th: l.th, no: l.no, from: A, to: B, a: A.nodes[l.na], b: B.nodes[l.nb], pts })); }
  for (const l of links) addWay(l); buildByways();
  /* all country roads answer as one area, so that asking for a height does not get slower with their number. Tarmac comes before the bank of the road next to it, or a car would drop off the edge at every junction */ areas.push({ x0: -1e6, z0: -1e6, x1: 1e6, z1: 1e6, h: roadH });
  const joint = new Set(); for (const w of byways) { w.network(); joint.add(w.a); joint.add(w.b); for (const n of w.nodes) joint.add(n); } for (const l of links) { l.network(); joint.add(l.a); joint.add(l.b); for (const n of l.nodes) joint.add(n); } for (const r of regions) { areas.push(r); for (const n of r.nodes) joint.add(n); } for (const n of joint) joinNode(n);
}
/** height of the road, or of the bank beside it, null when there is none */
function roadH(x, z) {
  const R = roadsAt(x, z); if (!R.length || country.inCity(x, z)) return null; let deck = null, bank = null, g = null;
  for (const l of R) { const q = l.near(x, z); if (!q) continue; const e = l.hw + l.sh, y = l.top(q.s); if (q.d < e) deck = deck == null ? y : Math.max(deck, y); else if (deck == null && q.d <= e + 3.4 && y <= 1.2) { g ??= country.h(x, z); const h = y + (g - y) * (q.d - e) / 3.4; bank = bank == null ? h : Math.max(bank, h); } }
  return deck ?? bank;
}
/** the city a point belongs to */
let last = null; export const regionOf = (x, z) => last?.in(x, z) ? last : (last = regions.find(r => r.in(x, z)) || null) ;
export const regionBy = id => regions.find(r => r.id === id) || null;
/** the city, or the nearest one when out on a highway */
export const nearRegion = (x, z) => { let b = null, bd = 1e9; for (const r of regions) { const d = Math.hypot(Math.max(r.x0 - x, x - r.x1, 0), Math.max(r.z0 - z, z - r.z1, 0)); if (d < bd) { bd = d; b = r; } } return b; };
land.deck = (x, z) => !!linkOf(x, z);
export const linkOf = (x, z) => roadsAt(x, z).find(l => (l.near(x, z)?.d ?? 99) < l.hw + (l.way ? 3 : 5)) || null;
