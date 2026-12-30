// City night lighting: every lamp is baked into one top-down irradiance map that all lit materials read
import * as THREE from 'three/webgpu';
import { texture, positionWorld, positionLocal, normalWorld, vec2, vec3, vec4, float, smoothstep, clamp, max, mix, exp, attribute, varying, length, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, mrt, If, dot, inverseSqrt } from 'three/tsl'; import { uniform } from '../core/shared.js'; import { G } from '../core/ctx.js';
/** two maps are read at once: where the camera is, and the next nearest */
export const lampRect = [uniform(new THREE.Vector4(1e6, 1e6, 1, 1)), uniform(new THREE.Vector4(1e6, 1e6, 1, 1))];
export const lampGain = [uniform(0), uniform(0)];
export const DARK = { x0: 1e6, z0: 1e6, w: 1, h: 1, st: 1 };
/** Two textures as large as the largest city. They stay the same for the whole game and only what is in them changes: every wall and road is recorded with them, and another texture
 *  would mean recording the whole town again, which leaves it black for several pictures */
export class LampMapLight extends THREE.Light {
  constructor(W, H) { super(0xffffff, 1); this.isLampMapLight = true; this.type = 'LampMapLight'; this.W = W; this.H = H; const none = new Uint16Array(W * H * 4); this.tex = [0, 1].map(() => { const t = new THREE.DataTexture(none, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; }); this.maps = this.tex.map(t => texture(t)); this.m0 = this.m1 = DARK; this.on = [DARK, DARK]; this.row = [0, 0]; this.now = 1; }
  /** slot k is to show map m ({ data, W, H, x0, z0, w, h, st }), null: dark */
  show(k, m) { m ||= DARK; if (this['m' + k] === m) return; this['m' + k] = m; this.row[k] = 0; }
  /** the old light fades, the new map is written a strip a picture, the new light comes up; at once while .now lasts (seconds; after a journey behind a black screen) */
  update(dt) {
    const now = this.now > 0; this.now -= dt; for (const k of [0, 1]) { const m = this['m' + k], g = lampGain[k]; if (this.on[k] === m) { g.value = now ? 1 : Math.min(1, g.value + dt * 1.2); continue; }
      if (!now && g.value > 0) { g.value = Math.max(0, g.value - dt * 3); continue; } g.value = 0; if (m !== DARK) { this.on[k] = null; do this.write(k, m); while (now && this.row[k] < this.H); if (this.row[k] < this.H) continue; }
      this.on[k] = m; lampRect[k].value.set(m.x0, m.z0, this.W * m.st, this.H * m.st); }
  }
  write(k, m) {
    const B = G.r.backend, t = this.tex[k], W = this.W, y = this.row[k], n = Math.min(128, this.H - y), b = this.buf ||= new Uint16Array(W * 128 * 4); if (!B.get(t).texture) G.r.initTexture(t); b.fill(0); for (let i = 0; i < n && y + i < m.H; i++) b.set(m.data.subarray((y + i) * m.W * 4, (y + i + 1) * m.W * 4), i * W * 4);
    B.device.queue.writeTexture({ texture: B.get(t).texture, origin: { x: 0, y } }, b, { bytesPerRow: W * 8 }, { width: W, height: n }); this.row[k] = y + n;
  }
}
export const lampPower = uniform(0);
class LampMapNode extends THREE.AnalyticLightNode {
  static get type() { return 'LampMapNode'; }
  setup(builder) {
    const n = normalWorld, p = positionWorld.add(n.mul(vec3(.9, 0, .9))); const rd = k => this.light.maps[k].sample(p.xz.sub(lampRect[k].xy).div(lampRect[k].zw)).mul(lampGain[k]); const s = rd(0).add(rd(1)).toVar();
    const up = n.y.mul(.5).add(.5); const w = mix(float(.1), float(1), up.mul(up)).add(n.y.abs().oneMinus().mul(.22)); const fall = smoothstep(12.5, 4.5, positionWorld.y).mul(.94).add(.06);
    builder.context.irradiance.addAssign(s.rgb.mul(w).mul(fall).mul(lampPower));
    /* warm light out of the shop doors: on the pavement, a little of it on the road, none on people or cars, nor on blades of grass, which glowed by it */
    if (builder.material.type !== 'LeafMaterial') { const ground = smoothstep(.75, .93, n.y).mul(smoothstep(.75, .4, positionWorld.y)).mul(mix(float(.35), float(1), smoothstep(.03, .09, positionWorld.y))); builder.context.irradiance.addAssign(vec3(1, .76, .48).mul(s.a).mul(ground).mul(4).mul(lampPower)); }
  }
}
LampMapLight.registerNode ? LampMapLight.registerNode(LampMapNode) : 0;
/** rect in metres, st metres per texel; a generator, so that a city can be lit a slice at a time while the game runs */
export function* bakeLamps(lamps, rect, st = 2) {
  const X0 = rect.x0, Z0 = rect.z0, W = Math.ceil(rect.w / st), H = Math.ceil(rect.h / st); const buf = new Float32Array(W * H * 3), spill = new Float32Array(W * H) /* goes into the fourth channel: light for the pavement alone, tighter than the lamp's own */; let n = 0;
  for (const L of lamps) { if (!(++n % 60)) yield;
    const r = L.r, r2 = r * r, h2 = L.y * L.y * .55 + 1.5; const x0 = Math.max(0, Math.floor((L.x - r - X0) / st)), x1 = Math.min(W - 1, Math.ceil((L.x + r - X0) / st)), z0 = Math.max(0, Math.floor((L.z - r - Z0) / st)), z1 = Math.min(H - 1, Math.ceil((L.z + r - Z0) / st));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const dx = (x + .5) * st + X0 - L.x, dz = (z + .5) * st + Z0 - L.z, d2 = dx * dx + dz * dz; if (d2 > r2) continue; const f = Math.pow(h2 / (d2 + h2), 1.25), k = 1 - d2 / r2, e = L.p * f * k * k * 1.15; const i = (z * W + x) * 3; buf[i] += e * L.c[0]; buf[i + 1] += e * L.c[1]; buf[i + 2] += e * L.c[2]; if (L.spill) spill[z * W + x] += L.p * Math.exp(-d2 / 6); }
  }
  const d = new Uint16Array(W * H * 4), f = THREE.DataUtils.toHalfFloat; yield; for (let i = 0; i < W * H; i++) { if (!(i & 131071)) yield; if (!buf[i * 3]) continue; d[i * 4] = f(buf[i * 3]); d[i * 4 + 1] = f(buf[i * 3 + 1]); d[i * 4 + 2] = f(buf[i * 3 + 2]); if (spill[i]) d[i * 4 + 3] = f(spill[i]); }
  for (let x = 0; x < W; x++) for (const z of [0, H - 1]) d.fill(0, (z * W + x) * 4, (z * W + x) * 4 + 4); for (let z = 0; z < H; z++) for (const x of [0, W - 1]) d.fill(0, (z * W + x) * 4, (z * W + x) * 4 + 4);
  return { data: d, W, H, x0: X0, z0: Z0, w: W * st, h: H * st, st };
}
/** light on the road in front of cars that have no real light of their own at the moment: a flat patch each, two lamps wide */
class RoadGlow {
  constructor(scene, n = 48) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); const at = (k, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('gA', 4); this.b = at('gB', 4); this.n = n; this.i = 0;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }); const A = attribute('gA', 'vec4'), B = attribute('gB', 'vec4'), z = positionLocal.z.mul(24), x = positionLocal.x.mul(z.mul(.2).add(2)); const w = vec3(A.x.add(x.mul(B.y)).add(z.mul(B.x)), mix(A.y, B.z, positionLocal.z), A.z.sub(x.mul(B.x)).add(z.mul(B.y))); m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(w, 1)));
    const q = varying(vec3(x, z, A.w), 'glowQ'), far = varying(length(w.sub(cameraPosition)), 'glowD'), r = q.y.mul(.17).add(.42), s = d => { const e = q.x.sub(d).div(r); return exp(e.mul(e).negate()); }; m.colorNode = vec3(1, .93, .8).mul(s(.62).add(s(-.62))).mul(smoothstep(.2, 4, q.y)).mul(smoothstep(24, 5, q.y)).mul(q.z).mul(exp(far.mul(-.004))).mul(.026); m.mrtNode = mrt({ normal: vec4(0), metalrough: vec4(0), velocity: vec4(0) });
    const me = this.mesh = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; me.visible = false; scene.add(me);
  }
  add(x, y0, y1, z, s, c, k) { const i = this.i; if (i >= this.n) return; this.i++; this.a.setXYZW(i, x, y0, z, k); this.b.setXYZW(i, s, c, y1, 0); }
  end() { const m = this.mesh; m.visible = this.i > 0; m.geometry.instanceCount = this.i; if (this.i) this.a.needsUpdate = this.b.needsUpdate = true; this.i = 0; }
}
/* The lamps of the pool below stand by all day. While none is lit they cost one comparison; after that, one that is dark or does not reach a point costs that point a comparison instead of a whole reflection. The sun is worked out first, so that what all lamps share is there for each of them */ const anyLamp = uniform(0);
{ const L = THREE.LightsNode.prototype, direct = L.setupDirectLight, all = L.setupLights, lamp = n => n.light?.isSpotLight || n.light?.isPointLight ? 1 : 0; L.setupLights = function (b, N) { const P = N.filter(lamp), sun = N.filter(n => !lamp(n)); all.call(this, b, sun); if (P.length) sun.length ? If(anyLamp.greaterThan(0), () => { for (const n of P) n.build(b); }) : all.call(this, b, P); }; L.setupDirectLight = function (b, n, d) { if (!lamp(n)) return direct.call(this, b, n, d); const c = d.lightColor.toVar(); If(c.r.add(c.g).add(c.b).greaterThan(1e-4), () => { dip(n.light.userData.beam, c); direct.call(this, b, n, { ...d, lightColor: c }); }); }; }
/* a dipped beam has a flat top: above the lamp (measured along the road's own slope, at.w) only a little spills over, so legs and tarmac are lit and a shirt is not lit like a road sign */
function dip(B, c) { if (!B) return; /* a straight ramp: across so narrow a band it looks like a smoothstep, and every lit surface works this out once a lamp */ const d = positionWorld.xz.sub(vec2(B.at.x, B.at.z)), over = positionWorld.y.sub(B.at.y).mul(inverseSqrt(max(dot(d, d), 1))).sub(B.at.w); c.mulAssign(float(1).sub(clamp(over.mul(38.5).add(.46), 0, 1).mul(B.k))); }
/** small pool of real lights for moving sources: headlights, beacons, flashlight */
export class LightPool {
  constructor(scene, nSpot = 8, nPoint = 6) {
    this.spots = []; this.points = []; this.scene = scene; this.glow = new RoadGlow(scene);
    for (let i = 0; i < nSpot; i++) { const s = new THREE.SpotLight(0xffffff, 0, 46, .52, .75, 1.6); s.position.set(0, -50, 0); s.castShadow = false; s.userData.beam = { at: uniform(new THREE.Vector4()), k: uniform(0) }; scene.add(s, s.target); this.spots.push(s); }
    for (let i = 0; i < nPoint; i++) { const s = new THREE.PointLight(0xffffff, 0, 26, 1.7); s.position.set(0, -50, 0); scene.add(s); this.points.push(s); }
  }
  begin() { this.si = 0; this.pi = 0; }
  /** even: a car's dipped beam, made to light the road evenly and not to glare just ahead of the bumper. cut: how much of it is taken away above the lamp, grade: the slope of the road ahead */
  spot(x, y, z, dx, dy, dz, color, I, dist = 46, ang = .52, even = false, cut = 0, grade = 0) { const s = this.spots[this.si]; if (!s) return null; this.si++; s.userData.beam.k.value = cut; s.userData.beam.at.value.set(x, y, z, grade); s.position.set(x, y, z); s.target.position.set(x + dx * 10, y + dy * 10, z + dz * 10); s.color.set(color); s.intensity = I; s.distance = dist; s.angle = ang; s.decay = even ? .8 : 1.6; s.penumbra = even ? 1 : .75; return s; }
  point(x, y, z, color, I, dist = 26) { const s = this.points[this.pi]; if (!s) return null; this.pi++; s.position.set(x, y, z); s.color.set(color); s.intensity = I; s.distance = dist; return s; }
  end() { for (let i = this.si; i < this.spots.length; i++) this.spots[i].intensity = 0; for (let i = this.pi; i < this.points.length; i++) this.points[i].intensity = 0; anyLamp.value = this.si + this.pi; this.glow.end(); }
}
