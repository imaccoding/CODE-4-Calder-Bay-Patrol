// What tyres and bodywork leave behind: skid marks, tyre smoke, dust, steam and sparks. The processor writes a particle once, when it is born;
// from then on the graphics card moves it. Everything is stored relative to an anchor near the camera: single precision is too coarse out in the provinces
import * as THREE from 'three/webgpu';
import { attribute, positionLocal, uv, vec2, vec3, vec4, float, texture, mix, mrt, smoothstep, clamp, max, abs, sin, cos, exp, sqrt, pow, select, normalize, varying, cameraViewMatrix, cameraProjectionMatrix } from 'three/tsl'; import { uniform } from '../core/shared.js';
import { clamp as cl, smooth } from '../core/util.js'; import { G } from '../core/ctx.js'; import { U } from '../world/materials.js'; import { skyU as S } from '../world/sky.js';
const now = uniform(0), LIFE = 75, rand = (a, b) => a + (b - a) * Math.random();
/** these layers only tint the picture: surface data stays that of the road below, or occlusion and reflections would show holes */
const quiet = m => { m.transparent = true; m.depthWrite = false; m.fog = false; m.mrtNode = mrt({ normal: vec4(0), metalrough: vec4(0), velocity: vec4(0) }); return m; };
const buffer = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
/** upload only the part of a ring that was written since the last frame */
const flush = (R, attrs, per) => { if (!R.new) return; for (const a of attrs) { const k = a.itemSize * per; a.clearUpdateRanges(); if (R.new >= R.cap) a.addUpdateRange(0, R.cap * k); else { const i = (R.at - R.new + R.cap) % R.cap, e = Math.min(R.cap, i + R.new); a.addUpdateRange(i * k, (e - i) * k); if (i + R.new > R.cap) a.addUpdateRange(0, (i + R.new - R.cap) * k); } a.needsUpdate = true; } R.new = 0; };

/** rubber on the road: a ribbon per sliding tyre in one ring of quads, oldest overwritten first */
class Marks {
  constructor(cap) {
    this.cap = cap; this.at = this.new = this.used = 0; const g = this.geo = new THREE.BufferGeometry(), dyn = s => { const a = new THREE.BufferAttribute(new Float32Array(cap * 4 * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; }, I = new Uint32Array(cap * 6); for (let i = 0; i < cap; i++) I.set([0, 1, 2, 2, 1, 3].map(k => k + i * 4), i * 6);
    g.setAttribute('position', this.P = dyn(3)); g.setAttribute('aM', this.M = dyn(3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.setDrawRange(0, 6);
    const m = quiet(new THREE.MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide })), a = attribute('aM', 'vec3'), age = now.sub(a.y), u = abs(a.z); /* x strength, y laid down at, z across the tyre -1..1 */
    m.colorNode = vec3(.012, .011, .01); m.opacityNode = a.x.mul(smoothstep(1, .72, u)).mul(cos(a.z.mul(11)).mul(.16).add(.84)).mul(smoothstep(LIFE, LIFE * .6, age)).mul(U.wet.mul(.6).oneMinus());
    m.fog = true; const o = this.mesh = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1;
  }
  /** T: where this tyre's ribbon has got to; (x, y, z) relative to the anchor; w half width; a strength, 0 lifts the pen */
  lay(T, x, y, z, w, a) {
    if (a < .03) { T.on = 0; return; } if (!T.on) { Object.assign(T, { on: 1, x, y, z, a: 0, L: null }); return; } const dx = x - T.x, dz = z - T.z, d = Math.hypot(dx, dz); if (d > 5) { T.on = 0; return; } if (d < .22) return;
    const nx = dz / d * w, nz = -dx / d * w, L = T.L || [T.x + nx, T.z + nz], R = T.R || [T.x - nx, T.z - nz], l = [x + nx, z + nz], r = [x - nx, z - nz], i = this.at, p = this.P.array, m = this.M.array, t = now.value;
    p.set([L[0], T.y, L[1], R[0], T.y, R[1], l[0], y, l[1], r[0], y, r[1]], i * 12); m.set([T.a, t, 1, T.a, t, -1, a, t, 1, a, t, -1], i * 12);
    this.at = (i + 1) % this.cap; this.new++; this.used = Math.min(this.cap, this.used + 1); this.last = t; Object.assign(T, { x, y, z, a, L: l, R: r });
  }
  shift(x, z) { const p = this.P.array; for (let i = 0; i < p.length; i += 3) { p[i] -= x; p[i + 2] -= z; } this.new = this.cap; }
  update() { this.geo.setDrawRange(0, Math.max(1, this.used) * 6); /* before the first mark one quad of no size is drawn: an empty draw is complained about, and hiding the mesh would compile its shader in the middle of the first skid */ flush(this, [this.P, this.M], 4); }
}

/** a soft lump of smoke, drawn once: noise that thins out to nothing at the rim */
function puff() {
  const N = 64, d = new Uint8Array(N * N * 4), h = (x, y, p) => { const n = Math.sin((x % p) * 127.1 + (y % p) * 311.7 + p * 7.7) * 43758.5453; return n - Math.floor(n); }, v = (x, y, p) => { const X = x / N * p, Y = y / N * p, i = X | 0, j = Y | 0, f = X - i, g = Y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (h(i, j, p) * (1 - a) + h(i + 1, j, p) * a) * (1 - b) + (h(i, j + 1, p) * (1 - a) + h(i + 1, j + 1, p) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const n = v(x, y, 4) * .55 + v(x, y, 8) * .3 + v(x, y, 16) * .15, r = Math.hypot(x / (N - 1) - .5, y / (N - 1) - .5) * 2, k = cl((1 - r) * 1.5 - (1 - n) * .55, 0, 1), i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = (n * .5 + .5) * 255; d[i + 3] = k * k * (3 - 2 * k) * 255; }
  const t = new THREE.DataTexture(d, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
class Particles {
  constructor(cap, material) { this.cap = cap; this.at = this.new = 0; this.until = -1; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = cap; this.D = ['iA', 'iB', 'iC'].map(k => { const a = buffer(cap, 4); g.setAttribute(k, a); return a; }); this.D[0].array.fill(-1e5); const o = this.mesh = new THREE.Mesh(g, material); o.frustumCulled = false; }
  /** A: place and time of birth; B: velocity and life; C: depends on the kind */
  born(x, y, z, vx, vy, vz, life, c0, c1, c2, c3) { const i = this.at * 4, [A, B, C] = this.D; A.array.set([x, y, z, now.value], i); B.array.set([vx, vy, vz, life], i); C.array.set([c0, c1, c2, c3], i); this.at = (this.at + 1) % this.cap; this.new = Math.min(this.cap, this.new + 1); this.until = Math.max(this.until, now.value + life); }
  shift(x, z) { const p = this.D[0].array; for (let i = 0; i < p.length; i += 4) { p[i] -= x; p[i + 2] -= z; } this.new = this.cap; }
  update(warm) { this.mesh.visible = warm || now.value < this.until; flush(this, this.D, 1); }
}
const A = () => attribute('iA', 'vec4'), B = () => attribute('iB', 'vec4'), C4 = () => attribute('iC', 'vec4'), OUT = vec4(0, 0, -2, 1), org = uniform(new THREE.Vector3());
/** C: size at birth, growth, strength, kind (0 tyre smoke .. 1 earth, 2 steam) */
function smokeMat() {
  const m = quiet(new THREE.MeshBasicNodeMaterial()), a = A(), b = B(), c = C4(), t = now.sub(a.w), k = t.div(b.w), live = k.greaterThanEqual(0).and(k.lessThan(1)), seed = varying(a.x.mul(7.13).add(a.z.mul(3.7)).fract(), 'puffSeed');
  const drag = float(1).sub(exp(t.mul(-2.4))).div(2.4), wind = U.wind.mul(t).mul(.55), p = org.add(a.xyz).add(b.xyz.mul(vec3(drag, t.mul(.55).add(drag.mul(.45)), drag))).add(vec3(wind, 0, wind.mul(.4))), size = c.x.add(c.y.mul(sqrt(clamp(k, 0, 1))));
  const v = cameraViewMatrix.mul(vec4(p, 1)), q = v.xyz.add(vec3(positionLocal.xy.mul(size), 0)); m.vertexNode = select(live, cameraProjectionMatrix.mul(vec4(q, 1)), OUT);
  const near = varying(smoothstep(.7, 2.6, v.z.negate()), 'puffNear'), kk = varying(k, 'puffAge'), str = varying(c.z, 'puffStr'), kind = varying(c.w, 'puffKind'), over = varying(p.y.sub(org.y).sub(a.y).add(.1).add(positionLocal.y.mul(size).mul(cameraViewMatrix.element(1).y)), 'puffOver');
  const an = seed.mul(6.283).add(kk.mul(seed.sub(.5)).mul(1.6)), w = uv().sub(.5), s = texture(puffTex, vec2(w.x.mul(cos(an)).sub(w.y.mul(sin(an))), w.x.mul(sin(an)).add(w.y.mul(cos(an)))).add(.5));
  const light = S.hor.mul(.42).add(S.zen.mul(.3)).add(S.sunC.mul(.5)).add(vec3(.1, .082, .062).mul(U.lamp)).add(.008), body = mix(mix(vec3(.78, .78, .8), vec3(.6, .44, .29), clamp(kind, 0, 1)), vec3(.95), clamp(kind.sub(1), 0, 1));
  m.colorNode = light.mul(body).mul(s.r); m.opacityNode = s.a.mul(str).mul(smoothstep(0, .07, kk)).mul(pow(clamp(kk.oneMinus(), 0, 1), 1.5)).mul(near).mul(smoothstep(-.04, .3, over)); return m;
}
/** hot metal: a streak along its own flight, falling, one low bounce. C: height of the ground, width, brightness */
function sparkMat() {
  const m = quiet(new THREE.MeshBasicNodeMaterial({ blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), a = A(), b = B(), c = C4(), t = now.sub(a.w), k = t.div(b.w), live = k.greaterThanEqual(0).and(k.lessThan(1));
  const fly = t => { const y = a.y.add(b.y.mul(t)).sub(t.mul(t).mul(4.9)).sub(c.x), h = select(y.greaterThan(0), y, y.mul(-.3)); return org.add(vec3(a.x.add(b.x.mul(t)), c.x.add(h), a.z.add(b.z.mul(t)))); };
  const p = cameraViewMatrix.mul(vec4(fly(t), 1)).xyz, o = cameraViewMatrix.mul(vec4(fly(max(t.sub(.022), 0)), 1)).xyz, d = p.sub(o).add(vec3(1e-4, 0, 0)), side = normalize(vec2(d.y.negate(), d.x)), w = c.y.add(p.z.negate().mul(.0007)), q = mix(o, p, positionLocal.y.mul(.5).add(.5)).add(vec3(side.mul(positionLocal.x).mul(w), 0)); m.vertexNode = select(live.and(p.z.lessThan(-.15)), cameraProjectionMatrix.mul(vec4(q, 1)), OUT);
  const kk = varying(k, 'sparkAge'), hot = clamp(kk.oneMinus(), 0, 1); m.colorNode = mix(vec3(1, .2, .03), vec3(1, .72, .36), hot).mul(varying(c.z, 'sparkLit')).mul(hot).mul(mix(float(1), float(.4), U.night)); m.opacityNode = smoothstep(1, .2, abs(uv().x.sub(.5).mul(2))).mul(smoothstep(0, .5, uv().y)); return m;
}
const puffTex = puff();

export class CarFx {
  constructor(scene, q) {
    const k = q?.ao === false ? .4 : 1; this.root = new THREE.Group(); this.root.name = 'carfx'; this.marks = new Marks(2600 * k | 0); this.smoke = new Particles(150 * k | 0, smokeMat()); this.spark = new Particles(260 * k | 0, sparkMat()); this.spray = new Particles(520 * k | 0, smokeMat()); this.spray.mesh.renderOrder = 5; this.smoke.mesh.renderOrder = 6; this.spark.mesh.renderOrder = 7; this.marks.mesh.position.set(0, 0, 0); this.root.add(this.marks.mesh, this.smoke.mesh, this.spark.mesh, this.spray.mesh); scene.add(this.root); this.ax = this.az = 0; this.k = k; this.T = new WeakMap(); this.hitT = 0;
  }
  /** ribbons and emitters of one car, a set per wheel */
  of(car, n = 4) { let t = this.T.get(car); if (!t) this.T.set(car, t = Array.from({ length: n }, () => ({ on: 0, em: Math.random() }))); return t; }
  puffs(T, rate, dt, f) { T.em += rate * this.k * dt; for (let i = 0; T.em > 1 && i < 4; i++) { T.em--; f(); } T.em = Math.min(T.em, 1); }
  update(dt) {
    const out = G.place === 'world', V = G.drive; this.root.visible = out; now.value += dt; if (!out || !V) return; const cx = G.cam.position.x, cz = G.cam.position.z;
    if (Math.abs(cx - this.ax) + Math.abs(cz - this.az) > 500) { const dx = cx - this.ax, dz = cz - this.az; this.ax = cx; this.az = cz; org.value.set(cx, 0, cz); for (const p of [this.marks, this.smoke, this.spark, this.spray]) p.shift(dx, dz); this.marks.mesh.position.set(cx, 0, cz); this.T = new WeakMap(); }
    if (dt > 0) { this.car(V, dt); for (const c of G.traffic?.cars || []) if (c.mode === 'free' && c.mesh.h.wheels?.length) this.slide(c); if (V.con) this.contact(V, V.con, dt); const wet = G.sky?.weather.wet || 0; if (wet > .3) { this.water(V, V.v, wet, dt); for (const c of G.traffic?.cars || []) if (c.v > 5 && c.camD < 60 && c.mode !== 'free') this.water(c, c.v, wet, dt); } }
    this.marks.update(); const warm = !G.started; this.smoke.update(warm); this.spark.update(warm); this.spray.update(warm);
  }
  /** the player's car, wheel by wheel */
  car(V, dt) {
    const wet = G.sky?.weather.wet || 0, dry = 1 - wet, T = this.of(V, 5), ox = this.ax, oz = this.az;
    V.sus.W.forEach((w, i) => {
      const t = T[i], s = i < 2 ? V.sF : V.sR, on = w.F > w.F0 * .12, [x, z] = V.at(w.x, w.z), X = x - ox, Z = z - oz, y = w.g, load = Math.min(1.25, w.F / w.F0); this.marks.lay(t, X, y + .012, Z, V.wr * .31, on ? smooth(.36, .95, s) * (w.dust ? .34 : .74) * load : 0);
      if (!on) return; const vx = V.vx * .3, vz = V.vz * .3;
      if (!w.dust) { const r = smooth(.55, 1.15, s) * (.3 + load * .7) * dry * dry; if (r > .02) this.puffs(t, r * 18, dt, () => this.smoke.born(X + rand(-.12, .12), y + .12, Z + rand(-.12, .12), vx + rand(-.7, .7), rand(.35, .9), vz + rand(-.7, .7), rand(1.1, 2.3), .22, rand(1.1, 2.1), .16 + r * .24, 0)); }
      else { const r = Math.max(smooth(4, 20, V.v), smooth(.4, 1, s)) * dry; if (r > .03) this.puffs(t, r * 13, dt, () => this.smoke.born(X, y + .1, Z, vx + rand(-.6, .6), rand(.4, 1.1), vz + rand(-.6, .6), rand(1, 2.2), .22, rand(1.1, 2.3), .24 + r * .34, 1)); }
    });
    if (V.dmg > .5 && V.engine) { const [x, z] = V.at(rand(-.35, .35), V.hl - .5); this.puffs(T[4], (V.dmg - .4) * 14, dt, () => this.smoke.born(x - ox, V.y + .95, z - oz, V.vx * .55, rand(.7, 1.3), V.vz * .55, rand(1.2, 2.2), .14, rand(.7, 1.3), .1 + V.dmg * .16, 2)); }
  }
  /** tyres throw water up behind the car, more the faster it goes */
  water(c, v, wet, dt) {
    const k = smooth(4, 24, v) * wet; if (k < .02) return; const T = this.of(c, 5), s = Math.sin(c.yaw), q = Math.cos(c.yaw), w = c.mesh?.h?.wheels, hw = c.bike ? 0 : w?.[2] ? Math.abs(w[2][0]) : (c.hw || .9) - .2, lz = w?.[2] ? w[2][2] : -(c.hl || 2) * .62;
    for (const sd of c.bike ? [0] : [-1, 1]) this.puffs(T[sd > 0 ? 3 : 2].sp ||= { em: Math.random() }, 5 + k * 17, dt, () => { const [x, z] = c.at(sd * hw + rand(-.1, .1), lz - rand(.1, .5)), b = v * rand(.42, .7); this.spray.born(x - this.ax, c.y + rand(.08, .25), z - this.az, s * b + rand(-.5, .5), rand(.4, 1) + k * .9, q * b + rand(-.5, .5), rand(.45, .75) + k * .5, .14, rand(.7, 1.1) + k * 1.1, (.05 + k * .13) * (c.bike ? .6 : 1), 2); });
  }
  /** a car that was knocked off its line leaves four marks */
  slide(c) { const T = this.of(c), s = Math.hypot(c.vx, c.vz), a = smooth(2, 7, s) * .55; c.mesh.h.wheels.forEach((w, i) => { if (!T[i]) return; const [x, z] = c.at(w[0], w[2]); this.marks.lay(T[i], x - this.ax, c.y + .012, z - this.az, .1, a); }); }
  /** metal on something hard. K: Vehicle.con */
  contact(V, K, dt) {
    const sp = Math.abs(K.vt), X = K.x - this.ax, Z = K.z - this.az, g = V.gy; if (K.vn > 4.5 && now.value - this.hitT > .25) { this.hitT = now.value; for (let i = 0; i < 5; i++) this.smoke.born(X + rand(-.4, .4), g + rand(.3, .8), Z + rand(-.4, .4), K.nx * rand(.3, 1.5) + rand(-.6, .6), rand(.2, .8), K.nz * rand(.3, 1.5) + rand(-.6, .6), rand(.7, 1.4), .25, rand(.8, 1.6), .2, 1); }
    if (K.mute) return; const n = Math.min(46, K.vn > 2 ? K.vn * 5 : 0) + (sp > 3.5 ? Math.min(3, sp * .14) * dt * 60 : 0), sg = Math.sign(K.vt) || 1;
    for (let i = 0; i < n * this.k && (i < n - 1 || Math.random() < n % 1); i++) { const f = rand(.1, .7) * sp * sg, o = rand(.4, 2.6) + K.vn * rand(0, .22); this.spark.born(X + rand(-.1, .1), g + rand(.28, .8), Z + rand(-.1, .1), K.tx * f + K.nx * o * .25 + rand(-1.3, 1.3), rand(.2, 3) + K.vn * rand(0, .13), K.tz * f + K.nz * o * .25 + rand(-1.3, 1.3), rand(.22, .75), g + .02, rand(.004, .009), rand(9, 26), 0); }
  }
}
