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
/** height of the walkable ground */
export function groundH(x, z) {
  if (x < BOUNDS.x0 - 8.6) return x < -492 ? Math.max(-2.5, (x + 492) * .055) + CURB * .8 : CURB;
  if (x > BOUNDS.x1 + 8.6 || z < BOUNDS.z0 - 8.6 || z > BOUNDS.z1 + 8.6) return CURB;
  const b = blockAt(x, z); if (!b) return 0;
  // rounded corners
  const r = 5, cx = clamp(x, b.x0 + r, b.x1 - r), cz = clamp(z, b.z0 + r, b.z1 - r);
  if (Math.hypot(x - cx, z - cz) > r) return 0;
  return CURB;
}
// ---------------------------------------------------------------- addresses
export function nearestSeg(x, z) { let best = null, bd = 1e9; for (const g of segs) { const a = g.n0, b = g.n1; const t = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (g.len * g.len), 0, 1); const d = Math.hypot(x - a.x - (b.x - a.x) * t, z - a.z - (b.z - a.z) * t); if (d < bd) { bd = d; best = { g, t, d }; } } return best; }
export function address(x, z) {
  const { g, t } = nearestSeg(x, z); const base = g.dir === 'x' ? (g.n0.i + 1) * 100 : (g.n0.j + 1) * 100;
  let num = base + Math.floor(t * 49) * 2; const side = g.dir === 'x' ? z > g.n0.z : x > g.n0.x; if (side) num++; return `${num} ${g.name}`;
}
export function crossStreets(x, z) { let b = nodes[0], bd = 1e9; for (const n of nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = n; } } return b.name; }
// ---------------------------------------------------------------- lane graph (right-hand traffic)
export const lanes = [];
const RAD = 3;
for (const g of segs) for (const dir of [1, -1]) {
  const from = dir > 0 ? g.n0 : g.n1, to = dir > 0 ? g.n1 : g.n0; const ux = Math.sign(to.x - from.x), uz = Math.sign(to.z - from.z);
  const rx = -uz, rz = ux; // right-hand side of travel (x east, z south)
  const offs = g.t === ART ? [3.4, 6.75] : [1.85]; // centre turn lane is 0..1.7
  const s0 = g.dir === 'x' ? from.hx : from.hz, s1 = g.dir === 'x' ? to.hx : to.hz;
  offs.forEach((o, li) => { const a = s0 + 4.2, b = g.len - s1 - 5.4; const L = { id: lanes.length, g, dir, from, to, li, n: offs.length, ux, uz, off: o, x0: from.x + ux * a + rx * o, z0: from.z + uz * a + rz * o, x1: from.x + ux * b + rx * o, z1: from.z + uz * b + rz * o, len: b - a, mph: ROAD[g.t].mph, yaw: Math.atan2(ux, uz), out: [], cars: [] }; lanes.push(L); from.out.push(L); });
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
    L.out.push({ to: M, turn, len, pts, cars: [], conn: true, node: L.to, from: L });
  }
}
export function connPos(c, s) { const f = clamp(s / c.len, 0, 1) * 14, i = Math.min(13, f | 0), a = f - i, p = c.pts[i], q = c.pts[i + 1]; return [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a, Math.atan2(q[0] - p[0], q[1] - p[1])]; }
export const lanePos = (L, s) => [L.x0 + L.ux * s, L.z0 + L.uz * s, L.yaw];
export function nearestLane(x, z, yaw = null) { let b = null, bd = 1e9; for (const L of lanes) { const s = clamp((x - L.x0) * L.ux + (z - L.z0) * L.uz, 0, L.len); let d = Math.hypot(x - L.x0 - L.ux * s, z - L.z0 - L.uz * s); if (yaw != null) d += (1 - Math.cos(yaw - L.yaw)) * 14; if (d < bd) { bd = d; b = { L, s, d }; } } return b; }
/** A* over lanes, returns list of lanes */
export function route(fromLane, tx, tz, any) {
  const goal = nearestLane(tx, tz); const gl = goal.L; const dist = new Map([[fromLane, 0]]), prev = new Map(), open = [[0, fromLane]]; const done = new Set();
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [, L] = open.splice(bi, 1)[0]; if (done.has(L)) continue; done.add(L);
    if (L.g === gl.g && (any || L.dir === gl.dir) && (L !== fromLane || any) || L === gl) { const r = [L]; let q = L; while (prev.has(q)) { q = prev.get(q); r.unshift(q); } return { lanes: r, end: { L, s: clamp((tx - L.x0) * L.ux + (tz - L.z0) * L.uz, 0, L.len) } }; }
    for (const c of L.out) { const d = dist.get(L) + L.len + c.len + (c.turn === 'l' ? 25 : 0); if (d < (dist.get(c.to) ?? 1e9)) { dist.set(c.to, d); prev.set(c.to, L); open.push([d + Math.hypot(c.to.x1 - tx, c.to.z1 - tz), c.to]); } }
  }
  return { lanes: [fromLane], end: goal };
}
/** signal state for a heading through a node: returns 'g' | 'y' | 'r' */
export function signal(n, ux, t) { const T = 44, p = (t + n.phase) % T; const ew = Math.abs(ux) > .5; const q = ew ? p : (p + T / 2) % T; return q < 17 ? 'g' : q < 20.5 ? 'y' : 'r'; }
export const walkSignal = (n, crossingEW, t) => { const T = 44, p = (t + n.phase) % T, q = crossingEW ? p : (p + T / 2) % T; return q < 8 ? 'walk' : q < 17 ? 'flash' : 'dont'; };
export { D as districts };
