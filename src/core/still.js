// Things that never move are recorded once as GPU command bundles and replayed. three.js still walks through every object of a bundle every frame to look for
// changes; for thousands of walls that costs far more than drawing them, so here one object per shader keeps the shared values fresh and the rest is skipped.
import * as THREE from 'three/webgpu'; import { release } from './util.js';
const all = new Set();
const ORDER = { depth: 0, draw: 1, cast: 2 };
/** a group of still meshes. kind: 'draw' what is seen, 'depth' drawn first to hide what is behind, 'cast' seen by the sun only */
export class Still extends THREE.BundleGroup {
  constructor(kind = 'draw') { super(); this.isStill = true; this.kind = kind; this.o = ORDER[kind]; this.ball = new THREE.Sphere(new THREE.Vector3(), -1); this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false; all.add(this); }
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
export function cullStill(cam, sunFar) {
  const e = vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, X = cam.position.x, Y = cam.position.y, Z = cam.position.z; for (let i = 0; i < 6; i++) { const k = i >> 1, s = i & 1 ? -1 : 1, p = P6[i]; for (let j = 0; j < 4; j++) p[j] = i === 4 ? e[j * 4 + 2] : e[j * 4 + 3] + s * e[j * 4 + k]; const l = Math.hypot(p[0], p[1], p[2]) || 1; for (let j = 0; j < 4; j++) p[j] /= l; } nr = 5; /* the far plane never cuts: distance is handled by the streaming */
  for (const g of all) { const b = g.ball, c = b.center, r = b.radius; if (r < 0) { g.visible = false; continue; } if (g.kind === 'cast') { g.visible = Math.hypot(c.x - X, c.z - Z) - r < sunFar; continue; } let v = true; for (let i = 0; i < nr; i++) { const p = P6[i]; if (p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] < -r) { v = false; break; } } g.visible = v; }
}
export function installStill(r) {
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), fresh = new WeakMap(), nodes = r._nodes, binds = r._bindings, back = r.backend, slow = r._renderBundle; let left = 0, frame = -1, late = false; const NF = nodes.nodeFrame;
  /* objects outside a bundle that seldom change carry a number in .steady: while it stays the same only the shared values are kept fresh, once per shader and pass */
  const look = nodes.needsRefresh.bind(nodes), had = new WeakMap(); nodes.needsRefresh = o => { const v = o.object.steady; if (v === undefined) return look(o); const s = o.getNodeBuilderState(), id = NF.renderId, k = v; if (had.get(o) !== k) { look(o); had.set(o, k); fresh.set(s, id); return 2; } if (fresh.get(s) === id) return 0; fresh.set(s, id); return 1; };
  r._renderBundle = function (B, scene, lights) {
    const g = B.bundleGroup; if (!g.isStill) return slow.call(this, B, scene, lights); const pass = NF.renderId, old = late, ctx = this._currentRenderContext, rb = this._bundles.get(g, B.camera, ctx), d = back.get(rb);
    if (!old && this._bundleNeedsUpdate(g, d)) { stats.recorded++; slow.call(this, B, scene, lights); d.seen = g.version; const m = new Map(); for (const o of d.renderObjects) { const s = o.getNodeBuilderState(); if (!m.has(s)) m.set(s, o); } d.reps = [...m]; for (const [s] of d.reps) fresh.set(s, pass); return; }
    for (const [s, o] of d.reps) { if (fresh.get(s) === pass) continue; fresh.set(s, pass); nodes.updateBefore(o); nodes.updateForRender(o); binds.updateSharedForRender(o); nodes.updateAfter(o); }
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
  r._renderBundles = function (L, scene, lights) {
    const ctx = this._currentRenderContext, f = this.info.frame; if (f !== frame) { frame = f; left = budget.n; stats.drawn = stats.culled = stats.recorded = stats.kept = 0; }
    const cam = L[0].camera, sun = cam.layers.isEnabled(2), e = cam.matrixWorld.elements; pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pv, cam.coordinateSystem, cam.reversedDepth);
    const see = L.filter(B => { const g = B.bundleGroup; if (!g.isStill) return true; if (sun !== (g.kind === 'cast') || g.ball.radius < 0 || !fr.intersectsSphere(g.ball)) return false; const c = g.ball.center; g.d = Math.max(0, Math.hypot(c.x - e[12], c.z - e[14]) - g.ball.radius); return true; }); stats.culled += L.length - see.length; if (!sun) see.sort((a, b) => a.bundleGroup.o - b.bundleGroup.o || a.bundleGroup.d - b.bundleGroup.d);
    for (const B of see) { const g = B.bundleGroup, d = back.get(this._bundles.get(g, B.camera, ctx)); late = false; if (g.isStill && this._bundleNeedsUpdate(g, d)) { /* one that only waits for a shader is shown as it was: what has been seen must not go out */ if (left <= 0) { stats.kept++; if (d.version !== -1 || d.seen !== g.version || d.drawingPipeline !== this.drawingPipeline) continue; late = true; } else left--; } stats.drawn++; this._renderBundle(B, scene, lights); }
    /* play them now: left to the end of the pass they would cover glass, smoke and rain that has been drawn by then */
    const c = back.get(ctx); if (c.renderBundles?.length && c.currentPass?.executeBundles) { c.currentPass.executeBundles(c.renderBundles); c.renderBundles.length = 0; c.currentSets = { attributes: {}, bindingGroups: [], pipeline: null, index: null }; }
  };
}
