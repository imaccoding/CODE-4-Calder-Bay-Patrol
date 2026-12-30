// Things that never move are recorded once as GPU command bundles and replayed. three.js still walks through every object of a bundle every frame to look for
// changes; for thousands of walls that costs far more than drawing them, so here one object per shader keeps the shared values fresh and the rest is skipped.
import * as THREE from 'three/webgpu'; import { release } from './util.js';
const all = new Set();
const ORDER = { depth: 0, draw: 1, cast: 2 };
/** a group of still meshes. kind: 'draw' what is seen, 'depth' drawn first to hide what is behind, 'cast' seen by the sun only; far: how many metres away it ends */
export class Still extends THREE.BundleGroup {
  constructor(kind = 'draw', far = Infinity) { super(); this.isStill = true; this.kind = kind; this.far = far; this.o = ORDER[kind]; this.ball = new THREE.Sphere(new THREE.Vector3(), -1); this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false; all.add(this); }
  /** call when everything is inside */
  close() { const b = new THREE.Box3(), q = new THREE.Box3(); this.traverse(o => { if (!o.geometry) return; o.frustumCulled = false; o.geometry.boundingBox || o.geometry.computeBoundingBox(); b.union(q.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); }); if (!b.isEmpty()) b.getBoundingSphere(this.ball); this.touch(); return this; }
  touch() { this.needsUpdate = true; }
  /** gone for good. The meshes are given back one by one: the renderer ties each of them to its material, and the materials live as long as the game */
  drop() { all.delete(this); release(this); this.removeFromParent(); this.dispatchEvent({ type: 'dispose' }); }
}
/** take away a group that holds still parts */
export const dropStill = g => { for (const c of [...g.children]) if (c.isStill) c.drop(); };
export const stats = { drawn: 0, culled: 0, recorded: 0, kept: 0 };
/** how many bundles may be recorded in one picture; the rest wait for the next one, so that turning into a new street never stalls it */
export const budget = { n: 1e9, shaders: 1e9, async: false, scene: null, pending: new Set() };
/** everything that is still being compiled */
export const settled = async () => { while (budget.pending.size) await Promise.all([...budget.pending]); };
/** hide what neither the eye nor the sun can use this picture, before the renderer has to look at it */
const P6 = Array.from({ length: 6 }, () => new Float64Array(4)), vp = new THREE.Matrix4(); let nr = 0;
export function cullStill(cam, sunFar, reach = 1) {
  const e = vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, X = cam.position.x, Y = cam.position.y, Z = cam.position.z; for (let i = 0; i < 6; i++) { const k = i >> 1, s = i & 1 ? -1 : 1, p = P6[i]; for (let j = 0; j < 4; j++) p[j] = i === 4 ? e[j * 4 + 2] : e[j * 4 + 3] + s * e[j * 4 + k]; const l = Math.hypot(p[0], p[1], p[2]) || 1; for (let j = 0; j < 4; j++) p[j] /= l; } nr = 5; /* the far plane never cuts: distance is handled by the streaming */
  for (const g of all) { const b = g.ball, c = b.center, r = b.radius; if (r < 0) { g.visible = false; continue; } if (g.kind === 'cast') { g.visible = Math.hypot(c.x - X, c.z - Z) - r < Math.min(sunFar, g.far); continue; } let v = g.far === Infinity || Math.hypot(c.x - X, c.z - Z) - r < g.far * reach; if (!v) { g.visible = false; continue; } for (let i = 0; i < nr; i++) { const p = P6[i]; if (p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] < -r) { v = false; break; } } g.visible = v; }
}
/* A shader nobody uses at the moment (the last person with hair of that kind went round the corner) is normally thrown away, and writing it again stops the picture for 20 to 40 ms. Here it waits in a list; only the longest unused of a long list goes */
function keepShaders(r) {
  const N = r._nodes.nodeBuilderCache, P = r._pipelines, drop = N.delete.bind(N), pipe = P._releasePipeline.bind(P), prog = P._releaseProgram.bind(P);
  const list = (max, used, gone) => { const L = new Map(); return (k, v) => { L.delete(k); L.set(k, v); if (L.size > max) for (const [a, b] of L) { L.delete(a); if (!used(a, b)) gone(a, b); if (L.size <= max) break; } }; };
  const idleN = list(240, (k, s) => N.get(k) !== s || s.usedTimes > 0, k => drop(k)); N.delete = k => { const s = N.get(k); if (s) idleN(k, s); return !!s; };
  const idleP = list(360, p => p.usedTimes > 0, p => { if (P.caches.get(p.cacheKey) === p) pipe(p); }); P._releasePipeline = p => idleP(p, 1);
  const idleS = list(480, s => s.usedTimes > 0, s => { if (P.programs[s.stage].get(s.code) === s) prog(s); }); P._releaseProgram = s => idleS(s, 1);
}
/* The scene tree is gone through once a picture: matrices are brought up to date, and what can be drawn goes into a plain list. three.js goes through the whole tree, bones and hidden people included, for the eye, for the depth and for every sun map */
const flat = { on: false, n: 0, L: [] }, native = THREE.Object3D.prototype.updateMatrixWorld, ball = new THREE.Sphere();
const take = (o, order) => { const q = flat.L[flat.n] ||= { o: null, order: 0, kind: 0, x: 0, y: 0, z: 0, r: 0, cx: 0, cy: 0, cz: 0 }; flat.n++; q.o = o; q.order = order; q.kind = o.isBundleGroup ? 1 : o.isLight ? 2 : 0; if (q.kind) return; const g = o.geometry; if (g.boundingSphere === null) g.computeBoundingSphere(); const c = ball.center.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); q.cx = c.x; q.cy = c.y; q.cz = c.z; if (!o.frustumCulled) { q.r = Infinity; return; } let s = g.boundingSphere; if (o.boundingSphere !== undefined) { if (o.boundingSphere === null) o.computeBoundingSphere(); s = o.boundingSphere; } ball.copy(s).applyMatrix4(o.matrixWorld); q.x = c.x; q.y = c.y; q.z = c.z; q.r = ball.radius; };
function sweep(o, force, order, done, cam) {
  if (!o.visible) { /* found again by itself when it is shown: only what is not worked out afresh each time must not miss a move */ if (!done && !o.matrixAutoUpdate && (force || o.matrixWorldNeedsUpdate)) o.updateMatrixWorld(force); return; }
  if (!done) { if (o.isStill) { /* put in its place when it was closed */ } else if (o.updateMatrixWorld !== native && !o.isSkinnedMesh) { o.updateMatrixWorld(force); done = true; } else { if (o.matrixAutoUpdate) o.updateMatrix(); if (o.matrixWorldNeedsUpdate || force) { if (o.matrixWorldAutoUpdate || !o.parent) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); } o.matrixWorldNeedsUpdate = false; force = true; } if (o.isSkinnedMesh) o.bindMode === THREE.AttachedBindMode ? o.bindMatrixInverse.copy(o.matrixWorld).invert() : o.bindMatrixInverse.copy(o.bindMatrix).invert(); } }
  if (o.isGroup) order = o.renderOrder; if (o.isBundleGroup) { take(o, order); return; } if (o.isMesh || o.isLight || o.isLine || o.isPoints) take(o, order); else if (o.isLOD && o.autoUpdate) o.update(cam);
  const C = o.children; for (let i = 0, l = C.length; i < l; i++) sweep(C[i], force, order, done, cam);
}
/** draw one picture with f, going through the scene only once */
export function picture(scene, cam, f) { flat.n = 0; flat.scene = scene; sweep(scene, false, 0, false, cam); flat.on = true; try { return f(); } finally { flat.on = false; for (let i = flat.n; i < flat.L.length && flat.L[i].o; i++) flat.L[i].o = null; } }
const meets = (P, b) => { const c = b.center; if (b.radius < 0) return false; for (let k = 0; k < 6; k++) { const p = P[k], a = p.normal; if (a.x * c.x + a.y * c.y + a.z * c.z + p.constant < -b.radius) return false; } return true; };
function flatten(r) {
  const D = r.drawingPipeline, slow = D.project;
  D.project = function (o, cam, order, L, clip) {
    if (!flat.on || o !== flat.scene) return slow.call(this, o, cam, order, L, clip); const P = this._frustum.planes, sun = cam.layers.isEnabled(2), M = this._projScreenMatrix.elements;
    for (let i = 0; i < flat.n; i++) {
      const q = flat.L[i], m = q.o; if (q.kind === 1) { if (m.isStill && (sun !== (m.kind === 'cast') || !meets(P, m.ball))) { stats.culled++; continue; } slow.call(this, m, cam, q.order, L, clip); continue; } if (!m.layers.test(cam.layers)) continue; if (q.kind === 2) { L.pushLight(m); continue; } if (sun && !m.castShadow) continue;
      if (q.r !== Infinity) { let out = false; for (let k = 0; k < 6; k++) { const p = P[k], a = p.normal; if (a.x * q.x + a.y * q.y + a.z * q.z + p.constant < -q.r) { out = true; break; } } if (out) continue; }
      const z = M[2] * q.cx + M[6] * q.cy + M[10] * q.cz + M[14], g = m.geometry, A = m.material; if (Array.isArray(A)) { for (const s of g.groups) { const a = A[s.materialIndex]; if (a?.visible) this.pushRenderItem(L, m, g, a, q.order, z, s, clip); } } else if (A.visible) this.pushRenderItem(L, m, g, A, q.order, z, null, clip);
    }
  };
}
export function installStill(r) {
  flatten(r); keepShaders(r);
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), fresh = new WeakMap(), nodes = r._nodes, binds = r._bindings, back = r.backend, slow = r._renderBundle; let left = 0, frame = -1, late = false; const NF = nodes.nodeFrame;
  /* a thing thrown away before it was ever drawn (its shader was still waiting its turn) has nothing to give back. three.js would write the shader now, between pictures and so for the wrong kind of target; kept and handed to the next one of its kind, that one is never seen */
  const built = o => nodes.has(o) && nodes.get(o).nodeBuilderState !== undefined, unbind = binds.deleteForRender.bind(binds), unattr = r._geometries.deleteNodeAttributes.bind(r._geometries);
  binds.deleteForRender = o => { if (built(o)) unbind(o); }; r._geometries.deleteNodeAttributes = o => { if (built(o)) unattr(o); };
  /* objects outside a bundle that seldom change carry a number in .steady: while it stays the same only the shared values are kept fresh, once per shader and pass */
  const look = nodes.needsRefresh.bind(nodes), had = new WeakMap(); nodes.needsRefresh = o => { const v = o.object.steady; if (v === undefined) return look(o); const s = o.getNodeBuilderState(), id = NF.renderId, k = v; if (had.get(o) !== k) { look(o); had.set(o, k); fresh.set(s, id); return 2; } if (fresh.get(s) === id) return 0; fresh.set(s, id); return 1; };
  r._renderBundle = function (B, scene, lights) {
    const g = B.bundleGroup; if (!g.isStill) return slow.call(this, B, scene, lights); const pass = NF.renderId, old = late, ctx = this._currentRenderContext, rb = this._bundles.get(g, B.camera, ctx), d = back.get(rb);
    if (!old && this._bundleNeedsUpdate(g, d)) { stats.recorded++; slow.call(this, B, scene, lights); d.seen = g.version; const m = new Map(); for (const o of d.renderObjects) { const s = o.getNodeBuilderState(); if (!m.has(s)) m.set(s, o); } d.reps = [...m]; for (const [s] of d.reps) fresh.set(s, pass); return; }
    for (const [s, o] of d.reps) { if (fresh.get(s) === pass) continue; fresh.set(s, pass); o.camera = B.camera; /* all sun maps share these objects: without this the near one is drawn as the far one sees it */ nodes.updateBefore(o); nodes.updateForRender(o); binds.updateSharedForRender(o); nodes.updateAfter(o); }
    back.addBundle(ctx, rb);
  };
  /* a shader that is new in play: at most one is written per picture, and the graphics driver compiles it on the side; the object appears a moment later instead of stopping the game */
  const direct = r._renderObjectDirect, P = r._pipelines, sink = { push(p) { budget.pending.add(p); p.finally(() => budget.pending.delete(p)); } }; let made = 0, at = -1;
  P.updateForRender = o => P.getForRender(o, budget.async && o.scene === budget.scene ? sink : null);
  r._renderObjectDirect = function (object, material, scene, camera, lights, group, clip, pass) {
    if (budget.shaders < 1e6 && scene === budget.scene) { const o = this._objects.get(object, material, scene, camera, lights, this._currentRenderContext, clip, pass); if (nodes.get(o).nodeBuilderState === undefined && !nodes.nodeBuilderCache.has(o.initialCacheKey)) { const f = this.info.frame; if (f !== at) { at = f; made = 0; } if (made >= budget.shaders) { if (this._currentRenderBundle !== null) back.get(this._currentRenderBundle).version = -1; return; } made++; } }
    return direct.call(this, object, material, scene, camera, lights, group, clip, pass);
  };
  /* cut-out shadows (hair, lashes): the same for everybody whose material belongs to a family */
  const cut = r._getShadowNodes.bind(r), cuts = new Map(); r._getShadowNodes = m => { const k = m.family; if (!k) return cut(m); if (!cuts.has(k)) cuts.set(k, cut(m)); return cuts.get(k); };
  /* what is drawn first to hide things behind it must wait until its own colours can be drawn, or it stands there as a black shape */
  const whole = (self, g, cam, ctx) => { for (const s of g.parent.children) if (s.isStill && s.kind === 'draw' && s.part === 'far' && self._bundleNeedsUpdate(s, back.get(self._bundles.get(s, cam, ctx)))) return false; return true; };
  r._renderBundles = function (L, scene, lights) {
    const ctx = this._currentRenderContext, f = this.info.frame; if (f !== frame) { frame = f; left = budget.n; stats.drawn = stats.culled = stats.recorded = stats.kept = 0; }
    const cam = L[0].camera, sun = cam.layers.isEnabled(2), e = cam.matrixWorld.elements; pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pv, cam.coordinateSystem, cam.reversedDepth);
    const see = L.filter(B => { const g = B.bundleGroup; if (!g.isStill) return true; if (sun !== (g.kind === 'cast') || g.ball.radius < 0 || !fr.intersectsSphere(g.ball)) return false; const c = g.ball.center; g.d = Math.max(0, Math.hypot(c.x - e[12], c.z - e[14]) - g.ball.radius); return true; }); stats.culled += L.length - see.length; if (!sun) see.sort((a, b) => a.bundleGroup.o - b.bundleGroup.o || a.bundleGroup.d - b.bundleGroup.d);
    for (const B of see) { const g = B.bundleGroup; if (g.kind === 'depth' && g.parent && !whole(this, g, B.camera, ctx)) continue; const d = back.get(this._bundles.get(g, B.camera, ctx)); late = false; if (g.isStill && this._bundleNeedsUpdate(g, d)) { /* one that only waits for a shader is shown as it was: what has been seen must not go out */ if (left <= 0) { stats.kept++; if (d.version !== -1 || d.seen !== g.version || d.drawingPipeline !== this.drawingPipeline) continue; late = true; } else left--; } stats.drawn++; this._renderBundle(B, scene, lights); }
    /* play them now: left to the end of the pass they would cover glass, smoke and rain that has been drawn by then */
    const c = back.get(ctx); if (c.renderBundles?.length && c.currentPass?.executeBundles) { c.currentPass.executeBundles(c.renderBundles); c.renderBundles.length = 0; c.currentSets = { attributes: {}, bindingGroups: [], pipeline: null, index: null }; }
  };
}
