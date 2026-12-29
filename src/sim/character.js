// Skinned people: shared skeleton layout, custom clip sampler (much cheaper than AnimationMixer for crowds)
import * as THREE from 'three/webgpu';
import { texture, uv, vec3, vec4, float, uniform, mix, Fn, normalMap, smoothstep, max, min } from 'three/tsl';
import { loadChar, tex, clips, lods } from '../core/assets.js';
import { clamp, wrapPi, release } from '../core/util.js'; import { own, shared } from '../core/family.js';

const matCache = new Map();
/** uniform recolour lets one police mesh become a dark-navy US patrol uniform */
async function charMaterial(src, part, opts = {}) {
  const key = src + part + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const p = (async () => {
    const file = `chars/${src}_${part}`;
    const isAlpha = part === 'opacity';
    const color = await tex((opts.map || file + (isAlpha ? '_color' : '_color')) + '.webp', { srgb: true, flip: true });
    const m = new THREE.MeshStandardNodeMaterial(); m.name = key;
    m.cMap = color; m.cTint = new THREE.Color(opts.tint || '#fff'); m.cGain = opts.gain ?? 3; m.cSkin = new THREE.Color(opts.skin || '#fff'); m.cDye = new THREE.Color(opts.dye || '#fff'); m.cDark = opts.darken || 1;
    const c = shared('person' + !!opts.tint, () => {
      const c = own('cMap', 'texture'); let rgb = c.rgb;
      if (opts.tint) { // luminance-preserving cloth tint; skin/metal kept by a hue test
        const lum = rgb.dot(vec3(.3, .59, .11)), warm = smoothstep(.02, .1, rgb.r.sub(rgb.b)); // skin, brass badge, leather
        rgb = mix(own('cTint', 'color').mul(lum.mul(own('cGain')).add(.12)), rgb, warm);
      }
      rgb = mix(rgb, rgb.mul(own('cSkin', 'color')), smoothstep(.03, .12, rgb.r.sub(rgb.b))); rgb = mix(rgb.mul(own('cDye', 'color')), rgb, smoothstep(.02, .1, rgb.r.sub(rgb.b))); return { rgb: rgb.mul(own('cDark')), a: c.a };
    });
    m.colorNode = c.rgb;
    if (isAlpha) { m.opacityNode = c.a; m.alphaTest = .45; m.side = THREE.DoubleSide; m.alphaToCoverage = false; m.roughness = .55; }
    else {
      try { const n = await tex(file + '_normal.webp', { flip: true }); m.normalMap = n; m.normalScale.set(.9, .9); } catch { /* optional */ }
      m.roughness = part === 'head' ? .52 : part === 'pistol' ? .35 : .82;
    }
    m.metalness = part === 'pistol' ? .5 : 0; m.family = isAlpha ? 'personA' : 'person';
    return m;
  })();
  matCache.set(key, p); return p;
}

// scratch
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const FINGERS = /Finger/;

const lodCache = new Map();
/** same vertices, thinner index buffer; keeps the material groups of the full mesh */
function lodGeo(geo, body, groups, level) {
  const key = body + groups.map(g => g.src).join() + level; if (lodCache.has(key)) return lodCache.get(key); const L = lods.get('chr/' + body)?.[level]; if (!L) return geo;
  /* a part the thinning emptied (hair, lashes) keeps its full mesh: left empty it vanished at a distance, and drew nothing */
  const parts = groups.map(g => L[g.src]?.length ? L[g.src] : geo.index.array.subarray(g.start, g.start + g.count)); const n = parts.reduce((a, p) => a + p.length, 0), ix = new Uint16Array(n), out = new THREE.BufferGeometry(); for (const k in geo.attributes) out.setAttribute(k, geo.attributes[k]); let o = 0; parts.forEach((p, i) => { ix.set(p, o); out.addGroup(o, p.length, groups[i].mat); o += p.length; });
  out.setIndex(new THREE.BufferAttribute(ix, 1)); out.boundingSphere = geo.boundingSphere; out.boundingBox = geo.boundingBox; lodCache.set(key, out); return out;
}
export class Character {
  static async create(def) {
    const c = new Character(); await c._init(def); return c;
  }
  async _init(def) {
    this.def = def; const h = await loadChar(def.body); this.h = h;
    const mats = await Promise.all(h.groups.map(g => charMaterial(def.body, g.m, def.mats?.[g.m] || {})));
    let geo = h.geo;
    if (!geo.groups.length) h.groups.forEach((g, i) => geo.addGroup(g.s, g.c, i));
    if (def.hide) { geo = geo.clone(); geo.groups = geo.groups.filter(g => !def.hide.includes(h.groups[g.materialIndex].m)); geo.boundingSphere = h.geo.boundingSphere; }
    const bones = h.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); return o; });
    h.bones.forEach((b, i) => { if (b.p >= 0) bones[b.p].add(bones[i]); });
    this.bones = bones; this.bi = {}; h.bones.forEach((b, i) => { this.bi[b.n] = i; });
    this.root = bones[this.bi.Root] || bones[0];
    this.bindRootY = h.bones[this.bi.Root].t[1];
    const mesh = new THREE.SkinnedMesh(geo, mats);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = true;
    const holder = new THREE.Group(); holder.add(this.root); holder.add(mesh);
    holder.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones, h.invM), new THREE.Matrix4());
    this.mesh = mesh; this.obj = holder; holder.rotation.order = 'YXZ'; const vis = i => !def.hide?.includes(h.groups[i].m); this.lodSet = [{ mesh, geo, body: def.body, groups: h.groups.map((g, i) => ({ start: g.s, count: g.c, mat: i, src: i })).filter(g => vis(g.src)) }]; this.female = /Female/.test(def.body);
    if (def.head) { // borrow another head from the same rig
      const hh = await loadChar(def.head); const hg = hh.geo.clone(); hg.clearGroups();
      const remap = hh.bones.map(b => Math.max(0, h.bones.findIndex(x => x.n === b.n))), si = hg.attributes.skinIndex.array.slice();
      for (let i = 0; i < si.length; i++) si[i] = remap[si[i]]; hg.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); const hm = [];
      hh.groups.forEach(g => { if (g.m === 'head' || g.m === 'opacity') { hg.addGroup(g.s, g.c, hm.length); hm.push(g.m); } });
      const m2 = new THREE.SkinnedMesh(hg, await Promise.all(hm.map(x => charMaterial(def.head, x, def.headMats || {})))); m2.castShadow = true; m2.receiveShadow = true;
      { const gs = []; hh.groups.forEach((g, i) => { if (g.m === 'head' || g.m === 'opacity') gs.push({ start: g.s, count: g.c, mat: gs.length, src: i }); }); this.lodSet.push({ mesh: m2, geo: hg, body: def.head, groups: gs }); } holder.add(m2); m2.bind(mesh.skeleton, new THREE.Matrix4()); this.headMesh = m2; hg.boundingSphere = geo.boundingSphere;
    }
    const s = def.scale || 1; holder.scale.setScalar(s);
    this.layers = []; this.cur = null; this.prev = null; this.fade = 1; this.fadeT = .25; this.t = 0; this.pt = 0; this.rate = 1;
    this.upper = null; this.upperT = 0; this.upperW = 0; this.look = null; this.lookYaw = 0; this.lookPitch = 0; this.talk = 0; this.blink = Math.random() * 4;
    this.pose = null; this.poseW = 0; this.acc = Math.random(); this.lod = 0;
    this.kid = this.bindRootY < .8;
    this.base = h.bones.map(b => new THREE.Quaternion().fromArray(b.q));
    this.clipMap = new Map();
    this.play('idle_neutral_01', 0);
  }
  clip(n) { return clips[(this.female ? 'f_' : 'm_') + n] || clips['m_' + n] || clips['f_' + n]; }
  play(n, fade = .25, { rate = 1, once = false, offset } = {}) {
    const c = this.clip(n); if (!c) { console.warn('no clip', n); return; }
    this.rate = rate; if (this.cur === c && this.once === once && !once) return;
    this.prev = this.cur; this.pt = this.t; this.prate = this.rate; this.cur = c; this.t = offset ?? (once ? 0 : c.speed ? this.t % c.dur : Math.random() * c.dur); this.fade = 0; this.fadeT = Math.max(fade, 1e-3); this.once = once; this.curName = n; this.ended = false;
  }
  /** gesture on the upper body only, legs keep the base clip */
  gesture(n, { loop = true, w = 1, offset } = {}) { const c = n ? this.clip(n) : null; if (c && this.upper === c) { this.upperGoal = w; return; } if (c) { this.upper = c; this.upperT = offset ?? (loop ? Math.random() * c.dur : 0); this.upperLoop = loop; } this.upperGoal = c ? w : 0; }
  /** [[time, side], ...] of every heel strike in a gait clip */
  strikes(c) {
    if (c.hits) return c.hits; const N = 60, H = c.hits = [], v = new THREE.Vector3(); const F = ['L_Foot', 'R_Foot'].map(n => this.bi[n]); if (F.some(i => i == null)) return H; const Y = [[], []];
    for (let i = 0; i < N; i++) { this._sample(c, i / N * c.dur, 1); F.forEach((b, k) => { v.set(0, 0, 0); let o = this.bones[b]; while (o && o !== this.obj) { v.applyQuaternion(o.quaternion).add(o.position); o = o.parent; } Y[k].push(v.y); }); }
    Y.forEach((y, k) => { const lo = Math.min(...y), th = lo + (Math.max(...y) - lo) * .16; let last = -1; for (let i = 0; i < N; i++) if (y[(i + N - 1) % N] > th && y[i] <= th) { const t = i / N * c.dur; if (last < 0 || t - last > .22) { H.push([t, k ? 1 : -1]); last = t; } } }); H.sort((a, b) => a[0] - b[0]); return H;
  }
  /** 0..1 through the present step, 0 = heel down; drives the camera's rise and fall */
  get stride() { const H = this.cur?.hits; if (!H?.length) return 0; const d = this.cur.dur / H.length; return (((this.t - H[0][0]) / d) % 1 + 1) % 1; }
  _map(c) { let m = this.clipMap.get(c); if (!m) { m = c.bones.map(b => this.bi[b] ?? -1); this.clipMap.set(c, m); } return m; }
  _sample(c, t, w, filter) {
    const f = clamp(t / c.dur, 0, 1) * (c.n - 1), i = Math.min(f | 0, c.n - 2), a = f - i, map = this._map(c), K = 1 / 32767;
    for (let k = 0; k < map.length; k++) {
      const b = map[k]; if (b < 0) continue; if (filter && !filter[b]) continue; if (this.lod > 1 && this.isFinger[b]) continue;
      const T = c.tracks[k]; let x, y, z, q;
      if (T.length === 4) { x = T[0] * K; y = T[1] * K; z = T[2] * K; q = T[3] * K; }
      else { const o = i * 4, a1 = 1 - a; x = (T[o] * a1 + T[o + 4] * a) * K; y = (T[o + 1] * a1 + T[o + 5] * a) * K; z = (T[o + 2] * a1 + T[o + 6] * a) * K; q = (T[o + 3] * a1 + T[o + 7] * a) * K; }
      const B = this.bones[b].quaternion;
      if (w >= .999) { const l = 1 / Math.hypot(x, y, z, q); B.set(x * l, y * l, z * l, q * l); }
      else { const d = B.x * x + B.y * y + B.z * z + B.w * q, s = d < 0 ? -w : w, r = 1 - w; const X = B.x * r + x * s, Y = B.y * r + y * s, Z = B.z * r + z * s, W = B.w * r + q * s, l = 1 / Math.hypot(X, Y, Z, W); B.set(X * l, Y * l, Z * l, W * l); }
    }
    if (!filter) {
      const R = c.root, o = i * 4, s = 1e-4, hr = this.bindRootY / .8952; const p = this.root.position;
      const x = (R[o] * (1 - a) + R[o + 4] * a) * s, y = (R[o + 1] * (1 - a) + R[o + 5] * a) * s * (this.female ? 1 : 1), z = (R[o + 2] * (1 - a) + R[o + 6] * a) * s;
      const yy = y * (this.kid ? hr : 1);
      if (w >= .999) p.set(x, yy, z); else p.set(p.x + (x - p.x) * w, p.y + (yy - p.y) * w, p.z + (z - p.z) * w);
    }
  }
  get isFinger() { return this._fin ??= this.h.bones.map(b => FINGERS.test(b.n)); }
  get upperMask() { return this._up ??= (() => { const up = new Set(['Spine1', 'Spine2', 'Neck', 'Head']); const r = this.h.bones.map(() => false); this.h.bones.forEach((b, i) => { if (up.has(b.n) || (b.p >= 0 && r[b.p])) r[i] = true; }); return r; })(); }
  setGeoLod(l) { if (l === this.geoLod) return; this.geoLod = l; for (const s of this.lodSet) s.mesh.geometry = l ? lodGeo(s.geo, s.body, s.groups, l - 1) : s.geo; }
  update(dt, camDist = 0) {
    this.setGeoLod(camDist < 10 ? 0 : camDist < 30 ? 1 : 2); const sh = camDist < 45; if (this.mesh.castShadow !== sh) for (const s of this.lodSet) s.mesh.castShadow = sh;
    this.lod = camDist < 14 ? 0 : camDist < 35 ? 1 : 2;
    this.acc += dt; const step = camDist < 22 ? 0 : camDist < 50 ? 1 / 30 : camDist < 90 ? 1 / 15 : 1 / 8;
    if (this.acc < step) return; dt = this.acc; this.acc = 0;
    if (camDist > 260) return;
    if (!this.mesh.visible && !this.forceUpdate) return;
    const t0 = this.t; this.t += dt * this.rate; const c = this.cur;
    if (this.onStep && c.speed && this.lod < 2) { const a = t0 % c.dur, b = this.t, m = c.dur; for (const [q, side] of this.strikes(c)) if (this.rate > 0 ? (q > a && q <= b) || q + m <= b : (q < a && q >= b) || q - m >= b) if (this.fade > .35) this.onStep(side); }
    if (this.once) { if (this.t >= c.dur) { this.t = c.dur; this.ended = true; } } else this.t = (this.t % c.dur + c.dur) % c.dur;
    if (this.fade < 1 && this.prev) {
      this.fade = Math.min(1, this.fade + dt / this.fadeT); this.pt = (this.pt + dt) % this.prev.dur;
      this._sample(this.prev, this.pt, 1); const f = this.fade; this._sample(c, this.t, f * f * (3 - 2 * f));
    } else this._sample(c, this.t, 1);
    if (this.upper) {
      this.upperW += ((this.upperGoal ?? 0) - this.upperW) * Math.min(1, dt * 6); this.upperT += dt;
      if (this.upperT > this.upper.dur) { if (this.upperLoop) this.upperT %= this.upper.dur; else { this.upperT = this.upper.dur; this.upperGoal = 0; } }
      if (this.upperW > .01) this._sample(this.upper, this.upperT, this.upperW, this.upperMask); else if (!this.upperGoal) this.upper = null;
    }
    if (this.poseFn) this.poseFn(this, dt);
    // look-at
    if (this.lod < 2) {
      let ty = 0, tp = 0; if (this.look) {
        const s = this.obj.scale.x; _v.copy(this.look).sub(this.obj.position); const yaw = Math.atan2(_v.x, _v.z) - this.obj.rotation.y;
        ty = wrapPi(yaw); if (Math.abs(ty) > 1.9) ty = 0; ty = clamp(ty, -1.05, 1.05); tp = clamp(Math.atan2(_v.y - 1.62 * s, Math.hypot(_v.x, _v.z)), -.5, .5);
      }
      this.lookYaw += (ty - this.lookYaw) * Math.min(1, dt * 5); this.lookPitch += (tp - this.lookPitch) * Math.min(1, dt * 5);
      if (Math.abs(this.lookYaw) > .01 || Math.abs(this.lookPitch) > .01) { this.worldRot('Neck', -this.lookPitch * .4, this.lookYaw * .4, 0); this.worldRot('Head', -this.lookPitch * .6, this.lookYaw * .55, 0); }
    }
    if (this.lod === 0) { // face: jaw while talking, blinking
      const j = this.bi.MJaw; if (j != null) { const B = this.bones[j]; B.quaternion.copy(this.base[j]); if (this.talk > 0) { this.talk -= dt; const a = this.mouth != null ? this.mouth * .24 : Math.abs(Math.sin(this.t * 11) * Math.sin(this.t * 7.3 + 1)) * .16; _q.setFromAxisAngle(_v.set(0, 0, 1), -a); B.quaternion.multiply(_q); } }
    }
  }
  /** rotate a bone about character-space axes (x = pitch, y = yaw, z = roll) */
  worldRot(name, x, y, z, w = 1) {
    const i = this.bi[name]; if (i == null) return; const b = this.bones[i];
    // parent rotation in character space
    _q.identity(); let p = b.parent; while (p && p !== this.obj) { _q.premultiply(p.quaternion); p = p.parent; }
    _q2.setFromEuler(_e.set(x * w, y * w, z * w, 'YXZ')); // desired delta in char space
    const inv = _q.clone().invert(); b.quaternion.premultiply(inv.multiply(_q2).multiply(_q));
  }
  /** aim a limb bone so that it points along dir (character space) */
  pointBone(name, child, dir, w = 1) {
    const i = this.bi[name], j = this.bi[child]; if (i == null || j == null) return; const b = this.bones[i], c = this.bones[j];
    const pq = new THREE.Quaternion(); let p = b.parent; while (p && p !== this.obj) { pq.premultiply(p.quaternion); p = p.parent; }
    const cur = c.position.clone().applyQuaternion(b.quaternion).applyQuaternion(pq).normalize();
    const d = new THREE.Quaternion().setFromUnitVectors(cur, _v.copy(dir).normalize()); if (w < 1) d.slerp(new THREE.Quaternion(), 1 - w);
    const inv = pq.clone().invert(); b.quaternion.premultiply(inv.multiply(d).multiply(pq));
  }
  /** roll a limb bone about its own length until its thumb side (local z) faces `up` in character space */
  twist(name, sign, up, w = 1) { const b = this.bones[this.bi[name]]; if (!b) return; const pq = new THREE.Quaternion(); let p = b; while (p && p !== this.obj) { pq.premultiply(p.quaternion); p = p.parent; } const d = new THREE.Vector3(1, 0, 0).applyQuaternion(pq), t = new THREE.Vector3(0, 0, sign).applyQuaternion(pq), u = up.clone().addScaledVector(d, -up.dot(d)).normalize(); const a = Math.atan2(new THREE.Vector3().crossVectors(t, u).dot(d), t.dot(u)); b.quaternion.multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), a * w)); }
  /** close the fist around whatever is held */
  curl(side, amt) { const L = this['_curl' + side] ??= ['1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42'].map(n => this.bi[side + '_Finger' + n]); const s = 1; // palms face local +y on both hands
    for (let i = 0; i < L.length; i++) { const b = this.bones[L[i]]; if (b) { b.quaternion.copy(this.base[L[i]]).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), s * amt * (i % 3 ? 1.25 : .85) * (i < 3 && this.trigger ? .35 : 1))); } } const th = this.bones[this.bi[side + '_Finger01']]; if (th) th.quaternion.copy(this.base[this.bi[side + '_Finger01']]).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), s * amt * .5)); }
  boneWorld(name, out) { const b = this.bones[this.bi[name]]; b.updateWorldMatrix(true, false); return out.setFromMatrixPosition(b.matrixWorld); }
  attach(name, obj) { this.bones[this.bi[name]].add(obj); }
  dispose() { release(this.obj); this.obj.removeFromParent(); this.mesh.skeleton.dispose(); }
}
