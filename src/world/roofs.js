// Roofs with everything a real one has: thickness, eaves with fascia and soffit, bargeboards, ridge and hip caps. Works in the frame g.at() has set.
import { C } from './geo.js';
/** what the 'shingle' shader draws, chosen by the thousands of the u coordinate */
export const TILES = { wave: 0, flat: 1, sheet: 2, metal: 3, temple: 4 };
const mul = (c, k) => C(c).map(v => v * k);
const uvs = (tile, L) => L.map(([u, v]) => [tile * 1000 + 500 + u, v]);
/** a rounded cap along a ridge or a hip, from a to b; k: how steep the roof falls away on both sides */
export function cap(g, a, b, col, k = .5, w = .15) { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w, lo = w * k - .035, m = .055, c = { color: mul(col, .86) }, S = [[1, lo], [.5, lo * .32 - .02]], P = (p, s, y) => [p[0] + nx * s, p[1] - y, p[2] + nz * s]; for (const s of [1, -1]) { const q = (f0, y0, f1, y1) => s > 0 ? g.quad('solid', P(a, f0, y0), P(b, f0, y0), P(b, f1, y1), P(a, f1, y1), c) : g.quad('solid', P(b, -f0, y0), P(a, -f0, y0), P(a, -f1, y1), P(b, -f1, y1), c); q(S[0][0], S[0][1], S[1][0], S[1][1] - .01); q(S[1][0], S[1][1] - .01, 0, -m); } }
/** both faces of a board with its upper edge from a to b, h high; the outer face looks to the right of a -> b seen from above */
const board = (g, a, b, h, c, part = 3) => { const d = (p, y) => [p[0], p[1] - y, p[2]]; if (part & 1) g.quad('solid', d(a, h), d(b, h), b, a, c); if (part & 2) g.quad('solid', d(b, h), d(a, h), a, b, { color: C(c.color).map(v => v * .7) }); };
/**
 * o: x0 x1 z0 z1: the walls it stands on, y: their top, k: pitch, ov: eaves, og: overhang at the gables, form: hip | gable | dutch, dir: x | z (the ridge; the long side when left out),
 * part: 1 what is seen from afar, 2 caps, soffits and the inner faces of the boards, 3 both
 * tile, col, trim, sof: colours, gab: colour of the gable walls (null: none), ends: which gable ends exist ('both', 'front': the one towards +z or +x)
 */
export function roof(g, o) {
  const w = o.x1 - o.x0, d = o.z1 - o.z0, X = o.dir ? o.dir === 'x' : w >= d, hl = (X ? w : d) / 2, hw = (X ? d : w) / 2, cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2, q = (p, y, s) => X ? [cx + p, y, cz + s] : [cx + s, y, cz - p];
  const { k, ov = .7, og = ov, form = 'hip', tile = 0, part = 3 } = o, far = part & 1, near = part & 2, y = o.y + .1, B = hw + ov, A = hl + (form === 'gable' ? og : ov), ye = y - ov * k, yr = y + hw * k, L = Math.hypot(1, k), at = { color: C(o.col) }, trim = { color: C(o.trim || '#efece4') }, sof = { color: mul(o.sof || o.trim || '#e9e5da', .82) };
  const S = (a, b, c, e, uv) => { if (far) g.quad('shingle', a, b, c, e, { ...at, uv: uvs(tile, uv) }); }, dn = (a, b, c, e) => { if (near) g.quad('solid', a, b, c, e, sof); }, crown = (...q) => { if (near) cap(g, ...q); }, bd = (a, b, h) => board(g, a, b, h, trim, part), hf = .19;
  const ends = o.ends || 'both', front = X ? 1 : -1, has = s => ends === 'both' || s === front;
  if (form === 'gable') {
    S(q(-A, ye, B), q(A, ye, B), q(A, yr, 0), q(-A, yr, 0), [[-A, 0], [A, 0], [A, B * L], [-A, B * L]]); S(q(A, ye, -B), q(-A, ye, -B), q(-A, yr, 0), q(A, yr, 0), [[A, 0], [-A, 0], [-A, B * L], [A, B * L]]);
    const u = .1; dn(q(A, ye - u, B), q(-A, ye - u, B), q(-A, yr - u, 0), q(A, yr - u, 0)); dn(q(-A, ye - u, -B), q(A, ye - u, -B), q(A, yr - u, 0), q(-A, yr - u, 0));
    bd(q(-A, ye + .015, B + .01), q(A, ye + .015, B + .01), hf); bd(q(A, ye + .015, -B - .01), q(-A, ye + .015, -B - .01), hf);
    for (const s of [1, -1]) { if (!has(s)) continue; const e = s * (A + .012); const b = (a, c) => s > 0 ? bd(a, c, hf + .05) : bd(c, a, hf + .05); b(q(e, ye + .04, B), q(e, yr + .05, 0)); b(q(e, yr + .05, 0), q(e, ye + .04, -B)); if (o.gab && far) { const h = s * (hl + .004), G = [q(h, y - .12, hw), q(h, y - .12, -hw), q(h, y + (hw - .02) * k, 0)]; g.tri('solid', ...(s > 0 ? G : [G[1], G[0], G[2]]), { color: C(o.gab) }); } }
    crown(q(-A, yr, 0), q(A, yr, 0), o.col, k); return yr;
  }
  const f = form === 'dutch' ? o.f || .52 : 1, In = Math.min(B * f, A), F = In / B, ym = ye + In * k, a2 = A - In, b2 = B - In;
  S(q(-A, ye, B), q(A, ye, B), q(a2, ym, b2), q(-a2, ym, b2), [[-A, 0], [A, 0], [a2, In * L], [-a2, In * L]]); S(q(A, ye, -B), q(-A, ye, -B), q(-a2, ym, -b2), q(a2, ym, -b2), [[A, 0], [-A, 0], [-a2, In * L], [a2, In * L]]);
  S(q(A, ye, B), q(A, ye, -B), q(a2, ym, -b2), q(a2, ym, b2), [[-B, 0], [B, 0], [b2, In * L], [-b2, In * L]]); S(q(-A, ye, -B), q(-A, ye, B), q(-a2, ym, b2), q(-a2, ym, -b2), [[B, 0], [-B, 0], [-b2, In * L], [b2, In * L]]); void F;
  for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) crown(q(s * A, ye, t * B), q(s * a2, ym, t * b2), o.col, k * .7);
  if (form === 'dutch' && b2 > .05) { const e = .28, a3 = a2 + e; /* the small gable on top, a little proud of the skirt */ S(q(-a3, ym, b2), q(a3, ym, b2), q(a3, yr, 0), q(-a3, yr, 0), [[-a3, In * L], [a3, In * L], [a3, B * L], [-a3, B * L]]); S(q(a3, ym, -b2), q(-a3, ym, -b2), q(-a3, yr, 0), q(a3, yr, 0), [[a3, In * L], [-a3, In * L], [-a3, B * L], [a3, B * L]]); for (const s of [1, -1]) { const h = s * (a2 - .02), G = [q(h, ym, b2), q(h, ym, -b2), q(h, yr - .03, 0)]; if (far) g.tri('solid', ...(s > 0 ? G : [G[1], G[0], G[2]]), { color: C(o.gab || o.trim || '#e9e5da') }); const x = s * (a3 + .01), b = (a, c) => s > 0 ? bd(a, c, .17) : bd(c, a, .17); b(q(x, ym + .04, b2), q(x, yr + .05, 0)); b(q(x, yr + .05, 0), q(x, ym + .04, -b2)); } crown(q(-a3, yr, 0), q(a3, yr, 0), o.col, k); }
  else if (a2 > .05) crown(q(-a2, ym, 0), q(a2, ym, 0), o.col, k);
  const E = [q(-A, 0, B), q(A, 0, B), q(A, 0, -B), q(-A, 0, -B)], I = [q(-hl, 0, hw), q(hl, 0, hw), q(hl, 0, -hw), q(-hl, 0, -hw)], v = (p, h) => [p[0], h, p[2]], ys = ye - hf + .03;
  for (let i = 0; i < 4; i++) { const a = E[i], b = E[(i + 1) % 4], c = I[(i + 1) % 4], e = I[i]; bd(v(a, ye + .015), v(b, ye + .015), hf); if (near) g.quad('solid', v(b, ys), v(a, ys), v(e, ys), v(c, ys), sof, [0, -1, 0]); }
  return yr;
}
/** a roof leaning on a wall. face: s | e | w: the side it falls to; p0..p1 along the wall, at: the wall's place, y: height at the wall, d: how far it reaches */
export function lean(g, { face = 's', p0, p1, at, y, d, k = .35, tile = 0, col, trim = '#efece4', close = 1, part = 3 }) {
  const m = face === 's' ? (p, h, s) => [p, h, at + s] : face === 'e' ? (p, h, s) => [at + s, h, -p] : (p, h, s) => [at - s, h, p], ye = y - d * k, L = d * Math.hypot(1, k), t = { color: C(trim) }, sd = { color: mul(trim, .8) };
  if (part & 1) g.quad('shingle', m(p0, ye, d), m(p1, ye, d), m(p1, y, 0), m(p0, y, 0), { color: C(col), uv: uvs(tile, [[p0, 0], [p1, 0], [p1, L], [p0, L]]) }); if (part & 2) g.quad('solid', m(p1, ye - .09, d), m(p0, ye - .09, d), m(p0, y - .09, 0), m(p1, y - .09, 0), sd);
  board(g, m(p0, ye + .015, d + .01), m(p1, ye + .015, d + .01), .17, t, part); if (close && part & 2) for (const [p, s] of [[p1 + .01, 1], [p0 - .01, -1]]) { const a = m(p, ye + .04, d), b = m(p, y + .04, 0); s > 0 ? board(g, a, b, .2, t) : board(g, b, a, .2, t); }
}
