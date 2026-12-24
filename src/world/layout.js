// City plan for Calder Bay: street grid, districts, lots, lane graph
import { RNG, clamp } from '../core/util.js';
export const CURB = .13;
export const ART = 1, LOC = 0;
export const ROAD = { 1: { hw: 8.6, lane: 3.4, walk: 3.4, mph: 35 }, 0: { hw: 5.9, lane: 3.5, walk: 2.9, mph: 25 } };
// avenues run north-south (constant x), streets run east-west (constant z). -z is north.
export const AVE = [[-480, 1, 'Harbor Blvd'], [-360, 0, '2nd Ave'], [-240, 0, '3rd Ave'], [-110, 1, 'Main St'], [20, 0, '5th Ave'], [150, 0, '6th Ave'], [290, 1, 'Central Ave'], [420, 0, '8th Ave'], [550, 1, 'Ridge Rd']].map(([x, t, n], i) => ({ x, t, n, i }));
export const STR = [[-400, 1, 'Industrial Way'], [-270, 0, 'Alder St'], [-140, 0, 'Birch St'], [0, 1, 'Grand Ave'], [130, 0, 'Cedar St'], [260, 0, 'Dogwood St'], [390, 1, 'Elm St'], [510, 1, 'Fir St']].map(([z, t, n], i) => ({ z, t, n, i }));
export const BOUNDS = { x0: -480, x1: 550, z0: -400, z1: 510 };
const D = [ // [row][col] I industrial, D downtown, C commercial, R houses, M apartments/motel, plus landmarks
  'IIIIIIII',
  'MCDDDCRR',
  'MCDDDCRR',
  'MCDHPCOR',
  'MRCKKRRR',
  'RRCSRRRR',
  'RRRCRRRR'];
// K park (two blocks merged), H city hall, P police, O hospital, S school
export const removed = new Set(['a5:4']); // 6th.. avenue index 4 (5th Ave) between Cedar and Dogwood is closed for the park
export const halfW = t => ROAD[t].hw;

export const nodes = []; const nid = (i, j) => j * AVE.length + i;
export const node = (i, j) => nodes[nid(i, j)];
export const segs = []; // road segments
for (const s of STR) for (const a of AVE) nodes.push({ id: nodes.length, x: a.x, z: s.z, i: a.i, j: s.i, a, s, hx: halfW(a.t), hz: halfW(s.t), out: [], segs: {}, ctl: 'stop' });
const addSeg = (n0, n1, t, name, dir) => { const g = { id: segs.length, n0, n1, t, name, dir, hw: halfW(t), len: Math.hypot(n1.x - n0.x, n1.z - n0.z) }; segs.push(g); if (dir === 'x') { n0.segs.e = g; n1.segs.w = g; } else { n0.segs.s = g; n1.segs.n = g; } return g; };
for (const s of STR) for (let i = 0; i < AVE.length - 1; i++) addSeg(node(i, s.i), node(i + 1, s.i), s.t, s.n, 'x');
for (const a of AVE) for (let j = 0; j < STR.length - 1; j++) { if (a.i === 4 && j === 4) continue; addSeg(node(a.i, j), node(a.i, j + 1), a.t, a.n, 'z'); }
for (const n of nodes) {
  const c = Object.keys(n.segs).length, big = n.a.t + n.s.t;
  const central = n.i >= 2 && n.i <= 6 && n.j >= 1 && n.j <= 6;
  n.ctl = c <= 2 ? 'none' : big === 2 ? 'signal' : big === 1 && central ? 'signal' : big === 1 ? 'twoway' : 'allway';
  n.phase = (n.i * 7 + n.j * 11) % 20; n.name = `${n.s.n} / ${n.a.n}`;
}
// ---------------------------------------------------------------- blocks
export const blocks = [];
for (let j = 0; j < STR.length - 1; j++) for (let i = 0; i < AVE.length - 1; i++) {
  let k = D[j][i]; if (i === 4 && j === 4) continue; // merged into park
  const x0 = AVE[i].x + halfW(AVE[i].t); let i1 = i + 1; if (i === 3 && j === 4) i1 = i + 2;
  const x1 = AVE[i1].x - halfW(AVE[i1].t), z0 = STR[j].z + halfW(STR[j].t), z1 = STR[j + 1].z - halfW(STR[j + 1].t);
  blocks.push({ id: blocks.length, i, j, k, x0, x1, z0, z1, walk: { n: ROAD[STR[j].t].walk, s: ROAD[STR[j + 1].t].walk, w: ROAD[AVE[i].t].walk, e: ROAD[AVE[i1].t].walk }, w: x1 - x0, d: z1 - z0, streets: { n: STR[j], s: STR[j + 1], w: AVE[i], e: AVE[i1] } });
}
export const blockAt = (x, z) => blocks.find(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
export const DIST_NAME = { I: 'Harbor Industrial', D: 'Downtown', C: 'Midtown', R: 'Ridgeview', M: 'Bayside', H: 'Civic Center', P: 'Civic Center', K: 'Founders Park', O: 'Mercy Hospital', S: 'Lincoln School' };
/** real-map regions and sea bridges register here: { x0, z0, x1, z1, h(x, z) -> height or null } */
export const areas = [];
/** height of the walkable ground */
export function groundH(x, z) {
  if (x < BOUNDS.x0 - 8.6) { for (const a of areas) if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) { const h = a.h(x, z); if (h != null) return h; } return x < -492 ? Math.max(-2.5, (x + 492) * .055) + CURB * .8 : CURB; }
  if (x > BOUNDS.x1 + 8.6 || z < BOUNDS.z0 - 8.6 || z > BOUNDS.z1 + 8.6) return CURB;
  const b = blockAt(x, z); if (!b) return 0;
  // rounded corners
  const r = 5, cx = clamp(x, b.x0 + r, b.x1 - r), cz = clamp(z, b.z0 + r, b.z1 - r);
  if (Math.hypot(x - cx, z - cz) > r) return 0;
  return CURB;
}
export const regionAt = (x, z) => areas.find(a => a.id && x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) || null;
// ---------------------------------------------------------------- spatial index of road pieces
const Q = 48, laneIx = new Map(), segIx = new Map(); let stamp = 0;
const cells = (P, r, f) => { const S = new Set(); for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 16)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; S.add(Math.floor(x / Q) * 8192 + Math.floor(z / Q)); } } for (const k of S) f(k); };
const index = (H, o, P) => cells(P, 0, k => (H.get(k) || H.set(k, []).get(k)).push(o));
/** nearest thing by f(o) -> distance, walking outwards ring by ring */
function hunt(H, x, z, f) { let best = null, bd = 1e9; const ci = Math.floor(x / Q), cj = Math.floor(z / Q), st = ++stamp; for (let r = 0; r < 60; r++) { if (best && (r - 1) * Q > bd) break; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j += Math.abs(i) === r ? 1 : 2 * r || 1) { const c = H.get((ci + i) * 8192 + cj + j); if (c) for (const o of c) { if (o._st === st) continue; o._st = st; const d = f(o); if (d < bd) { bd = d; best = o; } } } } return best; }
/** lanes with any part inside the square of half size r */
export function lanesNear(x, z, r) { const out = [], st = ++stamp; for (let i = Math.floor((x - r) / Q); i <= Math.floor((x + r) / Q); i++) for (let j = Math.floor((z - r) / Q); j <= Math.floor((z + r) / Q); j++) { const c = laneIx.get(i * 8192 + j); if (c) for (const L of c) if (L._st !== st) { L._st = st; out.push(L); } } return out; }
/** Bangla Road is closed to traffic in the evening, as the real one is */
export const walkStreet = (g, min) => { const h = min / 60 % 24; return (h > 18.5 || h < 2.5) && !!g.rg && /^Bangla Road/.test(g.name || ''); };
/** nearest point of a polyline: { s, d, i } */
export function project(P, C, x, z) { let bd = 1e9, bs = 0, bi = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) { bd = d; bs = C[i - 1] + (C[i] - C[i - 1]) * t; bi = i - 1; } } return { s: bs, d: bd, i: bi }; }
export const cumul = P => { const C = [0]; for (let i = 1; i < P.length; i++) C.push(C[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return C; };
// ---------------------------------------------------------------- addresses
const segPt = (g, x, z) => { if (g.P) { const q = project(g.P, g.C, x, z); const f = (q.s - g.C[q.i]) / (g.C[q.i + 1] - g.C[q.i] || 1), a = g.P[q.i], b = g.P[q.i + 1]; return { g, t: q.s / g.len, d: q.d, i: q.i, x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f }; } const a = g.n0, b = g.n1, t = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (g.len * g.len), 0, 1); const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t; return { g, t, d: Math.hypot(x - px, z - pz), x: px, z: pz }; };
export const addSegIx = g => index(segIx, g, g.P || [[g.n0.x, g.n0.z], [g.n1.x, g.n1.z]]); segs.forEach(addSegIx);
export function nearestSeg(x, z) { const g = hunt(segIx, x, z, g => segPt(g, x, z).d); return g && segPt(g, x, z); }
/** heading of a road at fraction t */
export const segYaw = (g, t) => { if (!g.P) return Math.atan2(g.n1.x - g.n0.x, g.n1.z - g.n0.z); const i = Math.min(g.P.length - 2, Math.max(0, g.C.findIndex(c => c >= t * g.len) - 1)); return Math.atan2(g.P[i + 1][0] - g.P[i][0], g.P[i + 1][1] - g.P[i][1]); };
export function address(x, z) {
  const { g, t, i } = nearestSeg(x, z); if (g.P) { const a = g.P[i], b = g.P[i + 1], sd = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) > 0; return `${(g.no || 0) + 2 + Math.floor(t * g.len / 5) * 2 + (sd ? 1 : 0)} ${g.name}`; } const base = g.dir === 'x' ? (g.n0.i + 1) * 100 : (g.n0.j + 1) * 100;
  let num = base + Math.floor(t * 49) * 2; const side = g.dir === 'x' ? z > g.n0.z : x > g.n0.x; if (side) num++; return `${num} ${g.name}`;
}
export function crossStreets(x, z) { let b = nodes[0], bd = 1e9; for (const n of nodes) { if (n.minor) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = n; } } return b.name; }
// ---------------------------------------------------------------- lane graph (right-hand traffic)
export const lanes = [];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** heading at every vertex, unwrapped so it can be interpolated */
export const yaws = P => { const n = P.length, Y = []; for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; const y = Math.atan2(b[0] - a[0], b[1] - a[1]); Y.push(i ? Y[i - 1] + wrap(y - Y[i - 1]) : y); } return Y; };
for (const g of segs) for (const dir of [1, -1]) {
  const from = dir > 0 ? g.n0 : g.n1, to = dir > 0 ? g.n1 : g.n0; const ux = Math.sign(to.x - from.x), uz = Math.sign(to.z - from.z);
  const rx = -uz, rz = ux; // right-hand side of travel (x east, z south)
  const offs = g.t === ART ? [3.4, 6.75] : [1.85]; // centre turn lane is 0..1.7
  const s0 = g.dir === 'x' ? from.hx : from.hz, s1 = g.dir === 'x' ? to.hx : to.hz;
  offs.forEach((o, li) => { const a = s0 + 4.2, b = g.len - s1 - 5.4; const L = { id: lanes.length, g, dir, from, to, li, n: offs.length, ux, uz, off: o, x0: from.x + ux * a + rx * o, z0: from.z + uz * a + rz * o, x1: from.x + ux * b + rx * o, z1: from.z + uz * b + rz * o, len: b - a, mph: ROAD[g.t].mph, yaw: Math.atan2(ux, uz), sx: ux, sz: uz, sd: 1, ph: ux ? 0 : 1, maj: g.t === ART, out: [], cars: [] }; lanes.push(L); index(laneIx, L, [[L.x0, L.z0], [L.x1, L.z1]]); from.out.push(L); });
}
for (const L of lanes) for (const strict of [true, false]) { // connectors through the junction
  if (!strict && L.out.length) continue;
  for (const M of L.to.out) {
    if (M.g === L.g) continue; const dot = L.ux * M.ux + L.uz * M.uz, cr = L.ux * M.uz - L.uz * M.ux; // cr>0 right turn (x east, z south)
    const turn = dot > .5 ? 's' : cr > 0 ? 'r' : 'l';
    if (L.n > 1 && strict) { if (turn === 'r' && L.li === 0) continue; if (turn === 'l' && L.li === 1) continue; if (turn === 's' && M.n > 1 && M.li !== L.li) continue; }
    if (M.n > 1 && turn === 'r' && M.li !== 1) continue; if (M.n > 1 && turn === 'l' && M.li !== 0 && strict) continue; if (M.n > 1 && turn === 's' && L.n === 1 && M.li !== 1) continue;
    const p0 = [L.x1, L.z1], p3 = [M.x0, M.z0], d = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), k = turn === 's' ? d / 3 : d * .42;
    const p1 = [p0[0] + L.ux * k, p0[1] + L.uz * k], p2 = [p3[0] - M.ux * k, p3[1] - M.uz * k]; let len = 0, px = p0; const pts = [p0];
    for (let i = 1; i <= 14; i++) { const t = i / 14, a = 1 - t; const p = [a * a * a * p0[0] + 3 * a * a * t * p1[0] + 3 * a * t * t * p2[0] + t * t * t * p3[0], a * a * a * p0[1] + 3 * a * a * t * p1[1] + 3 * a * t * t * p2[1] + t * t * t * p3[1]]; len += Math.hypot(p[0] - px[0], p[1] - px[1]); px = p; pts.push(p); }
    L.out.push({ to: M, turn, len, pts, Y: yaws(pts), cars: [], conn: true, node: L.to, from: L, sd: 1, far: turn === 'l', v: turn === 's' ? 99 : turn === 'r' ? 4.6 : 6.6 });
  }
}
export function connPos(c, s) { const f = clamp(s / c.len, 0, 1) * 14, i = Math.min(13, f | 0), a = f - i, p = c.pts[i], q = c.pts[i + 1], Y = c.Y; return [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a, Y[i] + (Y[i + 1] - Y[i]) * a]; }
export function lanePos(L, s) { if (!L.P) return [L.x0 + L.ux * s, L.z0 + L.uz * s, L.yaw]; const C = L.C, n = C.length - 2; let i = Math.min(L.hi || 0, n); while (i < n && C[i + 1] < s) i++; while (i > 0 && C[i] > s) i--; L.hi = i; const a = (s - C[i]) / (C[i + 1] - C[i] || 1), k = clamp(a, 0, 1), p = L.P[i], q = L.P[i + 1], Y = L.Y; return [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a, Y[i] + (Y[i + 1] - Y[i]) * k]; }
/** where along a lane a point lies: { s, d } */
export function laneAt(L, x, z) { if (L.P) return project(L.P, L.C, x, z); const s = clamp((x - L.x0) * L.ux + (z - L.z0) * L.uz, 0, L.len); return { s, d: Math.hypot(x - L.x0 - L.ux * s, z - L.z0 - L.uz * s) }; }
export function nearestLane(x, z, yaw = null, ok = null) { const f = L => { if (ok && !ok(L)) return 1e9; const q = laneAt(L, x, z); return q.d + (yaw != null ? (1 - Math.cos(yaw - lanePos(L, q.s)[2])) * 14 : 0); }; const L = hunt(laneIx, x, z, f) || lanes[0]; return { L, s: laneAt(L, x, z).s, d: f(L) }; }
/** A* over lanes, returns list of lanes */
export function route(fromLane, tx, tz, any) {
  const goal = nearestLane(tx, tz), gl = goal.L, dist = new Map([[fromLane, 0]]), prev = new Map(), done = new Set(), H = [[0, fromLane]]; // binary heap
  const push = e => { let i = H.push(e) - 1; while (i) { const p = i - 1 >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const t = H[0], e = H.pop(); if (H.length) { H[0] = e; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return t; };
  while (H.length) {
    const L = pop()[1]; if (done.has(L)) continue; done.add(L);
    if (L.g === gl.g && (any || L.dir === gl.dir) && (L !== fromLane || any) || L === gl) { const r = [L]; let q = L; while (prev.has(q)) { q = prev.get(q); r.unshift(q); } return { lanes: r, end: { L, s: laneAt(L, tx, tz).s } }; }
    for (const M of L.n > 1 ? L.from.out : []) if (M.g === L.g && M.dir === L.dir && M !== L && !done.has(M)) { const d = dist.get(L) + 6; if (d < (dist.get(M) ?? 1e9)) { dist.set(M, d); prev.set(M, L); push([d + Math.hypot(M.x1 - tx, M.z1 - tz), M]); } }
    for (const c of L.out) { const d = dist.get(L) + L.len + c.len + (c.far ? 25 : 0) + (c.uturn ? 60 : 0); if (d < (dist.get(c.to) ?? 1e9)) { dist.set(c.to, d); prev.set(c.to, L); push([d + Math.hypot(c.to.x1 - tx, c.to.z1 - tz), c.to]); } }
  }
  return { lanes: [fromLane], end: goal };
}
// ---------------------------------------------------------------- general road networks (curves, one-way streets, roundabouts, either side of the road)
const MPH_OF = [0, 18, 28, 32, 35, 45];
const resample = (P, n) => { const C = cumul(P), L = C[C.length - 1], o = []; let i = 0; for (let k = 0; k <= n; k++) { const s = L * k / n; while (i < P.length - 2 && C[i + 1] < s) i++; const a = clamp((s - C[i]) / (C[i + 1] - C[i] || 1), 0, 1); o.push([P[i][0] + (P[i + 1][0] - P[i][0]) * a, P[i][1] + (P[i + 1][1] - P[i][1]) * a]); } return { pts: o, len: L }; };
/** piece of a polyline between two arc lengths, moved sideways by q (+ = right of travel) */
export function strip(P, C, s0, s1, q = 0) { const o = [], at = s => { let i = 0; while (i < P.length - 2 && C[i + 1] < s) i++; const a = (s - C[i]) / (C[i + 1] - C[i] || 1); return [P[i][0] + (P[i + 1][0] - P[i][0]) * a, P[i][1] + (P[i + 1][1] - P[i][1]) * a]; }; o.push(at(s0)); for (let i = 0; i < P.length; i++) if (C[i] > s0 + .6 && C[i] < s1 - .6) o.push(P[i]); o.push(at(s1)); if (!q) return o; const Y = yaws(o); return o.map((p, i) => [p[0] - Math.cos(Y[i]) * q, p[1] + Math.sin(Y[i]) * q]); }
export function addNode(o) { const n = { id: nodes.length, out: [], segs: {}, arms: [], hx: 6, hz: 6, ctl: 'none', phase: nodes.length * 7 % 20, gen: true, ...o }; nodes.push(n); return n; }
/** e: { P, hw, f, r (lanes each way), rank, name, th, t: [trim0, trim1], sd: 1 right | -1 left, rg } */
export function addRoad(n0, n1, e) {
  const P = e.P, C = cumul(P), len = C[C.length - 1]; const g = { id: segs.length, n0, n1, t: e.rank >= 3 ? ART : LOC, len, C, ...e }; segs.push(g); addSegIx(g); g.lanes = [];
  for (const n of n0 === n1 ? [n0] : [n0, n1]) { n.segs['g' + g.id] = g; if (n.arms && n.gen) n.arms.push(g); }
  const mph = e.mph || MPH_OF[e.rank] || 25, both = e.f && e.r, lw = both ? Math.min(3.4, (e.hw - .25) / e.f) : Math.min(3.4, (e.hw * 2 - .5) / e.f);
  for (const dir of [1, -1]) {
    const n = dir > 0 ? e.f : e.r; if (!n) continue; const from = dir > 0 ? n0 : n1, to = dir > 0 ? n1 : n0; const PP = dir > 0 ? P : [...P].reverse(), CC = dir > 0 ? C : cumul(PP); const ta = dir > 0 ? e.t[0] : e.t[1], tb = dir > 0 ? e.t[1] : e.t[0]; let a = ta + .8, b = len - tb - (e.dead?.[dir > 0 ? 1 : 0] ? 5 : 1.6); if (b - a < 4) { const m = (a + b) / 2; a = Math.max(.1, m - 2); b = Math.min(len - .1, m + 2); }
    for (let li = 0; li < n; li++) { const off = both ? lw * (li + .5) + .1 : (li - (n - 1) / 2) * lw; const LP = strip(PP, CC, a, b, off * e.sd), LC = cumul(LP), Y = yaws(LP), m = LP.length; const K = Y.map((y, i) => i && i < m - 1 ? Math.abs(Y[i + 1] - Y[i - 1]) / Math.max(1, LC[i + 1] - LC[i - 1]) : 0);
      const L = { id: lanes.length, g, dir, from, to, li, n, off, sd: e.sd, P: LP, C: LC, Y, K, curvy: K.some(k => k > .012), x0: LP[0][0], z0: LP[0][1], x1: LP[m - 1][0], z1: LP[m - 1][1], sx: Math.sin(Y[0]), sz: Math.cos(Y[0]), ux: Math.sin(Y[m - 1]), uz: Math.cos(Y[m - 1]), yaw: Y[0], len: LC[m - 1], mph, ph: 0, maj: false, out: [], cars: [] };
      lanes.push(L); g.lanes.push(L); from.out.push(L); (to.in ||= []).push(L); index(laneIx, L, LP); } }
  return g;
}
/** right of way, signal phases and the paths through a junction */
export function joinNode(n) {
  const into = n.in || [], arms = n.arms?.length ? n.arms : Object.values(n.segs);
  if (n.gen) { const mx = Math.max(...arms.map(g => g.rank)), mn = Math.min(...arms.map(g => g.rank)); if (!n.fix) n.ctl = n.ring ? 'ring' : arms.length < 3 ? 'none' : n.sig ? 'signal' : mx > mn ? 'twoway' : 'allway'; const ax = into.find(L => L.g.rank === mx) || into[0]; for (const L of into) { L.maj = L.g.rank === mx; L.ph = n.cross ? arms.indexOf(L.g) : ax && Math.abs(L.ux * ax.uz - L.uz * ax.ux) > .707 ? 1 : 0; } n.minor = arms.length < 3; }
  else for (const L of into) L.ph = Math.abs(L.ux) > .5 ? 0 : 1;
  const old = nodes.length && !n.gen ? lanes.filter(L => L.to === n && !L.P) : []; for (const L of [...into, ...old]) for (const lv of [0, 1, 2]) {
    if (lv && L.out.length) continue; const strict = !lv, pick = [];
    for (const M of n.out) {
      if (!L.P && !M.P) continue; if (M.g === L.g && arms.length > 1 && lv < 2 && !(M.g.n0 === M.g.n1 && M.dir === L.dir)) continue; const dot = L.ux * M.sx + L.uz * M.sz, cr = L.ux * M.sz - L.uz * M.sx, ang = Math.atan2(cr, dot), dead = arms.length < 2 || lv > 1; if (!dead && !n.ring && Math.abs(ang) > 2.75 && strict) continue;
      const turn = dead ? (L.sd > 0 ? 'l' : 'r') : Math.abs(ang) < .62 ? 's' : ang > 0 ? 'r' : 'l', near = turn === (L.sd > 0 ? 'r' : 'l'), far = turn !== 's' && !near;
      if (strict && !n.cross) { if (L.n > 1 && (near && L.li < L.n - 1 || far && L.li > 0)) continue; if (M.n > 1 && (near && M.li < M.n - 1 || far && M.li > 0)) continue; if (turn === 's' && M.li !== Math.min(L.li, M.n - 1) && !(L.n === 1 && M.n > 1 && M.li === M.n - 1)) continue; } if (n.cross && M.li !== L.n - 1 - L.li) continue; pick.push([M, turn, far, dead]);
    }
    for (const [M, turn, far, dead] of pick) {
      const p0 = [L.x1, L.z1], p3 = [M.x0, M.z0]; let raw = []; const d = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      if (n.ring) { const a0 = Math.atan2(p0[1] - n.z, p0[0] - n.x); let sw = Math.atan2(p3[1] - n.z, p3[0] - n.x) - a0; const s = -L.sd; sw = ((sw * s) % 6.28319 + 6.28319) % 6.28319; if (sw < .25) sw += 6.28319; const e = Math.min(.42, sw * .3); raw.push(p0); for (let i = 0; i <= 16; i++) { const a = a0 + s * (e + (sw - 2 * e) * i / 16); raw.push([n.x + Math.cos(a) * n.ring, n.z + Math.sin(a) * n.ring]); } raw.push(p3); for (let k = 0; k < 2; k++) { const o = [raw[0]]; for (let i = 0; i < raw.length - 1; i++) { const a = raw[i], b = raw[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(raw[raw.length - 1]); raw = o; } }
      else { const k = dead ? 8 : turn === 's' ? d / 3 : d * .42, p1 = [p0[0] + L.ux * k, p0[1] + L.uz * k], p2 = [p3[0] - M.sx * k, p3[1] - M.sz * k]; for (let i = 0; i <= 24; i++) { const t = i / 24, a = 1 - t; raw.push([a * a * a * p0[0] + 3 * a * a * t * p1[0] + 3 * a * t * t * p2[0] + t * t * t * p3[0], a * a * a * p0[1] + 3 * a * a * t * p1[1] + 3 * a * t * t * p2[1] + t * t * t * p3[1]]); } }
      const { pts, len } = resample(raw, 14), Y = yaws(pts); let k = 0; for (let i = 1; i < 14; i++) k = Math.max(k, Math.abs(Y[i + 1] - Y[i - 1]) / (len / 7)); L.out.push({ to: M, turn, far, uturn: dead, len: Math.max(len, .5), pts, Y, cars: [], conn: true, node: n, from: L, sd: L.sd, v: clamp(Math.sqrt(2.5 / Math.max(k, 1e-4)), 2.4, 99) });
    }
  }
}
/** signal state for a lane (or an x heading) entering a node: returns 'g' | 'y' | 'r' */
export function signal(n, u, t) { const T = 44, p = (t + n.phase) % T; const ew = typeof u === 'object' ? u.ph === 0 : Math.abs(u) > .5; const q = ew ? p : (p + T / 2) % T; return q < 17 ? 'g' : q < 20.5 ? 'y' : 'r'; }
export const walkSignal = (n, crossingEW, t) => { const T = 44, p = (t + n.phase) % T, q = crossingEW ? p : (p + T / 2) % T; return q < 8 ? 'walk' : q < 17 ? 'flash' : 'dont'; };
export { D as districts };
