// Smooth tubes, round lumps and wheels: the building stones of small vehicles, their loads and street furniture
import { vertexColor, mix, step, float } from 'three/tsl';
import { C } from './geo.js';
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
/** colours above one glow at night: the part over one is the glow */
export const GLOW = { head: [1.95, 1.85, 1.6], tail: [1.85, .06, .03], amber: [1.9, .75, .05], ind: [.55, .26, .03], red: [1.7, .02, .05], blue: [.02, .06, 1.7] };
/** tyres and black plastic are dull, paint and glass shine */
export const rubber = k => mix(float(.92), float(k), step(.0135, vertexColor().b));
export const BIKEC = ['#a3151a', '#15161a', '#1d4a94', '#c9cac8', '#b85c10', '#1f5a38', '#2a2d31', '#7a1230', '#d6a51a'];
