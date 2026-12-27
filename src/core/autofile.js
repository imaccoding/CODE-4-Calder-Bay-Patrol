// Reads the vehicle files made by tools/autos.mjs
import * as THREE from 'three/webgpu';
/** front and back: from which distance off the middle the lamps have to do the blinking (99: there are proper ones) */
export function lampPlaces(g) { const p = g.attributes.position, m = g.attributes.vm, r = { hx: 0, tx: 0, f: 0, b: 0, drl: 0 }; for (let i = 0; i < p.count; i++) { const k = Math.round(m.getZ(i) * 255); if (!k) continue; const x = Math.abs(p.getX(i)), z = p.getZ(i); if (k === 3) z > 0 ? r.f++ : r.b++; else if (z > 0 && (k === 1 || k === 5)) r.hx = Math.max(r.hx, x); else if (z < 0 && (k === 2 || k === 6)) r.tx = Math.max(r.tx, x); if (k === 5) r.drl = 1; } return new THREE.Vector4(r.f > 2 ? 99 : r.hx - .17, r.b > 2 ? 99 : r.tx - .17, 0, r.drl); }
const V3 = (b, o, n, e) => { const q = new Uint16Array(b, o + e.p, n * 4), a = new Float32Array(n * 3), s = e.size, m = e.min; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = m[k] + q[i * 4 + k] / 65535 * s[k]; return a; };
/** file -> { geo: { body, glass, wheelL … }, far: { body: [near, middle, far], … }, … } */
export function parseAuto(b, h, o) {
  h.geo = {}; h.far = {}; for (const [k, e] of Object.entries(h.parts)) { const n = e.nv, A = { position: new THREE.BufferAttribute(V3(b, o, n, e), 3), normal: new THREE.BufferAttribute(new Int8Array(b, o + e.n, n * 4), 4, true), vc: new THREE.BufferAttribute(new Uint8Array(b, o + e.c, n * 4), 4, true), vm: new THREE.BufferAttribute(new Uint8Array(b, o + e.m, n * 4), 4, true) }; if (e.u !== undefined) A.uv = new THREE.BufferAttribute(new Uint16Array(b, o + e.u, n * 2), 2, true);
    const G = e.ix.map(([f, c]) => { const g = new THREE.BufferGeometry(); for (const a in A) g.setAttribute(a, A[a]); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + f, c), 1)); return g; }); G[0].computeBoundingSphere(); G[0].computeBoundingBox(); for (const g of G) { g.boundingSphere = G[0].boundingSphere; g.boundingBox = G[0].boundingBox; } h.geo[k] = G[0]; h.far[k] = G.slice(1); }
  if (h.bike) h.size = [Math.max(h.size[0], .74), Math.max(h.size[1], 1.65), h.size[2]]; /* with somebody on it */ h.pack = 'a'; h.lamp = lampPlaces(h.geo.body); return h;
}
