// Time of day, weather, clouds, image-based light and fog
import * as THREE from 'three/webgpu';
import { Fn, uniform, vec2, vec3, vec4, float, positionWorld, positionLocal, cameraPosition, normalize, dot, max, min, pow, exp, mix, smoothstep, clamp, fract, floor, sin, abs, length, fog, step, positionView, screenUV, attribute, instanceIndex, hash, time, Discard, uv, varying, mrt, modelWorldMatrix, cameraProjectionMatrix, cameraViewMatrix } from 'three/tsl';
import { fbm, U } from './materials.js';
import { lampPower } from './lights.js';
import { clamp as cl, lerp, smooth, damp } from '../core/util.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
const K = [ // elevation deg: zenith, horizon, sun/moon colour, intensity, env gain
  [-18, [.0045, .0065, .014], [.018, .019, .026], [.5, .6, .85], .12, .5], [-9, [.010, .016, .036], [.040, .042, .062], [.5, .6, .85], .12, .7], [-4, [.045, .075, .16], [.30, .17, .13], [1, .45, .2], .0, .9], [0, [.12, .20, .38], [.95, .44, .18], [1, .42, .15], .9, 1], [6, [.24, .35, .55], [1.0, .70, .42], [1, .66, .38], 4.6, 1], [18, [.23, .38, .64], [.86, .84, .80], [1, .86, .68], 7.6, 1], [40, [.20, .36, .66], [.74, .81, .88], [1, .93, .83], 9.0, 1], [90, [.18, .34, .66], [.70, .79, .90], [1, .95, .88], 9.4, 1]];
const mixK = e => { let i = 0; while (i < K.length - 2 && e > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = cl((e - a[0]) / (b[0] - a[0]), 0, 1); const L = (p, q) => Array.isArray(p) ? p.map((v, j) => lerp(v, q[j], t)) : lerp(p, q, t); return [0, 1, 2, 3, 4, 5].map(j => L(a[j], b[j])); };
const S = { sun: uniform(new THREE.Vector3(0, 1, 0)), moon: uniform(new THREE.Vector3(0, 1, 0)), zen: uniform(new THREE.Color()), hor: uniform(new THREE.Color()), sunC: uniform(new THREE.Color()), cover: uniform(.35), dark: uniform(0), stars: uniform(0), city: uniform(0), t: uniform(0), fogD: uniform(.0012), fogC: uniform(new THREE.Color()), disk: uniform(1), indoor: uniform(0), flash: uniform(0) };
export const skyU = S;
const skyColor = Fn(([d0, withDisk]) => {
  const d = normalize(d0).toVar(), h = max(d.y, 0); const sd = max(dot(d, S.sun), 0);
  const base = mix(S.hor, S.zen, pow(h, .42)).toVar(); const low = exp(h.mul(-5.5));
  base.addAssign(S.sunC.mul(pow(sd, 6).mul(.18).add(pow(sd, 48).mul(.35)).add(pow(sd, 420).mul(1.2))).mul(low.mul(.7).add(.3)));
  base.addAssign(vec3(1, .62, .34).mul(S.city).mul(exp(h.mul(-7))).mul(.05));
  // stars + moon
  const q = d.mul(210), c = floor(q), r = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)); const st = smoothstep(.9972, 1, r).mul(smoothstep(.65, .1, length(fract(q).sub(.5)))).mul(smoothstep(.02, .3, d.y)); base.addAssign(vec3(.9, .95, 1).mul(st).mul(S.stars).mul(1.3));
  const md = dot(d, S.moon); base.addAssign(vec3(.95, .97, 1).mul(smoothstep(.99985, .99991, md).mul(2.4).add(pow(max(md, 0), 900).mul(.12))).mul(S.stars.mul(.85).add(.05)));
  base.addAssign(S.sunC.mul(smoothstep(.99988, .99996, dot(d, S.sun))).mul(60).mul(withDisk).mul(S.disk));
  // cloud sheet
  const yy = max(d.y, .015), p = d.xz.div(yy.add(.09)).mul(.85); const w = S.t; const n = fbm(p.mul(.9).add(w)).add(fbm(p.mul(3.1).sub(w.mul(1.7))).mul(.35)).div(1.35); const n2 = fbm(p.mul(.9).add(w).add(S.sun.xz.mul(.16)));
  const cv = smoothstep(S.cover.oneMinus().mul(.72).add(.16), S.cover.oneMinus().mul(.72).add(.42), n); const thick = smoothstep(.3, .9, n); const shade = clamp(n2.sub(n).mul(2.4).add(.62), .2, 1);
  const lit = S.sunC.mul(.3).mul(shade).add(S.zen.mul(.55)).add(S.hor.mul(.62)).mul(mix(float(1), float(.42), thick.mul(S.dark.mul(.6).add(.4)))).add(vec3(1, .66, .4).mul(S.city).mul(.012)).add(S.sunC.mul(pow(sd, 14)).mul(.8).mul(thick.oneMinus()));
  const fade = smoothstep(.0, .16, d.y); const grey = mix(S.hor, S.zen, .35).mul(mix(float(1), float(.55), S.dark)); const over = mix(lit, grey.mul(shade.mul(.4).add(.72)), S.dark);
  const col = mix(base, over, cv.mul(fade).mul(.94)).toVar(); col.addAssign(vec3(.7, .8, 1).mul(S.flash).mul(.8));
  return mix(col, S.fogC, smoothstep(.05, -.02, d.y));
});
export class Sky {
  constructor(renderer, scene, camera, q) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.minutes = 14 * 60; this.day = 45; this.weather = { cover: .3, wet: 0, rain: 0, fog: 0, dark: 0 }; this.goal = { ...this.weather };
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.colorNode = skyColor(positionWorld.sub(cameraPosition), float(1)); this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), m); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    const em = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); { const c = skyColor(positionLocal, float(0)), l = c.dot(vec3(.3, .55, .15)); em.colorNode = mix(vec3(l).mul(vec3(1.05, 1, .93)), c, mix(float(.36), float(.85), U.night)); } /* the eye white-balances skylight: keep shade cool, not blue */ this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), em));
    const gm = new THREE.MeshBasicNodeMaterial({ fog: false }); this.groundC = uniform(new THREE.Color(.1, .1, .1)); gm.colorNode = this.groundC; const gd = new THREE.Mesh(new THREE.CircleGeometry(9.8, 24), gm); gd.rotation.x = -Math.PI / 2; gd.position.y = -.9; this.envScene.add(gd);
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envRT = null; this.envT = -1e9;
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.camera.near = 1; sun.shadow.camera.far = 900; sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.camera.layers.enable(2); scene.add(sun, sun.target);
    if (q.shadow) { const csm = this.csm = new CSMShadowNode(sun, { cascades: q.cascades, maxFar: q.shadowFar, mode: 'custom', lightMargin: 180, customSplitsCallback: (n, near, far, br) => { const s = { 1: [1], 2: [.14, 1], 3: [.055, .22, 1], 4: [.035, .11, .34, 1] }[n]; br.push(...s); } }); csm.fade = true; sun.shadow.shadowNode = csm; } else sun.castShadow = false;
    // fog: coloured by the sky behind it, thicker near the ground
    const fd = length(positionWorld.sub(cameraPosition)), dir = positionWorld.sub(cameraPosition).div(max(fd, .001)); const sc = pow(max(dot(dir, S.sun), 0), 8); const fc = S.fogC.add(S.sunC.mul(sc).mul(.12)); const hf = clamp(exp(positionWorld.y.max(0).mul(-.012)), 0, 1);
    scene.fogNode = fog(fc, float(1).sub(exp(fd.mul(S.fogD).mul(hf).negate())).mul(S.indoor.oneMinus()));
    this.rainMesh = this._rain(); scene.add(this.rainMesh); this.elev = 40; this.indoor = false;
  }
  _rain() {
    const n = 9000, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; this.rainU = uniform(0); const off = uniform(new THREE.Vector3()); this.rainOff = off;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }); const i = float(instanceIndex); const h = k => hash(i.mul(1.37).add(k * 97.3)); const B = 26; const sp = h(3).mul(4).add(9);
    const base = vec3(h(0).mul(B), h(1).mul(16).sub(this.rainU.mul(sp)), h(2).mul(B)); const wrap = (v, s) => v.sub(floor(v.div(s)).mul(s)); const loc = vec3(wrap(base.x.sub(off.x), B).sub(B / 2), wrap(base.y.sub(off.y), 16).sub(6), wrap(base.z.sub(off.z), B).sub(B / 2)); const wp = loc.add(vec3(off.x, off.y, off.z)); const side = normalize(vec3(loc.z, 0, loc.x.negate())); const L = h(5).mul(.25).add(.32);
    const wpos = wp.add(side.mul(positionLocal.x).mul(.0045)).add(vec3(.05, 1, .02).mul(positionLocal.y.mul(L))); m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(wpos, 1))); m.colorNode = S.hor.mul(.55).add(S.zen.mul(.4)).add(vec3(.10, .085, .07).mul(U.lamp)).add(.012); m.opacityNode = positionLocal.y.mul(.9).mul(positionLocal.y.oneMinus().mul(2)).mul(.3).mul(step(h(7), U.rain)).mul(varying(smoothstep(.8, 3.2, length(loc)), 'rainNear')); m.mrtNode = mrt({ normal: vec4(0), metalrough: vec4(0), velocity: vec4(0) }); /* streaks add light only: writing surface data would punch holes in AO and reflections */ const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.visible = false; me.renderOrder = 20; return me;
  }
  /** a lightning flash: two or three quick flickers, k = how close */
  strike(k = 1) { this.bolt = { t: 0, k }; }
  setWeather(w, instant) { const P = { clear: { cover: .22, wet: 0, rain: 0, fog: 0, dark: 0 }, cloudy: { cover: .62, wet: 0, rain: 0, fog: .12, dark: .25 }, overcast: { cover: .95, wet: .12, rain: 0, fog: .3, dark: .75 }, fog: { cover: .8, wet: .25, rain: 0, fog: 1, dark: .55 }, drizzle: { cover: .97, wet: .75, rain: .3, fog: .4, dark: .85 }, rain: { cover: 1, wet: 1, rain: 1, fog: .5, dark: 1 } }[w]; this.name = w; this.goal = { ...P }; if (instant) { this.weather = { ...P }; this.envT = -1e9; } }
  /** minutes since midnight -> sun vector (Calder Bay sits near 36.6°N) */
  sunPos(min) { const lat = .639, dec = -.23; const H = (min / 60 - 12.2) / 24 * Math.PI * 2; const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)); const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)); return [alt, new THREE.Vector3(-Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt))]; }
  update(dt, minutes, focus) {
    this.minutes = minutes; const [alt, v] = this.sunPos(minutes); const e = this.elev = alt * 57.2958; for (const k in this.goal) this.weather[k] = damp(this.weather[k], this.goal[k], k === 'wet' ? (this.goal.wet > this.weather.wet ? .05 : .008) : .06, dt); const w = this.weather;
    const [, zen, hor, sc, I, env] = mixK(e); const dk = 1 - w.dark * .55, gr = (a, k) => { const l = a[0] * .3 + a[1] * .55 + a[2] * .15; return a.map(x => lerp(x, l, k) * dk); };
    const z2 = gr(zen, w.dark * .8), h2 = gr(hor, w.dark * .75); const night = smooth(1.5, -6.5, e); { const g = night * (.12 + w.dark * .88); [.017, .0138, .0118].forEach((v, i) => { z2[i] += v * g; h2[i] += v * g * 1.7; }); /* street light thrown back by the cloud base */ } S.zen.value.setRGB(...z2); S.hor.value.setRGB(...h2); const nightF = this.night = night; S.sun.value.copy(v); const mv = new THREE.Vector3(-v.x * .6 + .3, Math.max(.35, -v.y), -v.z * .7 + .2).normalize(); S.moon.value.copy(mv);
    const clear = 1 - w.dark * .93; S.sunC.value.setRGB(sc[0] * I * clear, sc[1] * I * clear, sc[2] * I * clear).multiplyScalar(e > -4 ? .17 : 0); S.cover.value = w.cover; S.dark.value = w.dark; S.stars.value = night * (1 - w.dark); S.city.value = night; S.t.value += dt * .0016; if (this.bolt) { const b = this.bolt; b.t += dt; const f = b.t; S.flash.value = this.indoor || f > .7 ? 0 : b.k * (Math.exp(-f * 26) + (f > .13 ? .75 * Math.exp(-(f - .13) * 22) : 0) + (f > .3 ? .45 * Math.exp(-(f - .3) * 11) : 0)); if (f > .7) this.bolt = null; } S.disk.value = clear;
    const fogC = h2.map((x, i) => lerp(x, z2[i], .3)); S.fogC.value.setRGB(...fogC); if (night > 0) { S.fogC.value.r += night * .012; S.fogC.value.g += night * .009; S.fogC.value.b += night * .007; } S.fogD.value = .00062 + w.fog * .0062 + w.rain * .0016; 
    const isDay = e > -3.2; const D = isDay ? v : mv; const L = isDay ? I * clear : .2 * (1 - w.dark * .8); this.sun.color.setRGB(...(isDay ? sc : [.55, .66, 1])); this.sun.intensity = this.indoor ? 0 : L * (isDay ? smooth(-3, 1.5, e) : 1); const q = this._q ||= new THREE.Vector3(); if (!this._d || this._d.distanceTo(D) > .0022) { this._d = D.clone(); } const DD = this._d.clone(); if (DD.y < .06) { DD.y = .06; DD.normalize(); } this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(DD, 320);
    U.wet.value = this.indoor ? 0 : w.wet; U.rain.value = this.indoor ? 0 : w.rain; U.t.value += dt; U.night.value = Math.max(night, w.dark * .25); this.lampsOn = damp(this.lampsOn ?? night, e < 1.2 + w.dark * 6 ? 1 : 0, 1.2, dt); U.lamp.value = this.lampsOn; lampPower.value = this.lampsOn * 2.6; const hr = minutes / 60 % 24; U.shopLit.value = hr > 6.5 && hr < 22.5 ? 1 : .12; U.wind.value = .35 + w.dark * .5 + w.rain * .4;
    this.rainMesh.visible = w.rain > .02 && !this.indoor; if (this.rainMesh.visible) { this.rainU.value += dt; this.rainOff.value.copy(this.camera.position); } this.dome.position.copy(this.camera.position); S.indoor.value = this.indoor ? 1 : 0;
    this.scene.environmentIntensity = this.indoor ? .16 : env * (1.12 + night * .8); this.envGain = env; this.groundC.value.setRGB(...h2.map((x, i) => (x * .16 + sc[i] * L * .035) * (1 - w.wet * .35) + night * .006));
    const now = performance.now(); if (now - this.envT > 9000 && (this.envKey == null || Math.abs(this.envKey - (e + w.dark * 30 + w.cover * 10)) > .35)) { this.envT = now; this.envKey = e + w.dark * 30 + w.cover * 10; const rt = this.pmrem.fromScene(this.envScene, 0, .1, 100, { size: 128, renderTarget: this.envRT }); this.envRT = rt; this.scene.environment = rt.texture; }
    // exposure follows the light the way a camera would
    const target = this.indoor ? this.inEV || 1.2 : lerp(lerp(1.0, 1.5, smooth(12, -1, e)), 2.4, night) * (1 + w.dark * .5 * (1 - night)); this.exposure = damp(this.exposure ?? target, target, 1.4, dt);
  }
}
