// Compact instancing for static things: placement lives in vertex attributes, lists are re-packed as the camera moves
import * as THREE from 'three/webgpu';
import { Fn, attribute, positionGeometry, normalGeometry, positionPrevious, normalLocal, vec3, sin, cos, smoothstep, float } from 'three/tsl';
import { U } from './materials.js';
export const placed = (sway = 0) => Fn((_, builder) => {
  const t = attribute('iT', 'vec4'), r = attribute('iR', 'vec2'); const rot = v => vec3(v.x.mul(r.y).add(v.z.mul(r.x)), v.y, v.z.mul(r.y).sub(v.x.mul(r.x)));
  const p = rot(positionGeometry).mul(t.w).add(t.xyz).toVar(); normalLocal.assign(rot(normalGeometry));
  if (sway) { const h = positionGeometry.y, ph = U.t.mul(1.3).add(p.x.mul(.7)).add(p.z.mul(.9)), a = U.wind.mul(sway).mul(smoothstep(1.2, 8, h)); p.addAssign(vec3(sin(ph).add(sin(ph.mul(2.7).add(h.mul(3))).mul(.35)), sin(ph.mul(1.7)).mul(.3), cos(ph.mul(.83))).mul(a)); }
  if (builder.needsPreviousData?.()) positionPrevious.assign(p); return p;
})();
/** turn any standard material (e.g. from a glTF) into one that reads the pool attributes */
export function poolMat(m, sway) { if (m.isNodeMaterial) { m.positionNode = placed(sway); return m; } const n = new THREE.MeshStandardNodeMaterial(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'roughness', 'metalness', 'alphaTest', 'transparent', 'side', 'opacity', 'emissiveMap']) if (m[k] != null) n[k] = m[k]; if (m.color) n.color.copy(m.color); if (m.normalScale) n.normalScale.copy(m.normalScale); n.positionNode = placed(0); return n; }
export class Pool {
  /** levels: [{parts:[[geo,mat,{cast,order}]], dist}] near -> far; extra: {name:[size, item=>array]} */
  constructor(scene, items, levels, extra = {}) {
    this.items = items; this.n = items.length; const n = this.n; this.bb = [1e9, 1e9, -1e9, -1e9]; for (const i of items) { this.bb[0] = Math.min(this.bb[0], i.x); this.bb[1] = Math.min(this.bb[1], i.z); this.bb[2] = Math.max(this.bb[2], i.x); this.bb[3] = Math.max(this.bb[3], i.z); } this.levels = levels; for (const it of items) { it._s = Math.sin(it.yaw || 0); it._c = Math.cos(it.yaw || 0); it._e = Object.fromEntries(Object.entries(extra).map(([k, [, f]]) => [k, f(it)])); }
    for (const L of levels) { const mk = s => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; }; L.T = mk(4); L.R = mk(2); L.E = Object.fromEntries(Object.entries(extra).map(([k, [s]]) => [k, mk(s)])); L.meshes = L.parts.map(([geo, mat, o = {}]) => { const g = new THREE.InstancedBufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); g.setIndex(geo.index); g.setAttribute('iT', L.T); g.setAttribute('iR', L.R); for (const k in L.E) if (o.extra !== false) g.setAttribute(k, L.E[k]); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = o.cast ?? true; m.receiveShadow = true; m.matrixAutoUpdate = false; if (o.order) m.renderOrder = o.order; m.visible = false; scene.add(m); return m; }); }
  }
  update(cx, cz, fx, fz, q) {
    const L = this.levels, cnt = L.map(() => 0); const far = L[L.length - 1].dist * q, B = this.bb; if (cx < B[0] - far || cx > B[2] + far || cz < B[1] - far || cz > B[3] + far) { if (this.on !== 0) for (const V of L) for (const m of V.meshes) m.visible = false; this.on = 0; return; } this.on = 1;
    for (const it of this.items) { if (it.off) continue; const dx = it.x - cx, dz = it.z - cz, d2 = dx * dx + dz * dz; if (d2 > far * far) continue; const d = Math.sqrt(d2); if (d > 45 && (dx * fx + dz * fz) < d * .42) continue; let l = 0; while (l < L.length - 1 && d > L[l].dist * q) l++; const V = L[l], i = cnt[l]++; const t = V.T.array, r = V.R.array, o = i * 4; t[o] = it.x; t[o + 1] = it.y; t[o + 2] = it.z; t[o + 3] = it.s ?? 1; r[i * 2] = it._s; r[i * 2 + 1] = it._c; for (const k in V.E) { const e = it._e[k], A = V.E[k]; if (typeof e === 'number') A.array[i] = e; else for (let j = 0; j < e.length; j++) A.array[i * e.length + j] = e[j]; } }
    L.forEach((V, l) => { const n = cnt[l]; for (const a of [V.T, V.R, ...Object.values(V.E)]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } for (const m of V.meshes) { m.geometry.instanceCount = n; m.visible = n > 0; } });
  }
}
export class Pools { constructor() { this.l = []; this.px = 1e9; this.k = 0; } add(p) { this.l.push(p); return p; } force() { this.px = 1e9; } update(cam, dir, q) { const l = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / l, fz = dir.z / l; if (Math.abs(cam.x - this.px) + Math.abs(cam.z - this.pz) < 1.2 && fx * this.fx + fz * this.fz > .997) return; this.px = cam.x; this.pz = cam.z; this.fx = fx; this.fz = fz; for (const p of this.l) p.update(cam.x, cam.z, fx, fz, q); } }
