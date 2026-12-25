// Small vehicles and their riders, built from smooth tubes: scooters parked in rows (instanced) and ridden through the traffic
import * as THREE from 'three/webgpu';
import { attribute, vertexColor, mix, step, min, max, float, vec3 } from 'three/tsl';
import { GB, C } from './geo.js'; import { placed } from './pool.js'; import { U } from './materials.js';
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
/** smooth tube through P = [[x, y, z, rx, ry]...]; rx is across, ry is up (or forward for upright runs) */
export function tube(g, P, color, n = 8, mat = 'solid') {
  const B = g.buf(mat), k0 = B.p.length / 3, c = C(color), m = P.length; const push = (p, q) => { const [x, z] = g.w(p[0], p[2]); B.p.push(x, p[1] + g.oy, z); B.n.push(q[0] * g.c + q[2] * g.s, q[1], -q[0] * g.s + q[2] * g.c); B.a.color.push(...c); };
  P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(m - 1, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = Math.abs(d[1]) > .85 ? [1, 0, 0] : unit(cross([0, 1, 0], d)), u = cross(d, s), rx = p[3], ry = p[4] ?? rx; for (let j = 0; j < n; j++) { const t = (j + .5) / n * 6.2832, C1 = Math.cos(t), S1 = Math.sin(t); const e = v => Math.sign(v) * Math.pow(Math.abs(v), .8), o = s.map((v, w) => v * e(C1) * rx + u[w] * e(S1) * ry); push([p[0] + o[0], p[1] + o[1], p[2] + o[2]], unit(s.map((v, w) => v * C1 / (rx || .01) + u[w] * S1 / (ry || .01)))); } });
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = k0 + i * n + j, b = k0 + i * n + (j + 1) % n, e = a + n, f = b + n; B.i.push(a, b, f, a, f, e); }
  for (const [i, f] of [[0, -1], [m - 1, 1]]) { const a = P[f < 0 ? 1 : m - 2], p = P[i], d = unit([p[0] - a[0], p[1] - a[1], p[2] - a[2]]), k = B.p.length / 3; push([p[0], p[1], p[2]], d); for (let j = 0; j < n; j++) { const q = k0 + i * n + j, r = k0 + i * n + (j + 1) % n; f > 0 ? B.i.push(k, q, r) : B.i.push(k, r, q); } }
}
/** round lump: centre and three half sizes */
export const lump = (g, x, y, z, a, b, c, color, n = 8, m = 5) => tube(g, Array.from({ length: m }, (_, i) => { const t = (i + .35) / (m - .3) * Math.PI, s = Math.sin(t); return [x, y, z - Math.cos(t) * c, a * s, b * s]; }), color, n);
export function wheel(g, x, y, z, R, w, lod, rim = '#9a9fa3') {
  const B = g.buf('solid'), n = lod ? 9 : 18, k0 = B.p.length / 3, r = R * (w > R * .24 ? .21 : .16), prof = lod ? [[-w, R - r * 1.4], [0, R], [w, R - r * 1.4]] : [[-w * .8, R - r * 2], [-w, R - r], [-w * .5, R], [w * .5, R], [w, R - r], [w * .8, R - r * 2]]; const c = [.012, .012, .013];
  for (let i = 0; i <= n; i++) { const t = i / n * 6.2832, s = Math.sin(t), q = Math.cos(t); prof.forEach(([a, b], j) => { const [px, pz] = g.w(x + a, z + b * q); B.p.push(px, y + b * s + g.oy, pz); const nx = a / w * .8, l = Math.hypot(nx, 1), N = [nx / l, s / l, q / l]; B.n.push(N[0] * g.c + N[2] * g.s, N[1], -N[0] * g.s + N[2] * g.c); B.a.color.push(...c); }); } const m = prof.length; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = k0 + i * m + j; B.i.push(a, a + m, a + m + 1, a, a + m + 1, a + 1); }
  const Ri = w > R * .24 ? R * .62 : R - r * 1.6 /* car and lorry tyres have high walls */, ns = lod ? 6 : 15; for (let i = 0; i < ns; i++) { const a = i / ns * 6.2832, b = (i + 1) / ns * 6.2832, P = t => [y + Math.sin(t) * Ri, z + Math.cos(t) * Ri], p = P(a), q = P(b), col = { color: lod || i % 3 === 0 ? C(rim) : [.02, .02, .022] }; for (const s of [-1, 1]) { const o = [x + s * w * .75, y, z], A = [x + s * w * .5, p[0], p[1]], D = [x + s * w * .5, q[0], q[1]]; s > 0 ? g.tri('solid', o, D, A, col) : g.tri('solid', o, A, D, col); } }
}
const DK = '#1a1b1d', GR = '#8f959a', SKIN = ['#9a6a48', '#a87852', '#7d5236', '#b98a62'];
/** colours above one glow at night: the part over one is the glow */
export const GLOW = { head: [1.95, 1.85, 1.6], tail: [1.85, .06, .03], amber: [1.9, .75, .05], ind: [.55, .26, .03], red: [1.7, .02, .05], blue: [.02, .06, 1.7] };
/** roll: the wheels are drawn separately (vehicles that move) */
export function scooter(g, c, lod = 0, roll = 0) {
  const n = lod ? 5 : 9; if (!roll) { wheel(g, 0, .28, .63, .285, .045, lod); wheel(g, 0, .28, -.6, .285, .052, lod); }
  tube(g, [18, 50, 84, 118, 146].map(a => { const t = a * Math.PI / 180; return [0, .28 + .325 * Math.sin(t), .63 + .325 * Math.cos(t), .062, .02]; }), c, n);
  if (!lod) for (const s of [-1, 1]) { tube(g, [[s * .07, .28, .63, .021], [s * .065, .62, .53, .024], [s * .05, .84, .46, .022]], GR, 6); tube(g, [[s * .11, .3, -.6, .022], [s * .12, .62, -.5, .03]], '#b0282a', 6); }
  tube(g, [[0, .36, .3, .1, .03], [0, .52, .4, .17, .045], [0, .74, .41, .165, .05], [0, .92, .37, .1, .05]], c, n); tube(g, [[0, .36, .27, .09, .02], [0, .6, .355, .14, .02], [0, .9, .33, .08, .02]], DK, n);
  tube(g, [[0, .95, .24, .05, .04], [0, 1.0, .33, .115, .06], [0, 1.0, .45, .11, .065], [0, .98, .52, .05, .045]], c, n); lump(g, 0, .985, .5, .075, .045, .05, GLOW.head, lod ? 5 : 8, 4);
  tube(g, [[-.34, 1.03, .24, .014], [-.13, 1.04, .33, .013], [.13, 1.04, .33, .013], [.34, 1.03, .24, .014]], '#2c2e30', 5); if (!lod) for (const s of [-1, 1]) { tube(g, [[s * .24, 1.035, .285, .021], [s * .35, 1.03, .235, .021]], '#0c0c0d', 6); tube(g, [[s * .2, 1.05, .3, .007], [s * .27, 1.2, .26, .007]], '#222', 4); lump(g, s * .29, 1.23, .25, .055, .04, .014, '#30363a', 7, 4); lump(g, s * .1, 1.0, .46, .03, .024, .03, GLOW.ind, 5, 3); }
  tube(g, [[0, .5, .34, .06, .05], [0, .44, .16, .08, .07], [0, .5, -.04, .11, .1]], c, n); tube(g, [[0, .58, .05, .07, .1], [0, .6, -.2, .13, .13], [0, .67, -.52, .13, .1], [0, .74, -.86, .045, .045]], c, n); tube(g, [[0, .74, .1, .06, .03], [0, .765, -.1, .115, .045], [0, .785, -.38, .13, .05], [0, .83, -.66, .1, .035]], '#141416', n);
  g.box('solid', -.11, .2, -.22, .11, .42, .2, '#3a3d40', 'tnsewb'); tube(g, [[-.1, .24, .14, .02], [-.13, .26, -.2, .035], [-.15, .33, -.74, .042]], '#7d8286', lod ? 4 : 7); lump(g, 0, .755, -.87, .06, .032, .03, GLOW.tail, 5, 3); if (!lod) { g.box('solid', -.085, .47, -.93, .085, .63, -.92, '#dcdcd6'); g.box('solid', -.02, .34, -.9, .02, .7, -.86, DK); for (const s of [-1, 1]) g.box('solid', s * .1 - .06, .26, .0, s * .1 + .06, .29, .05, '#222'); }
}
/** rider in a seated pose; dz moves a passenger back */
export function rider(g, r, { shirt, legs, helmet, skin, dz = 0, lod = 0, grip = 1 } = {}) {
  const n = lod ? 5 : 8, sk = skin || r.pick(SKIN), y = dz ? .06 : 0; tube(g, [[0, .8 + y, -.24 + dz, .16, .12], [0, .96 + y, -.25 + dz, .155, .11], [0, 1.2 + y, -.2 + dz, .19, .115], [0, 1.34 + y, -.16 + dz, .13, .08], [0, 1.42 + y, -.13 + dz, .05, .05]], shirt, n);
  lump(g, 0, 1.55 + y, -.1 + dz, .125, .14, .145, helmet, n, 6); lump(g, 0, 1.52 + y, -.02 + dz, .095, .085, .085, dz ? sk : '#15181c', n, 4); tube(g, [[0, 1.38 + y, -.14 + dz, .05], [0, 1.46 + y, -.11 + dz, .05]], sk, 5);
  for (const s of [-1, 1]) {
    const H = grip ? [s * .29, 1.05, .25] : [s * .16, 1.0 + y, .02 + dz]; tube(g, [[s * .19, 1.31 + y, -.17 + dz, .058], [s * .25, 1.16 + y, -.08 + dz, .05]], shirt, lod ? 4 : 7); tube(g, [[s * .25, 1.17 + y, -.09 + dz, .04], [s * .28, 1.06 + y, .02 + dz, .036], [H[0], H[1], H[2], .028]], sk, lod ? 4 : 6); if (!lod) lump(g, H[0], H[1] + .01, H[2], .035, .03, .045, sk, 6, 4);
    tube(g, [[s * .1, .82 + y, -.2 + dz, .085, .08], [s * .16, .8 + y * .6, .02 + dz, .075, .07], [s * .17, .74, .2 + dz * .6, .06, .06], [s * .15, .5, .14 + dz * .6, .05, .05], [s * .13, .33, .08 + dz * .6, .042, .042]], legs, lod ? 4 : 7); lump(g, s * .13, .3, .13 + dz * .6, .045, .04, .12, r.chance(.5) ? '#2a2422' : sk, lod ? 4 : 6, 4);
  }
}
/** tyres and black plastic are dull, paint and glass shine */
export const rubber = k => mix(float(.92), float(k), step(.0135, vertexColor().b));
/** colour above one: base colour capped at one, the rest is light. marker red 9: instance paint */
const split = m => { const c = vertexColor().rgb, sel = step(4, c.r); m.colorNode = mix(min(c, vec3(1)), m.paint ? m.paint.mul(c.g) : c, sel); m.emissiveNode = max(c.sub(1), vec3(0)).mul(float(1).sub(sel)).mul(U.lamp.mul(7).add(1.1)); return m; }; // vertexColors stays off: the node material would multiply the colours in a second time
export const PAINT = [9, 1, 0]; export function bikeMats(M) { const f = o => { const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, ...o }); m.roughnessNode = rubber(.34); return m; }; const a = f(); a.paint = attribute('iC', 'vec3'); M.bikeP = split(a); M.bikeP.positionNode = placed(0); M.bike = split(f()); }
export const BIKEC = ['#a3151a', '#15161a', '#1d4a94', '#c9cac8', '#b85c10', '#1f5a38', '#2a2d31', '#7a1230', '#d6a51a'];
const geo = f => { const g = new GB(); f(g); return g.geometry('solid'); };
/** instance pool levels for parked scooters */
export const parkedBike = M => [{ parts: [[geo(g => scooter(g, PAINT, 0)), M.bikeP]], dist: 34 }, { parts: [[geo(g => scooter(g, PAINT, 1)), M.bikeP]], dist: 135 }];
/** one ridden scooter as a mesh */
export function riddenBike(M, r, two) { const c = r.pick(BIKEC), sh = r.pick(['#d8d5cc', '#c23a2a', '#2b5f9c', '#e39a1f', '#3b3f45', '#4b8a5a', '#8a4a8a', '#ddd', '#f06a1a']), h = r.pick(['#1b1c1f', '#d8d8d6', '#a81c1c', '#1c4c9a', '#e0c43a']), legs = r.pick(['#1f2733', '#2b2b2d', '#6a6250', '#31435a']); const mk = lod => geo(g => { scooter(g, c, lod); rider(g, r, { shirt: sh, legs, helmet: h, lod }); if (two) rider(g, r, { shirt: r.pick(['#e6d9c8', '#c94f7a', '#4a7aa8', '#f0f0ea']), legs: r.pick(['#24303f', '#7a6a5a']), helmet: r.pick(['#ddd', '#333', '#c33']), dz: -.34, lod, grip: 0 }); }); const l = new THREE.LOD(); [[0, 0], [1, 32]].forEach(([k, d]) => { const m = new THREE.Mesh(mk(k), M.bike); m.castShadow = true; m.receiveShadow = true; l.addLevel(m, d); }); return l; }
