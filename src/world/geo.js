// Static geometry accumulator: everything in one chunk that shares a material becomes one mesh
import * as THREE from 'three/webgpu'; import { Still } from '../core/still.js';
const SPEC = { // extra vertex attributes per material
  road: { rd: 4, re: 2 }, lot: { lot: 4 }, facade: { uv: 2, fa: 4, fb: 4, fc: 3 }, sign: { uv: 2, em: 1 }, shingle: { uv: 2, color: 3 }, solid: { color: 3 }, metal: { color: 3 }, curb: { color: 3 }, roofFlat: { color: 3 }, lampGlow: { color: 3 }, chain: { uv: 2 }, mark: { rd: 4, re: 4 }, kerb: { ku: 2 }, thsign: { uv: 2, em: 1 }, nam0: { uv: 2, em: 1 }, nam1: { uv: 2, em: 1 }, nam2: { uv: 2, em: 1 }, nam3: { uv: 2, em: 1 }, wire: { color: 3 }, hway: { rd: 4 }, earth: { color: 3 },
};
const _c = new THREE.Color(); const colCache = new Map();
/** sRGB hex -> linear rgb triple */
export const C = h => { if (Array.isArray(h)) return h; let v = colCache.get(h); if (!v) { _c.set(h); colCache.set(h, v = [_c.r, _c.g, _c.b]); } return v; };
export class GB {
  /** X, Z: where the finished meshes sit; vertices are stored relative to it, single precision is too coarse far from the origin */
  constructor(X = 0, Z = 0) { this.m = {}; this.X = X; this.Z = Z; this.at(0, 0, 0); }
  at(x, z, yaw = 0, y = 0, k = 1) { this.k = k; this.ox = x; this.oz = z; this.oy = y; this.s = Math.sin(yaw); this.c = Math.cos(yaw); if (Math.abs(this.s) < 1e-9) this.s = 0; if (Math.abs(this.c) < 1e-9) this.c = 0; this.yaw = yaw; return this; }
  /** local -> world (yaw 0 faces +z) */
  w(x, z) { return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c]; }
  buf(mat) { let b = this.m[mat]; if (!b) { b = this.m[mat] = { p: [], n: [], i: [], a: {} }; for (const k in SPEC[mat] || {}) b.a[k] = []; } return b; }
  /** a,b,c,d counter-clockwise seen from the front */
  quad(mat, a, b, c, d, at = {}, nrm) {
    const B = this.buf(mat), P = [a, b, c, d], k = B.p.length / 3;
    if (!nrm) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; nrm = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...nrm) || 1; nrm = nrm.map(v => v / l); }
    const nx = nrm[0] * this.c + nrm[2] * this.s, nz = -nrm[0] * this.s + nrm[2] * this.c;
    for (const p of P) { const K = this.k, [x, z] = this.w(p[0] * K, p[2] * K); B.p.push(x, p[1] * K + this.oy, z); B.n.push(nx, nrm[1], nz); }
    for (const key in SPEC[mat] || {}) { const v = at[key]; const n = SPEC[mat][key]; for (let i = 0; i < 4; i++) { const q = v == null ? (key === 'color' ? [1, 1, 1] : [0, 0, 0, 0]) : Array.isArray(v[0]) ? v[i] : v; for (let j = 0; j < n; j++) B.a[key].push(q[j] ?? 0); } }
    B.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(mat, a, b, c, at = {}) { const m = at.uv ? { ...at, uv: [...at.uv, at.uv[2]] } : at; this.quad(mat, a, b, c, c, m, (() => { const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map(q => q / l); })()); }
  /** horizontal rect, facing up */
  flat(mat, x0, z0, x1, z1, y, at) { this.quad(mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], at, [0, 1, 0]); }
  /** f: which faces: t b n s e w */
  box(mat, x0, y0, z0, x1, y1, z1, color = '#888', f = 'tnsew') {
    const a = { color: C(color) };
    if (f.includes('t')) this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], { ...a, uv: [[x0, z1], [x1, z1], [x1, z0], [x0, z0]] });
    if (f.includes('b')) this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], a);
    if (f.includes('s')) this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], { ...a, uv: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
    if (f.includes('n')) this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], { ...a, uv: [[x1, y0], [x0, y0], [x0, y1], [x1, y1]] });
    if (f.includes('e')) this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], { ...a, uv: [[z1, y0], [z0, y0], [z0, y1], [z1, y1]] });
    if (f.includes('w')) this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], { ...a, uv: [[z0, y0], [z1, y0], [z1, y1], [z0, y1]] });
  }
  cyl(mat, x, z, y0, y1, r0, r1, color, n = 12, cap = true) {
    const a = { color: C(color) };
    for (let i = 0; i < n; i++) { const p = i / n * Math.PI * 2, q = (i + 1) / n * Math.PI * 2; const cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q);
      const B = this.buf(mat), k = B.p.length / 3; this.quad(mat, [x + sp * r0, y0, z + cp * r0], [x + sq * r0, y0, z + cq * r0], [x + sq * r1, y1, z + cq * r1], [x + sp * r1, y1, z + cp * r1], a);
      [[sp, cp], [sq, cq], [sq, cq], [sp, cp]].forEach(([ax, az], j) => { B.n[(k + j) * 3] = ax * this.c + az * this.s; B.n[(k + j) * 3 + 2] = -ax * this.s + az * this.c; });
      if (cap) this.tri(mat, [x, y1, z], [x + sp * r1, y1, z + cp * r1], [x + sq * r1, y1, z + cq * r1], a); }
  }
  /** textured wall running left->right as seen from outside. o: {lay,wt,seed,fh,gt,gh,tint} */
  wall(x0, z0, x1, z1, y0, h, o) {
    const W = Math.hypot(x1 - x0, z1 - z0), t = C(o.tint || '#fff'), u0 = o.u0 || 0, WW = o.W || W;
    this.quad('facade', [x0, y0, z0], [x1, y0, z1], [x1, y0 + h, z1], [x0, y0 + h, z0], { uv: [[u0, o.v0 || 0], [u0 + W, o.v0 || 0], [u0 + W, (o.v0 || 0) + h], [u0, (o.v0 || 0) + h]], fa: [o.lay, o.wt || 0, o.seed ?? .5, o.fh || 3.4], fb: [WW, o.H || h, o.gt || 0, o.gh || 0], fc: t });
  }
  /** four walls; sides: per side overrides {s,n,e,w}; null skips */
  walls(x0, z0, x1, z1, y0, h, o, sides = {}) {
    const g = k => sides[k] === null ? null : { ...o, ...(sides[k] || {}) }; let q;
    if ((q = g('s'))) this.wall(x0, z1, x1, z1, y0, h, q); if ((q = g('n'))) this.wall(x1, z0, x0, z0, y0, h, q);
    if ((q = g('e'))) this.wall(x1, z1, x1, z0, y0, h, q); if ((q = g('w'))) this.wall(x0, z0, x0, z1, y0, h, q);
  }
  sign(x, y, z, w, h, uv, { em = 1, face = 's', back = false, mat = 'sign' } = {}) { // centred plate facing +z in local space
    const [u0, v0, u1, v1] = uv; const a = { uv: [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], em: [em] }, hw = w / 2, hh = h / 2;
    if (face === 's') this.quad(mat, [x - hw, y - hh, z], [x + hw, y - hh, z], [x + hw, y + hh, z], [x - hw, y + hh, z], a);
    if (face === 'n' || back) this.quad(mat, [x + hw, y - hh, z - (back ? .03 : 0)], [x - hw, y - hh, z - (back ? .03 : 0)], [x - hw, y + hh, z - (back ? .03 : 0)], [x + hw, y + hh, z - (back ? .03 : 0)], a);
    if (face === 'e') this.quad(mat, [x, y - hh, z + hw], [x, y - hh, z - hw], [x, y + hh, z - hw], [x, y + hh, z + hw], a);
    if (face === 'w') this.quad(mat, [x, y - hh, z - hw], [x, y - hh, z + hw], [x, y + hh, z + hw], [x, y + hh, z - hw], a);
  }
  geometry(mat) {
    const b = this.m[mat], g = new THREE.BufferGeometry(), nv = b.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(this.rel(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3));
    for (const k in b.a) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(b.a[k]), SPEC[mat][k])); g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i), 1)); g.computeBoundingSphere(); return g;
  }
  rel(p) { const { X, Z } = this, n = p.length, o = new Float32Array(n); for (let i = 0; i < n; i += 3) { o[i] = p[i] - X; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2] - Z; } return o; }
  put(m) { m.position.set(this.X, 0, this.Z); m.updateMatrix(); m.updateMatrixWorld(true); return m; }
  /** one position-only mesh per chunk that only the shadow cameras see (layer 2) */
  caster(M, parent) { const P = [], I = []; let k = 0; for (const n of ['facade', 'solid', 'metal', 'roofFlat', 'shingle']) { const b = this.m[n]; if (!b) continue; for (let i = 0; i < b.p.length; i++) P.push(b.p[i]); for (const i of b.i) I.push(i + k); k += b.p.length / 3; } if (!k) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.rel(P), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, M.caster ||= new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })); m.castShadow = true; m.layers.set(2); m.matrixAutoUpdate = false; const sc = new Still('cast'), sd = new Still('depth'); parent.add(sc, sd); sc.add(m); this.put(m); sc.close(); /* depth first: the expensive facade shader then runs once per pixel, not once per building behind it */ const z = new THREE.Mesh(g, M.zpre ||= new THREE.MeshBasicNodeMaterial({ colorWrite: false, fog: false })); z.renderOrder = -20; z.matrixAutoUpdate = false; z.name = 'zpre'; sd.add(z); this.put(z); sd.close(); }
  build(M, parent, { cast = false, live, noCast = new Set(['road', 'junction', 'walk', 'plaza', 'lot', 'grass', 'drive', 'sand', 'curb', 'lampGlow', 'water', 'chain', 'sign']) } = {}) {
    const out = []; if (parent.isGroup && !parent.isStill && !cast && !live) { let s = parent.children.find(c => c.isStill && c.kind === 'draw'); if (!s) parent.add(s = new Still()); const o = this.build(M, s, { cast, noCast }); s.close(); return o; } for (const k in this.m) { if (!this.m[k].i.length) continue; const me = new THREE.Mesh(this.geometry(k), M[k]); if (!M[k]) throw new Error('no material ' + k); me.castShadow = cast && !noCast.has(k); me.receiveShadow = true; me.matrixAutoUpdate = false; me.name = 'st_' + k; parent.add(me); this.put(me); out.push(me); } this.m = {}; return out;
  }
}
