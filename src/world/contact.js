// Soft dark under feet, tyres, pole bases and pots. Street lamps cast no shadows here (their light is baked into a map), and without this people and parked cars seem to
// stand a little above the ground. One draw for what never moves, one for people and cars
import * as THREE from 'three/webgpu';
import { attribute, positionGeometry, cameraPosition, vec3, vec4, float, abs, max, min, length, smoothstep, sin, cos, varying, mrt } from 'three/tsl';
import { uniform } from '../core/shared.js'; import { G } from '../core/ctx.js'; import { groundH } from './layout.js'; import { inTown } from './nightlook.js';

const strength = uniform(1), LIFT = .023; /* above paving laid over the ground, such as the police lot and its bay lines */
/* half width, half length, darkness, roundness (1 an ellipse, less a box with rounded corners) of what stands on the street; things without an entry hang, or stand inside */
const FOOT = {
  light: [.3, .3, .6, 1], pole: [.34, .34, .6, 1], mast: [.34, .34, .6, 1], sign: [.14, .14, .5, 1], blade: [.14, .14, .5, 1], planter: [.72, .72, .55, .5], pots: [.55, .4, .5, .7], trash: [.38, .38, .55, 1],
  bin: [.42, .42, .55, .8], cabinet: [.6, .42, .55, .45], cart: [.72, 1.05, .45, .5], spirit: [.5, .5, .55, .6], potted_plant_01: [.32, .32, .55, 1], potted_plant_02: [.38, .38, .55, 1], dining_chair_02: [.36, .36, .4, .8],
  table: [.55, .55, .4, .8], wooden_picnic_table: [1, 1, .4, .5], cardboard_box_01: [.36, .36, .5, .5], brolly: [.25, .25, .5, 1],
};
/** vertical shade on a wall: darkest along its upper edge, gone at the lower one */
class Shade extends THREE.Mesh {
  constructor(scene, cap) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, -1, 0, -1, -1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); const at = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), a = at(), b = at(); g.setAttribute('sA', a); g.setAttribute('sB', b);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); const A = attribute('sA', 'vec4'), B = attribute('sB', 'vec4'), L = positionGeometry, lx = L.x.mul(B.x); m.positionNode = vec3(A.x.add(lx.mul(cos(A.w))), A.y.add(L.y.mul(B.y)), A.z.sub(lx.mul(sin(A.w))));
    const q = varying(vec3(L.x, L.y, B.x), 'shadeQ'), dark = varying(B.z, 'shadeK'), fall = smoothstep(0, 1, q.y.add(1)), ends = smoothstep(0, .25, abs(q.x).oneMinus().mul(q.z));
    m.colorNode = vec3(0); m.opacityNode = fall.mul(fall.mul(.5).add(.5)).mul(ends).mul(dark).mul(strength); m.mrtNode = mrt({ normal: vec4(0), metalrough: vec4(0), velocity: vec4(0) });
    super(g, m); this.name = 'shade'; this.frustumCulled = false; this.renderOrder = 1; this.visible = false; this.a = a; this.b = b; this.cap = cap; scene.add(this);
  }
  set(L) { const n = Math.min(L.length, this.cap); for (let i = 0; i < n; i++) { const q = L[i]; this.a.array.set([q.x, q.y, q.z, q.yaw], i * 4); this.b.array.set([q.w, q.h, q.dark, 0], i * 4); } this.a.needsUpdate = this.b.needsUpdate = true; this.geometry.instanceCount = n; this.visible = n > 0; }
}
class Blobs {
  constructor(scene, cap, name) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('cA'); this.b = at('cB'); this.cap = cap; this.n = 0;
    /* only the colour of the ground is darkened: what is written about its surface stays, or reflections and occlusion would show holes */
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); const A = attribute('cA', 'vec4'), B = attribute('cB', 'vec4'), L = positionGeometry, s = sin(A.w), c = cos(A.w), lx = L.x.mul(B.x), lz = L.z.mul(B.y);
    m.positionNode = vec3(A.x.add(lx.mul(c)).add(lz.mul(s)), A.y, A.z.sub(lx.mul(s)).add(lz.mul(c)));
    const q = varying(L.xz, 'contactQ'), R = varying(B.w, 'contactR'), k = varying(B.z.mul(float(1).sub(smoothstep(40, 65, length(A.xz.sub(cameraPosition.xz))))), 'contactK');
    const d = abs(q).sub(float(1).sub(R)), sdf = length(max(d, 0)).add(min(max(d.x, d.y), 0)).sub(R);
    m.colorNode = vec3(0); m.opacityNode = float(1).sub(smoothstep(min(R, .75).negate(), 0, sdf)).mul(k).mul(strength); m.mrtNode = mrt({ normal: vec4(0), metalrough: vec4(0), velocity: vec4(0) });
    const me = this.mesh = new THREE.Mesh(g, m); me.name = name; me.frustumCulled = false; me.renderOrder = 1; me.visible = false; scene.add(me);
  }
  add(x, y, z, yaw, hx, hz, dark, round) { const i = this.n; if (i >= this.cap) return; this.n++; this.a.array.set([x, y + LIFT, z, yaw], i * 4); this.b.array.set([hx, hz, dark, round], i * 4); }
  end() { const m = this.mesh, n = this.n; m.visible = n > 0; m.geometry.instanceCount = n; for (const a of [this.a, this.b]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * 4); a.needsUpdate = true; } } this.n = 0; }
}
export class Contact {
  constructor(scene, world) { this.world = world; this.still = new Blobs(scene, 900, 'contact-still'); this.live = new Blobs(scene, 500, 'contact-live'); this.walls = new Shade(scene, 64); this.x = this.z = 1e9; this.t = 0; }
  /** a body on wheels: a soft patch under the floor pan and a harder one under each tyre */
  car(B, x, y, z, yaw, size, wheels, bike, near) {
    const c = Math.cos(yaw), s = Math.sin(yaw); B.add(x, y, z, yaw, bike ? .34 : size[0] * .54, size[2] * (bike ? .5 : .52), bike ? .45 : .6, bike ? .9 : .42);
    if (near) for (const w of wheels || []) B.add(x + w[0] * c + w[2] * s, y + .001, z - w[0] * s + w[2] * c, yaw, bike ? .09 : .22, bike ? .2 : .36, .62, 1);
  }
  /** everything of a city that stays where it is, listed once */
  list(I) {
    const L = []; for (const c of I.chunks.values()) for (const p of c.p) { const f = FOOT[p.kind]; if (f) L.push({ x: p.x, z: p.z, yaw: p.yaw || 0, f }); }
    for (const t of I.trees) { const r = .55 * (t.s || 1); L.push({ x: t.x, z: t.z, yaw: 0, f: [r, r, .55, 1] }); }
    for (const b of I.bikes) L.push({ x: b.x, z: b.z, yaw: b.yaw, y: b.y, f: [.34, .95, .5, .8] });
    for (const q of I.hyd || []) L.push({ x: q.x, z: q.z, yaw: 0, f: [.3, .3, .55, 1] });
    for (const k in this.world.cars) { const P = this.world.cars[k]; if (k === 'wave' || k === 'scooter') continue; for (const p of P.groups.get(I.r.id)?.items || []) L.push({ x: p.x, z: p.z, yaw: p.yaw, y: p.y, p, size: P.size, wheels: P.wheels }); }
    for (const q of L) q.y ??= groundH(q.x, q.z); L.push(...(I.feet || [])); return L;
  }
  stand(x, z) {
    for (const I of this.world.cities.isles) { if (!I.done || !I.r.in(x, z)) continue; for (const q of I.contact ||= this.list(I)) { const d = Math.hypot(q.x - x, q.z - z); if (d > 60) continue; if (q.p) { if (!q.p.off) this.car(this.still, q.x, q.y, q.z, q.yaw, q.size, q.wheels, false, d < 40); } else this.still.add(q.x, q.y, q.z, q.yaw, q.f[0], q.f[1], q.f[2], q.f[3]); } }
    this.still.end(); const W = []; for (const I of this.world.cities.isles) if (I.done) for (const q of I.shade || []) if (Math.hypot(q.x - x, q.z - z) < 90) W.push(q); this.walls.set(W);
  }
  person(a, x, z) {
    if (Math.abs(a.x - x) > 55 || Math.abs(a.z - z) > 55) return; const lie = a.lie > .5, sit = /sit|crouch|kneel/.test(a.pose || a.base || a.clip || '');
    this.live.add(a.x, a.y, a.z, a.yaw, lie ? .42 : sit ? .5 : .36, lie ? .95 : sit ? .5 : .36, lie ? .5 : .74, 1);
  }
  update(dt, camera) {
    const x = camera.position.x, z = camera.position.z, on = G.place === 'world' && inTown(x, z); if (!on) { this.still.mesh.visible = this.live.mesh.visible = this.walls.visible = false; this.x = 1e9; return; }
    strength.value = .6 + .4 * G.sky.night;
    if ((this.t -= dt) < 0 || Math.hypot(x - this.x, z - this.z) > 5) { this.t = 2; this.x = x; this.z = z; this.stand(x, z); }
    for (const a of G.actors) if (a.obj.visible && a.obj.parent && !a.inCar) this.person(a, x, z);
    for (const a of G.peds.list) if (a.obj.visible && !a.inCar && !G.actors.includes(a)) this.person(a, x, z);
    for (const a of G.peds.crowd.feet) this.person(a, x, z);
    const P = G.player; if (P && !P.car && P.a.obj.visible) this.live.add(P.a.x, Math.min(P.a.y, groundH(P.a.x, P.a.z) + .02), P.a.z, P.a.yaw, .36, .36, .74, 1);
    for (const V of [G.drive, ...(G.standing || []), ...(G.traffic?.cars || [])]) { if (!V || V.hidden || !V.mesh?.h || !V.mesh.obj.visible) continue; const d = Math.hypot(V.x - x, V.z - z); if (d < 65) this.car(this.live, V.x, V.y, V.z, V.yaw, V.mesh.h.size, V.mesh.h.wheels, V.mesh.bike, d < 40); }
    this.live.end();
  }
}
