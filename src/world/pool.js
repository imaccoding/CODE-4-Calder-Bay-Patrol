// Compact instancing for static things: placement lives in vertex attributes, lists are re-packed as the camera moves
import * as THREE from 'three/webgpu';
import { Fn, attribute, positionGeometry, normalGeometry, positionPrevious, normalLocal, vec3, sin, cos, smoothstep, float } from 'three/tsl';
import { U } from './materials.js';
const cached = new Map(); export const placed = (sway = 0) => { if (!cached.has(sway)) cached.set(sway, place(sway)); return cached.get(sway); };
const place = sway => Fn((_, builder) => {
  const t = attribute('iT', 'vec4'), r = attribute('iR', 'vec2'); const rot = v => vec3(v.x.mul(r.y).add(v.z.mul(r.x)), v.y, v.z.mul(r.y).sub(v.x.mul(r.x)));
  const p = rot(positionGeometry).mul(t.w).add(t.xyz).toVar(); normalLocal.assign(rot(normalGeometry));
  if (sway) { const h = positionGeometry.y, ph = U.t.mul(1.3).add(r.x.mul(5)).add(r.y.mul(3)).add(t.w.mul(9)), a = U.wind.mul(sway).mul(smoothstep(1.2, 8, h)); p.addAssign(vec3(sin(ph).add(sin(ph.mul(2.7).add(h.mul(3))).mul(.35)), sin(ph.mul(1.7)).mul(.3), cos(ph.mul(.83))).mul(a)); }
  if (builder.needsPreviousData?.()) positionPrevious.assign(p); return p;
})();
/** turn any standard material (e.g. from a glTF) into one that reads the pool attributes */
export function poolMat(m, sway) { if (m.isNodeMaterial) { m.positionNode = placed(sway); return m; } const n = new THREE.MeshStandardNodeMaterial(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'roughness', 'metalness', 'alphaTest', 'transparent', 'side', 'opacity', 'emissiveMap']) if (m[k] != null) n[k] = m[k]; if (m.color) n.color.copy(m.color); if (m.normalScale) n.normalScale.copy(m.normalScale); n.positionNode = placed(0); return n; }
export class Pool {
  /** levels: [{parts:[[geo,mat,{cast,order}]], dist}] near -> far; extra: {name:[size, item=>array]}; cap: most of them ever drawn at once (every item when left out) */
  constructor(scene, items, levels, extra = {}, cap = items.length) {
    this.groups = new Map(); this.levels = levels; this.extra = extra; const n = this.cap = Math.max(1, cap); this.root = new THREE.Vector3();
    for (const L of levels) { const mk = s => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; }; L.T = mk(4); L.R = mk(2); L.E = Object.fromEntries(Object.entries(extra).map(([k, [s]]) => [k, mk(s)])); L.meshes = L.parts.map(([geo, mat, o = {}]) => { const g = new THREE.InstancedBufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); g.setIndex(geo.index); g.setAttribute('iT', L.T); g.setAttribute('iR', L.R); for (const k in L.E) if (o.extra !== false) g.setAttribute(k, L.E[k]); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = o.cast ?? true; m.receiveShadow = true; m.matrixAutoUpdate = false; if (o.order) m.renderOrder = o.order; m.visible = false; m.steady = 0; scene.add(m); return m; }); } this.put('', items);
  }
  /** the items of one owner (a city, the countryside); null takes them away */
  put(k, items) { if (!items?.length) { this.groups.delete(k); return; } const bb = [1e9, 1e9, -1e9, -1e9]; for (const i of items) { bb[0] = Math.min(bb[0], i.x); bb[1] = Math.min(bb[1], i.z); bb[2] = Math.max(bb[2], i.x); bb[3] = Math.max(bb[3], i.z); if (i._e) continue; i._s = Math.sin(i.yaw || 0); i._c = Math.cos(i.yaw || 0); i._e = Object.fromEntries(Object.entries(this.extra).map(([k, [, f]]) => [k, f(i)])); } this.groups.set(k, { items, bb }); }
  set(items) { this.put('', items); }
  update(cx, cz, fx, fz, q) {
    const L = this.levels, cnt = L.map(() => 0), far = L[L.length - 1].dist * q, cap = this.cap, ox = Math.round(cx / 256) * 256, oz = Math.round(cz / 256) * 256; let any = 0; /* placed relative to a corner near the camera: single precision is too coarse out in the provinces */
    for (const { items, bb: B } of this.groups.values()) { if (cx < B[0] - far || cx > B[2] + far || cz < B[1] - far || cz > B[3] + far) continue; any = 1;
      for (const it of items) { if (it.off) continue; const dx = it.x - cx, dz = it.z - cz, d2 = dx * dx + dz * dz; if (d2 > far * far) continue; const d = Math.sqrt(d2); if (d > 45 && (dx * fx + dz * fz) < d * .42) continue; let l = 0; while (l < L.length - 1 && d > L[l].dist * q) l++; if (cnt[l] >= cap) continue; const V = L[l], i = cnt[l]++; const t = V.T.array, r = V.R.array, o = i * 4; t[o] = it.x - ox; t[o + 1] = it.y; t[o + 2] = it.z - oz; t[o + 3] = it.s ?? 1; r[i * 2] = it._s; r[i * 2 + 1] = it._c; for (const k in V.E) { const e = it._e[k], A = V.E[k]; if (typeof e === 'number') A.array[i] = e; else for (let j = 0; j < e.length; j++) A.array[i * e.length + j] = e[j]; } } }
    if (!any && this.on === 0) return; this.on = any; const mv = ox !== this.ox || oz !== this.oz; this.ox = ox; this.oz = oz;
    L.forEach((V, l) => { const n = cnt[l]; for (const a of [V.T, V.R, ...Object.values(V.E)]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } for (const m of V.meshes) { m.steady++; m.geometry.instanceCount = n; m.visible = n > 0; if (mv) { m.position.set(ox, 0, oz); m.updateMatrix(); m.updateMatrixWorld(true); this.again = 2; } } });
  }
}
export class Pools { constructor() { this.l = []; this.px = 1e9; this.k = 0; } add(p) { this.l.push(p); return p; } /** everything an owner put down is gone */ clear(k) { for (const p of this.l) p.put(k, null); this.force(); } force() { this.px = 1e9; } update(cam, dir, q) { for (const p of this.l) if (p.again) { p.again--; for (const L of p.levels) for (const m of L.meshes) m.steady++; } /* the shader also wants to know where a moved origin was one picture ago */ const l = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / l, fz = dir.z / l; if (Math.abs(cam.x - this.px) + Math.abs(cam.z - this.pz) < 1.2 && fx * this.fx + fz * this.fz > .997) return; this.px = cam.x; this.pz = cam.z; this.fx = fx; this.fz = fz; for (const p of this.l) p.update(cam.x, cam.z, fx, fz, q); } }
