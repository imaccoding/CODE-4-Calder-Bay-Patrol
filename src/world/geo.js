// Static geometry accumulator: everything in one chunk that shares a material becomes one mesh
import * as THREE from 'three/webgpu'; import { Still } from '../core/still.js';
const SPEC = { // extra vertex attributes per material
  road: { rd: 4, re: 2 }, lot: { lot: 4 }, facade: { uv: 2, fa: 4, fb: 4, fc: 3 }, sign: { uv: 2, em: 1 }, shingle: { uv: 2, color: 3 }, solid: { color: 3 }, brick: { color: 3 }, brickFlood: { color: 3 }, dial: { color: 3, uv: 2 }, steel: { color: 3 }, metal: { color: 3 }, grate: { color: 3, gb: 2 }, curb: { color: 3 }, roofFlat: { color: 3 }, lampGlow: { color: 3 }, chain: { uv: 2 }, mark: { rd: 4, re: 4 }, kerb: { ku: 2 }, thsign: { uv: 2, em: 1 }, nam0: { uv: 2, em: 1 }, nam1: { uv: 2, em: 1 }, nam2: { uv: 2, em: 1 }, nam3: { uv: 2, em: 1 }, wire: { color: 3 }, hway: { rd: 4 }, earth: { color: 3 }, flood: { color: 3 }, goldFlood: { color: 3 }, gild: { color: 3 }, digits: { uv: 2 }, jet: { color: 3 },
};
const _c = new THREE.Color(), colCache = new Map(), ONE = [1, 1, 1], NONE = [0, 0, 0, 0];
/** sRGB hex -> linear rgb triple */
export const C = h => { if (Array.isArray(h)) return h; let v = colCache.get(h); if (!v) { _c.set(h); colCache.set(h, v = [_c.r, _c.g, _c.b]); } return v; };
export class GB {
  /** X, Z: where the finished meshes sit; vertices are stored relative to it, single precision is too coarse far from the origin */
  constructor(X = 0, Z = 0) { this.m = {}; this.X = X; this.Z = Z; this.at(0, 0, 0); }
  at(x, z, yaw = 0, y = 0, k = 1) { this.k = k; this.ox = x; this.oz = z; this.oy = y; this.s = Math.sin(yaw); this.c = Math.cos(yaw); if (Math.abs(this.s) < 1e-9) this.s = 0; if (Math.abs(this.c) < 1e-9) this.c = 0; this.yaw = yaw; return this; }
  /** local -> world (yaw 0 faces +z) */
  w(x, z) { return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c]; }
  buf(mat) { mat = this.as?.[mat] || mat; /* as: build what follows in another material than its parts name */ let b = this.m[mat]; if (!b) { b = this.m[mat] = { p: [], n: [], i: [], a: {} }; for (const k in SPEC[mat] || {}) b.a[k] = []; b.s = Object.entries(SPEC[mat] || {}); } return b; }
  /** a,b,c,d counter-clockwise seen from the front */
  quad(mat, a, b, c, d, at, nrm) { // a city is some 200,000 of these: nothing is created in here that is not kept
    const B = this.buf(mat), p = B.p, n = B.n, k = p.length / 3, K = this.k, s = this.s, o = this.c; let x, y, z;
    if (nrm) { x = nrm[0]; y = nrm[1]; z = nrm[2]; } else { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; x = uy * vz - uz * vy; y = uz * vx - ux * vz; z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; }
    const nx = x * o + z * s, nz = -x * s + z * o; for (let i = 0; i < 4; i++) { const q = i === 0 ? a : i === 1 ? b : i === 2 ? c : d, qx = q[0] * K, qz = q[2] * K; p.push(this.ox + qx * o + qz * s, q[1] * K + this.oy, this.oz - qx * s + qz * o); n.push(nx, y, nz); }
    for (let e = 0; e < B.s.length; e++) { const key = B.s[e][0], m = B.s[e][1], v = at ? at[key] : null, A = B.a[key], each = v != null && Array.isArray(v[0]); for (let i = 0; i < 4; i++) { const q = v == null ? key === 'color' ? ONE : NONE : each ? v[i] : v; for (let j = 0; j < m; j++) A.push(q[j] ?? 0); } }
    B.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(mat, a, b, c, at = {}) { const m = at.uv ? { ...at, uv: [...at.uv, at.uv[2]] } : at; this.quad(mat, a, b, c, c, m, (() => { const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map(q => q / l); })()); }
  /** horizontal rect, facing up */
  flat(mat, x0, z0, x1, z1, y, at) { this.quad(mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], at, [0, 1, 0]); }
  /** f: which faces: t b n s e w */
  box(mat, x0, y0, z0, x1, y1, z1, color = '#888', f = 'tnsew') {
    const a = { color: C(color) }; if (!SPEC[mat]?.uv) { /* nearly all of them: no picture on it, so no picture coordinates */ if (f.includes('t')) this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], a); if (f.includes('b')) this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], a); if (f.includes('s')) this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], a); if (f.includes('n')) this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], a); if (f.includes('e')) this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], a); if (f.includes('w')) this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], a); return; }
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
      for (let j = 0; j < 4; j++) { const ax = j === 0 || j === 3 ? sp : sq, az = j === 0 || j === 3 ? cp : cq; B.n[(k + j) * 3] = ax * this.c + az * this.s; B.n[(k + j) * 3 + 2] = -ax * this.s + az * this.c; }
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
  /** upright rods of width w, their middles every s from x0 to x1, on one sheet at z (materials.js, grate) */
  grate(x0, x1, y0, y1, z, color, s, w) { const d = w / s, a = x0 - w / 2, b = x1 + w / 2, n = (x1 - x0) / s + d; this.quad('grate', [a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], { color: C(color), gb: [[0, d], [n, d], [n, d], [0, d]] }); }
  sign(x, y, z, w, h, uv, { em = 1, face = 's', back = false, mat = 'sign' } = {}) { // centred plate facing +z in local space
    const [u0, v0, u1, v1] = uv; const a = { uv: [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], em: [em] }, hw = w / 2, hh = h / 2;
    if (face === 's') this.quad(mat, [x - hw, y - hh, z], [x + hw, y - hh, z], [x + hw, y + hh, z], [x - hw, y + hh, z], a);
    if (face === 'n' || back) this.quad(mat, [x + hw, y - hh, z - (back ? .03 : 0)], [x - hw, y - hh, z - (back ? .03 : 0)], [x - hw, y + hh, z - (back ? .03 : 0)], [x + hw, y + hh, z - (back ? .03 : 0)], a);
    if (face === 'e') this.quad(mat, [x, y - hh, z + hw], [x, y - hh, z - hw], [x, y + hh, z - hw], [x, y + hh, z + hw], a);
    if (face === 'w') this.quad(mat, [x, y - hh, z - hw], [x, y - hh, z + hw], [x, y + hh, z + hw], [x, y + hh, z - hw], a);
  }
  /** [what is still seen from afar, what is only worth drawing near by]: every triangle is sorted by its size, both parts use the same corners */
  sizes(p, I) { const far = new Uint32Array(I.length), near = new Uint32Array(I.length); let nf = 0, nn = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], wx = ux - vx, wy = uy - vy, wz = uz - vz; const L = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz)), h = L && Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / L; if (L >= 2.5 && h >= .3 || p[a + 1] > 15 && L >= 1.2 && h >= .25) { far[nf++] = I[i]; far[nf++] = I[i + 1]; far[nf++] = I[i + 2]; } else { near[nn++] = I[i]; near[nn++] = I[i + 1]; near[nn++] = I[i + 2]; } } return [far.slice(0, nf), near.slice(0, nn)]; }
  geometry(mat) {
    const b = this.m[mat], g = new THREE.BufferGeometry(), nv = b.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(this.rel(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3));
    for (const k in b.a) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(b.a[k]), SPEC[mat][k])); g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i), 1)); g.computeBoundingSphere(); return g;
  }
  rel(p) { const { X, Z } = this, n = p.length, o = new Float32Array(n); for (let i = 0; i < n; i += 3) { o[i] = p[i] - X; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2] - Z; } return o; }
  put(m) { m.position.set(this.X, 0, this.Z); m.updateMatrix(); m.updateMatrixWorld(true); return m; }
  /** one position-only mesh per chunk that only the shadow cameras see (layer 2) */
  caster(M, parent) { const Q = ['facade', 'solid', 'brick', 'brickFlood', 'flood', 'goldFlood', 'gild', 'metal', 'steel', 'roofFlat', 'shingle'].map(n => this.m[n]).filter(Boolean), P = new Float32Array(Q.reduce((s, b) => s + b.p.length, 0)), I = new Uint32Array(Q.reduce((s, b) => s + b.i.length, 0)), { X, Z } = this; let k = 0, ip = 0, ii = 0; for (const { p, i } of Q) { for (let j = 0; j < p.length; j += 3) { P[ip++] = p[j] - X; P[ip++] = p[j + 1]; P[ip++] = p[j + 2] - Z; } for (let j = 0; j < i.length; j++) I[ii++] = i[j] + k; k += p.length / 3; } if (!k) return; const at = new THREE.BufferAttribute(P, 3), [big, small] = this.sizes(P, I), geo = L => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setIndex(new THREE.BufferAttribute(L, 1)); g.computeBoundingSphere(); return g; }; const mat = M.caster ||= new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), cast = (g, far) => { const m = new THREE.Mesh(g, mat), s = new Still('cast', far); m.castShadow = true; m.layers.set(2); m.matrixAutoUpdate = false; parent.add(s); s.add(m); this.put(m); s.close(); }; if (small.length) cast(geo(small), 45); if (!big.length) return; const g = geo(big); cast(g); const sd = new Still('depth', 260); parent.add(sd); /* depth first: the expensive facade shader then runs once per pixel, not once per building behind it */ const z = new THREE.Mesh(g, M.zpre ||= new THREE.MeshBasicNodeMaterial({ colorWrite: false, fog: false })); z.renderOrder = -20; z.matrixAutoUpdate = false; z.name = 'zpre'; sd.add(z); this.put(z); sd.close(); }
  build(M, parent, { cast = false, live, noCast = new Set(['road', 'junction', 'walk', 'plaza', 'lot', 'grass', 'drive', 'sand', 'curb', 'lampGlow', 'water', 'chain', 'sign']) } = {}) {
    const out = []; if (parent.isGroup && !parent.isStill && !cast && !live) { return this.still(M, parent); } for (const k in this.m) { if (!this.m[k].i.length) continue; const me = new THREE.Mesh(this.geometry(k), M[k]); if (!M[k]) throw new Error('no material ' + k); me.castShadow = cast && !noCast.has(k); me.receiveShadow = true; me.matrixAutoUpdate = false; me.name = 'st_' + k; parent.add(me); this.put(me); out.push(me); } this.m = {}; return out;
  }
  /** scenery that never moves: one group for what is seen from afar, one for the details that end sooner */
  still(M, parent) {
    const out = [], S = {}, into = (n, far) => { let s = S[n] ||= parent.children.find(c => c.isStill && c.kind === 'draw' && c.part === n); if (!s) { parent.add(s = S[n] = new Still('draw', far)); s.part = n; /* the strip of road with its paint covers the plain tarmac under it: drawn first, so that the tarmac behind is never worked out */ if (n === 'road') s.o = .5; } return s; };
    for (const k in this.m) { const b = this.m[k]; if (!b.i.length) continue; if (!M[k]) throw new Error('no material ' + k); const g = this.geometry(k), put = (g, n, far) => { const me = new THREE.Mesh(g, M[k]); me.receiveShadow = true; me.matrixAutoUpdate = false; me.name = 'st_' + k; into(n, far).add(me); this.put(me); out.push(me); };
      if (NEAR.test(k)) { put(g, k === 'mark' ? 'road' : 'near', 400); continue; } if (k !== 'solid' && k !== 'metal') { put(g, 'far'); continue; } const [big, small] = this.sizes(b.p, b.i), T = b.p.length / 3 > 65535 ? Uint32Array : Uint16Array; if (small.length && big.length) { const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.boundingSphere = g.boundingSphere.clone(); q.setIndex(new THREE.BufferAttribute(new T(small), 1)); g.setIndex(new THREE.BufferAttribute(new T(big), 1)); put(q, 'near', 400); put(g, 'far'); } else put(g, big.length ? 'far' : 'near', big.length ? undefined : 400); }
    for (const n in S) S[n].close(); this.m = {}; return out;
  }
}
/** nothing of these is left to see a few streets away */
const NEAR = /^(kerb|mark|wire|thsign|lot|curb|chain|grate|nam\d)$/;
