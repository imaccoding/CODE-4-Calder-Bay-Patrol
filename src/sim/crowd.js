// Background crowd: the same people as the actors, but played back from baked poses, so a hundred cost about as much as ten
import * as THREE from 'three/webgpu';
import { Fn, attribute, positionPrevious, normalLocal, vec3, ivec2, int, textureLoad, texture, uv, mix, smoothstep, vertexIndex, uniform, sin, cos } from 'three/tsl';
import { Character } from './character.js'; import { tex } from '../core/assets.js'; import { rnd, damp, dampAngle, dist2, clamp } from '../core/util.js'; import { G } from '../core/ctx.js'; import { groundH } from '../world/layout.js'; import { own, shared } from '../core/family.js'; import { RIDE, ridePose, drivePose, helmetGeo, headFrame, wheelSeat } from './ride.js';
export const BODIES = ['04', '05', '07', '10', '12', '14', '16', '18'].map(n => 'Male_Adult_' + n).concat(['01', '02', '05', '08', '11', '14'].map(n => 'Female_Adult_' + n));
/** cloth colours: one body can turn up several times on a street without looking like a twin */
export const TINTS = ['#ffffff', '#ffb9a8', '#a9c8ff', '#c4f0b4', '#ffe39a', '#8f8f99', '#e6b8f2'];
/** name: [clip, frames, seconds of it (0 = the whole loop), start, upper body only over the idle] */
const CLIPS = { idle: ['idle_neutral_01', 9, 6, 1], walk: ['walk_neutral', 16, 0], run: ['run_neutral', 12, 0], talk: ['gestic_talk_neutral_01', 22, 7, 3, 1], listen: ['gestic_listen_neutral_01', 9, 5, 2, 1], sit: ['sit_chair_idle_neutral_01', 10, 7, 2], text: ['cell_phone_textmessage', 7, 4, 5] };
/** one still each: riding every kind of machine (r_), holding on behind (b_), at the wheel of a car */
const SEATED = Object.keys(RIDE).filter(k => !['delivery', 'sidecar', 'police_moto'].includes(k)); for (const k of SEATED) { CLIPS['r_' + k] = [0, 1, 0, ch => ridePose(ch, RIDE[k])]; if (RIDE[k].back) CLIPS['b_' + k] = [0, 1, 0, ch => ridePose(ch, RIDE[k], { back: 1 })]; } CLIPS.wheel = [0, 1, 0, drivePose];
const alias = { delivery: 'wave', sidecar: 'wave', police_moto: 'adventure' };
const W = 2048, CAP = 40, half = THREE.DataUtils.toHalfFloat;
const rest = () => new Promise(r => setTimeout(r));
async function bake(body) {
  const ch = await Character.create({ body }), geo = ch.mesh.geometry, P = geo.attributes.position, Q = geo.attributes.normal, I = geo.attributes.skinIndex, S = geo.attributes.skinWeight, n = P.count; const p = new Float32Array(n * 3), q = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { p.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); q.set([Q.getX(i), Q.getY(i), Q.getZ(i)], i * 3); si.set([I.getX(i), I.getY(i), I.getZ(i), I.getW(i)], i * 4); sw.set([S.getX(i), S.getY(i), S.getZ(i), S.getW(i)], i * 4); }
  const total = Object.values(CLIPS).reduce((a, c) => a + c[1], 0), H = Math.ceil(n * total / W), A = new Uint16Array(W * H * 4), B = new Uint8Array(W * H * 4), C = {}; let f = 0, o = 0, t0 = performance.now(); const sk = ch.mesh.skeleton, idle = ch.clip('idle_neutral_01'), m = new Float32Array(12);
  for (const k in CLIPS) {
    const [name, cnt, span, start = 0, up] = CLIPS[k], pose = typeof start === 'function', c = ch.clip(pose ? 'sit_chair_idle_neutral_01' : name); C[k] = { f, n: cnt, dur: span || c.dur, loop: !span, speed: c.speed || 1.3 };
    for (let i = 0; i < cnt; i++, f++) {
      if (pose) { ch._sample(c, 2, 1); start(ch); } else if (up) { ch._sample(idle, 2, 1); ch._sample(c, start + i / (cnt - 1) * span, 1, ch.upperMask); } else ch._sample(c, span ? Math.min(c.dur, start + i / (cnt - 1) * span) : i / cnt * c.dur, 1); ch.obj.updateMatrixWorld(true); sk.update(); const M = sk.boneMatrices; if (pose) C[k].head = headFrame(ch);
      for (let v = 0; v < n; v++) {
        m.fill(0); for (let j = 0; j < 4; j++) { const w = sw[v * 4 + j]; if (!w) continue; const b = si[v * 4 + j] * 16; for (let a = 0; a < 4; a++) { m[a * 3] += M[b + a * 4] * w; m[a * 3 + 1] += M[b + a * 4 + 1] * w; m[a * 3 + 2] += M[b + a * 4 + 2] * w; } }
        const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], a = q[v * 3], b = q[v * 3 + 1], d = q[v * 3 + 2]; A[o] = half(m[0] * x + m[3] * y + m[6] * z + m[9]); A[o + 1] = half(m[1] * x + m[4] * y + m[7] * z + m[10]); A[o + 2] = half(m[2] * x + m[5] * y + m[8] * z + m[11]); B[o] = (m[0] * a + m[3] * b + m[6] * d) * 127 + 128; B[o + 1] = (m[1] * a + m[4] * b + m[7] * d) * 127 + 128; B[o + 2] = (m[2] * a + m[5] * b + m[8] * d) * 127 + 128; o += 4;
      }
      if (performance.now() - t0 > 5) { await rest(); t0 = performance.now(); }
    }
  }
  const mk = (d, type) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, type); t.needsUpdate = true; return t; }; const L = []; for (let l = 0; l < 3; l++) { ch.setGeoLod(l); L.push(ch.mesh.geometry); }
  return { body, female: ch.female, n, pos: mk(A, THREE.HalfFloatType), nrm: mk(B, THREE.UnsignedByteType), C, geo: L, parts: ch.h.groups.map(g => g.m) };
}
const posed = T => shared('pose', () => { const pos = u => textureLoad(T.pos, u).onObjectUpdate(({ object }) => object.pose.pos), nrm = u => textureLoad(T.nrm, u).onObjectUpdate(({ object }) => object.pose.nrm), N = uniform(T.n, 'int').onObjectUpdate(({ object }) => object.pose.n); return Fn((_, b) => {
  const t = attribute('iT', 'vec4'), r = attribute('iR', 'vec4'), f = attribute('iF', 'vec3'); const at = k => { const i = int(k).mul(N).add(int(vertexIndex)); return ivec2(i.mod(W), i.div(W)); }, a = at(f.x).toVar(), c = at(f.y).toVar(); /* leaning with a machine: roll, nose up or down, then the way it faces */ const cl = cos(r.z), sl = sin(r.z), cp = cos(r.w), sp = sin(r.w); const rot = u => { const x = u.x.mul(cl).sub(u.y.mul(sl)), y = u.x.mul(sl).add(u.y.mul(cl)), v = vec3(x, y.mul(cp).sub(u.z.mul(sp)), y.mul(sp).add(u.z.mul(cp))).toVar(); return vec3(v.x.mul(r.y).add(v.z.mul(r.x)), v.y, v.z.mul(r.y).sub(v.x.mul(r.x))); };
  normalLocal.assign(rot(mix(nrm(a).xyz, nrm(c).xyz, f.z).mul(2).sub(1).normalize())); const p = rot(mix(pos(a).xyz, pos(c).xyz, f.z)).mul(t.w).add(t.xyz).toVar(); if (b.needsPreviousData?.()) positionPrevious.assign(p); return p;
})(); });
/** the cloth tint, shared with the full actors so that nobody changes clothes when they come closer */
export const dye = (rgb, t) => mix(rgb.mul(t), rgb, smoothstep(.02, .1, rgb.r.sub(rgb.b)));
async function material(T, part) {
  const file = `chars/${T.body}_${part}`, m = new THREE.MeshStandardNodeMaterial(); m.name = 'crowd'; m.cMap = await tex(file + '_color.webp', { srgb: true, flip: true }); const c = own('cMap', 'texture'); m.colorNode = shared('crowd' + (part === 'body'), () => part === 'body' ? dye(c.rgb, attribute('iC', 'vec3')) : c.rgb); m.positionNode = posed(T); m.family = part === 'opacity' ? 'crowdA' : 'crowd';
  if (part === 'opacity') { m.opacityNode = shared('crowdA', () => c.a); m.alphaTest = .45; m.side = THREE.DoubleSide; m.roughness = .55; } else { try { m.normalMap = await tex(file + '_normal.webp', { flip: true }); m.normalScale.set(.9, .9); } catch { /* optional */ } m.roughness = part === 'head' ? .52 : .82; } return m;
}
const COL = TINTS.map(t => new THREE.Color(t));
let ids = 1; const _m = new THREE.Matrix4(), _e = new THREE.Euler();
/** colours of helmets: what people have on everyday machines, and on the big ones */
const LIDS = [['#23262b', '#e8e8e6', '#a81c1c', '#1c4c9a', '#c9a0b4', '#6fae9b', '#3b3f45', '#e0c43a', '#7a4a2a'], ['#15171a', '#15171a', '#e8e8e6', '#a81c1c', '#1c2f4a', '#4a4d52']];
/** somebody in the distance: walks and stands like an Actor, without a skeleton of their own */
export class Lite {
  constructor(k, female) { Object.assign(this, { id: ids++, lite: 1, k_: k, tint: Math.random() * TINTS.length | 0, female, x: 0, y: 0, z: 0, yaw: 0, v: 0, speed: 1.3, goal: null, face: null, base: null, clip: 'idle', t: Math.random() * 9, cf: 0, from: 0, camD: 99, fear: 0, size: rnd.range(.965, 1.035) }); }
  place(x, z, yaw = this.yaw) { this.x = x; this.z = z; this.yaw = yaw; this.y = groundH(x, z); return this; }
  go(x, z, { run = 0, stop = .25, cb } = {}) { this.goal = { x, z, run, stop, cb, t: 0 }; }
  halt() { this.goal = null; } setMood() {} setBase(n) { this.base = n; } hold() {} dispose() { this.dead = true; }
  play(c) { if (c !== this.clip) { this.from = this.fr || 0; this.cf = .28; this.clip = c; this.t = c === 'walk' || c === 'run' ? Math.random() : Math.random() * 6; } }
  update(dt, cam) {
    this.camD = dist2(this.x, this.z, cam.x, cam.z); const g = this.goal; let want = 0; if (g) { g.t += dt; const dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz); if (d <= g.stop || g.t > (g.max || 60)) { this.goal = null; if (d <= g.stop) g.cb?.(this); } else { want = g.run || this.speed; if (d < 1.2 && !g.run) want = Math.min(want, .8 + d * .5); let dir = Math.atan2(dx, dz); this.av = (this.av || 0) - dt; if (this.av <= 0) { this.av = this.camD < 45 ? .25 : .6; const p = Math.min(d, 1.7); this.hd = dir; for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const q = dir + o; if (!G.world.col.ray(this.x, this.z, this.x + Math.sin(q) * p, this.z + Math.cos(q) * p, .5)) { this.hd = q; break; } } } this.yaw = dampAngle(this.yaw, this.hd ?? dir, 6, dt); } } else if (this.face) this.yaw = dampAngle(this.yaw, Math.atan2(this.face.x - this.x, this.face.z - this.z), 3, dt);
    this.v = damp(this.v, want, want > this.v ? 5 : 9, dt); if (this.v > .04) { this.x += Math.sin(this.yaw) * this.v * dt; this.z += Math.cos(this.yaw) * this.v * dt; if (this.camD < 60) { const h = G.world.col.circle(this.x, this.z, .3, .5); this.x = h[0]; this.z = h[1]; } this.y = damp(this.y, groundH(this.x, this.z), 16, dt); } else this.v = 0;
    this.play(this.v > 2.3 ? 'run' : this.v > .12 ? 'walk' : /phone/.test(this.base) ? 'text' : 'idle');
  }
}
/** how full the tables and pavements are over the day: [morning, midday, evening, night, small hours] */
const BUSY = { food: [.5, .75, .85, .6, .08], cafe: [.6, .7, .55, .25, 0], bar: [.03, .15, .7, .95, .3], shop: [.35, .5, .5, .25, 0], street: [.45, .6, .55, .22, .03] };
const slot = h => h < 5 ? 4 : h < 10.5 ? 0 : h < 17 ? 1 : h < 20.5 ? 2 : 3;
export class Crowd {
  constructor(scene) { this.scene = scene; this.T = []; this.shown = true; this.near = []; this.nx = this.nz = 1e9; this.count = 0; this.ready = false; this.nk = 0; }
  async load() { if (this.T.length) return; const order = BODIES.map((b, i) => [b, (i * 5) % BODIES.length]).sort((a, b) => a[1] - b[1]); this.T = BODIES.map(() => null); for (const [b] of order) { const T = await bake(b); const mats = await Promise.all(T.parts.map(p => material(T, p))); T.L = T.geo.map((geo, l) => { const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); for (const q of geo.groups) if (l < 2 || T.parts[q.materialIndex] !== 'opacity') g.addGroup(q.start, q.count, q.materialIndex); const E = {}; for (const [k, s] of [['iT', 4], ['iR', 4], ['iF', 3], ['iC', 3]]) { const a = E[k] = new THREE.InstancedBufferAttribute(new Float32Array(CAP * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; const m = new THREE.Mesh(g, mats); m.pose = T; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = l < 2; m.receiveShadow = true; m.visible = false; this.scene.add(m); return { m, g, E, n: 0 }; }); this.T[BODIES.indexOf(b)] = T; this.ready = true; await rest(); } }
  lite(sex) { const K = this.T.map((t, i) => t && (!sex || (sex === 'f') === t.female) ? i : -1).filter(i => i >= 0); if (!K.length) return null; const k = rnd.pick(K); return new Lite(k, this.T[k].female); }
  /** people who stay where they are (world.folk: group -> list of { x, z, y, yaw, clip, k: BUSY row, r: 0..1 }): at tables, in doorways, on corners */
  fixed(x, z) { this.near.length = 0; for (const L of G.world.folk.values()) { if (dist2(L[0].x, L[0].z, x, z) > 210) continue; for (const p of L) if (dist2(p.x, p.z, x, z) < 135) { if (p.t == null) Object.assign(p, { t: p.r * 40, cf: 0, from: 0, b: Math.floor((p.r + p.x * .013) * 7919) % BODIES.length, tint: Math.floor((p.r + p.z * .017) * 6151) % TINTS.length, size: 1 }), p.b = Math.abs(p.b), p.tint = Math.abs(p.tint); this.near.push(p); } } }
  show(on) { if (on === this.shown) return; this.shown = on; if (!on) for (const T of this.T) if (T) for (const l of T.L) l.m.visible = false; if (!on && this.H) this.H.visible = false; }
  _put(T, l, p, dt) {
    const L = T.L[l]; if (L.n >= CAP) return; const c = T.C[p.clip] || T.C.idle; p.t += dt * (p.v ? clamp(p.v / c.speed, .5, 1.6) : 1); let f, n; if (c.n === 1) f = n = p.w = 0; else if (c.loop) { const u = (p.t / c.dur % 1) * c.n; f = u | 0; n = (f + 1) % c.n; p.w = u - f; } else { let u = p.t / c.dur % 2; if (u > 1) u = 2 - u; u *= c.n - 1; f = Math.min(u | 0, c.n - 2); n = f + 1; p.w = u - f; } let a = c.f + f, b = c.f + n, w = p.w; p.fr = w > .5 ? b : a; if (p.cf > 0) { p.cf -= dt; w = 1 - Math.max(0, p.cf) / .28; b = p.fr; a = p.from; }
    const i = L.n++, E = L.E; E.iT.array.set([p.x, p.y, p.z, p.size], i * 4); E.iR.array.set([Math.sin(p.yaw), Math.cos(p.yaw), p.roll || 0, p.pitch || 0], i * 4); E.iF.array[i * 3] = a; E.iF.array[i * 3 + 1] = b; E.iF.array[i * 3 + 2] = w; const q = p.col || COL[p.tint]; E.iC.array[i * 3] = q.r; E.iC.array[i * 3 + 1] = q.g; E.iC.array[i * 3 + 2] = q.b;
  }
  /** people for a vehicle of the traffic: who rides or drives it. The checkpoint asks who wears a helmet (mesh.lid) */
  crew(c) {
    const n = c.name, R = RIDE[n], pick = f => { const k = Math.random() * BODIES.length | 0, t = Math.random() * TINTS.length | 0; return Object.assign({ k_: k, tint: t, size: 1, t: 0, cf: 0, from: 0 }, f); }, BIG = ['sportbike', 'naked', 'cruiser', 'adventure'].includes(n), lids = LIDS[BIG ? 1 : 0], hat = p => p ? new THREE.Color(rnd.pick(lids)) : null; if (/^police|^ambulance|^firetruck/.test(n) || c.mesh.bare) return c.aboard = []; /* their people are actors of their own (c.crew) */
    if (!R) return c.aboard = c.mesh.h.pack === 'a' ? [pick({ clip: 'wheel', far: 34, at: wheelSeat(c) }), ...Math.random() < .35 ? [pick({ clip: 'sit', far: 34, at: [-wheelSeat(c)[0], ...wheelSeat(c).slice(1)] })] : [], ...n === 'songthaew' ? this.benches(pick) : []] : []; const key = alias[n] || n, on = BIG ? .97 : n === 'delivery' ? 1 : .72, own = Math.random() < on, L = [pick({ clip: 'r_' + key, lid: hat(own), col: n === 'delivery' ? new THREE.Color(c.paint).lerp(new THREE.Color('#fff'), .25) : null })], lid = { lid: own, pas: null };
    if (n === 'tuktuk') { L[0].lid = null; const k = rnd.int(0, 3); for (let i = 0; i < k; i++) L.push(pick({ clip: 'sit', far: 60, at: [(i - (k - 1) / 2) * .48, .32, -.55] })); } else if (R.back && Math.random() < (BIG ? .15 : .3)) { lid.pas = BIG || Math.random() < .5; L.push(pick({ clip: 'b_' + key, lid: hat(lid.pas) })); } if (n === 'sidecar') L[0].at = [c.mesh.side, 0, 0]; if (n !== 'tuktuk') c.mesh.lid = lid; return c.aboard = L;
  }
  /** passengers of a songthaew: two rows that face each other, more of them in the rush hours */
  benches(pick) { const h = G.min / 60 % 24, n = rnd.int(0, h > 6 && h < 9 || h > 15.5 && h < 19 ? 7 : h > 22 || h < 5 ? 1 : 4), S = rnd.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, n); return S.map(i => { const s = i & 1 ? 1 : -1; return pick({ clip: 'sit', far: 70, turn: -s * Math.PI / 2, at: [s * .5, .63, -.76 - (i >> 1) * .48] }); }); }
  helmets() { if (this.H) return this.H; const m = this.H = new THREE.InstancedMesh(helmetGeo(), new THREE.MeshPhysicalNodeMaterial({ vertexColors: true, roughness: .3, clearcoat: .7, clearcoatRoughness: .08 }), 90); m.setColorAt(0, new THREE.Color('#fff')); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.name = 'helmets'; this.scene.add(m); return m; }
  /** redraw list for this frame; `list` = the walking ones */
  draw(list, dt, cam) {
    if (!this.ready || !this.shown) return; for (const T of this.T) if (T) for (const l of T.L) l.n = 0; const e = cam.matrixWorld.elements, cx = cam.position.x, cz = cam.position.z, fl = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / fl, fz = -e[10] / fl; let near = 0;
    const put = (p, k) => { const T = this.T[k] || this.T.find(t => t); const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); near += d < 22 ? 1 : d < 50 ? .4 : 0; if (d > 125 || (d > 9 && dx * fx + dz * fz < d * .3)) { p.t += dt; return; } this._put(T, d < 8 ? 0 : d < 30 ? 1 : 2, p, dt); };
    for (const a of list) put(a, a.k_);
    { const H = this.helmets(); let hn = 0; for (const c of G.traffic?.cars || []) { if (c.hidden || c.isUnit || !c.mesh.obj.visible || c.camD > 125) continue; const L = c.aboard || (c.mesh.h ? this.crew(c) : []), M = c.mesh; if (!L.length) continue; const roll = M.tilt.rotation.z, pitch = M.tilt.rotation.x; for (const p of L) { if (c.camD > (p.far || 125) || p === L[0] && c.driver) continue; const a = p.at, s = Math.sin(c.yaw), q = Math.cos(c.yaw); p.x = c.x + (a ? a[0] * q + a[2] * s : 0); p.z = c.z + (a ? a[2] * q - a[0] * s : 0); p.y = c.y + (a ? a[1] : 0); p.yaw = c.yaw + (p.turn || 0); p.roll = p.turn ? 0 : roll; p.pitch = p.turn ? 0 : pitch; put(p, p.k_); if (p.lid && c.camD < 90 && hn < 90) { const h = (this.T[p.k_] || this.T.find(t => t)).C[p.clip].head; _m.makeRotationFromEuler(_e.set(pitch, c.yaw, roll, 'YXZ')).setPosition(p.x, p.y, p.z).multiply(h); H.setMatrixAt(hn, _m); H.setColorAt(hn++, p.lid); } } } H.count = hn; H.visible = hn > 0; if (hn) { H.instanceMatrix.needsUpdate = true; H.instanceColor.needsUpdate = true; } }
    if (Math.abs(cx - this.nx) + Math.abs(cz - this.nz) > 12 || G.world.folk.size !== this.nk) { this.nx = cx; this.nz = cz; this.nk = G.world.folk.size; this.fixed(cx, cz); }
    const h = G.min / 60 % 24, s = slot(h), rain = G.sky.weather.rain > .4 ? .45 : 1, dens = { low: .5, high: 1.3 }[G.set?.traffic] || 1; for (const p of this.near) { if (p.r > (BUSY[p.k]?.[s] ?? .4) * rain * dens || p.hide > G.t) continue; if (p.chat) { const w = Math.sin(G.t * .21 + p.ph) > 0 ? 'talk' : 'listen'; if (w !== p.clip) { p.from = p.fr || 0; p.cf = .28; p.clip = w; } } put(p, p.b); }
    this.count = near; for (const T of this.T) if (T) for (const l of T.L) { l.g.instanceCount = l.n; l.m.visible = l.n > 0; if (l.n) for (const k in l.E) { const a = l.E[k]; a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true; } }
  }
}
