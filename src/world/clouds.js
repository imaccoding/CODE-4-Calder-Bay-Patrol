// Volumetric cloud layer. Marched into a panorama a strip at a time, so the whole sky costs a fraction of a millisecond a frame
import * as THREE from 'three/webgpu';
import { Fn, Loop, If, Break, uv, vec2, vec3, vec4, float, texture, texture3D, dot, max, min, pow, exp, mix, smoothstep, clamp, fract, sin, cos, atan, sqrt } from 'three/tsl'; import { uniform } from '../core/shared.js';
import { fbm } from './materials.js';
export const C = { sun: uniform(new THREE.Vector3(0, 1, 0)), col: uniform(new THREE.Color()), amb: uniform(new THREE.Color()), hor: uniform(new THREE.Color()), glow: uniform(new THREE.Color()), cover: uniform(.3), dark: uniform(0), t: uniform(0) };
const B = 1.15, H = 1.7; // cloud base and depth, km
/** tiling noise volume: r soft lumps, g round billows, b finer billows, a finest */
function volume() {
  const N = 64, d = new Uint8Array(N ** 3 * 4), h = (x, y, z, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) + Math.imul(s, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }, m = (v, p) => (v % p + p) % p, sm = t => t * t * (3 - 2 * t);
  const cells = (p, s) => { const F = new Float32Array(p ** 3 * 3); for (let z = 0, o = 0; z < p; z++) for (let y = 0; y < p; y++) for (let x = 0; x < p; x++) for (let k = 0; k < 3; k++) F[o++] = h(x, y, z, s + k); return F; };
  const wor = (p, s) => { const F = cells(p, s), o = new Float32Array(N ** 3), g = N / p; for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const X = x / g, Y = y / g, Z = z / g, cx = X | 0, cy = Y | 0, cz = Z | 0; let b = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) { const c = ((m(cz + k, p) * p + m(cy + j, p)) * p + m(cx + q, p)) * 3, u = cx + q + F[c] - X, v = cy + j + F[c + 1] - Y, w = cz + k + F[c + 2] - Z, e = u * u + v * v + w * w; if (e < b) b = e; } o[i] = 1 - Math.min(1, Math.sqrt(b)); } return o; };
  const val = (p, s) => { const F = cells(p, s), o = new Float32Array(N ** 3), g = N / p, at = (x, y, z) => F[((m(z, p) * p + m(y, p)) * p + m(x, p)) * 3]; for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const X = x / g, Y = y / g, Z = z / g, a = X | 0, b = Y | 0, c = Z | 0, u = sm(X - a), v = sm(Y - b), w = sm(Z - c), l = (p, q, t) => p + (q - p) * t; o[i] = l(l(l(at(a, b, c), at(a + 1, b, c), u), l(at(a, b + 1, c), at(a + 1, b + 1, c), u), v), l(l(at(a, b, c + 1), at(a + 1, b, c + 1), u), l(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), u), v), w); } return o; };
  const A = val(4, 1), A2 = val(8, 5), A3 = val(16, 9), B0 = wor(4, 11), B1 = wor(8, 21), B2 = wor(16, 31); for (let i = 0; i < N ** 3; i++) { d[i * 4] = (A[i] * .55 + A2[i] * .3 + A3[i] * .15) * 255; d[i * 4 + 1] = (B0[i] * .65 + B1[i] * .35) * 255; d[i * 4 + 2] = (B1[i] * .65 + B2[i] * .35) * 255; d[i * 4 + 3] = B2[i] * 255; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const V = volume(), vol = p => texture3D(V, p, 0);
/** where each texel starts its march, in sixteenths of a step. Every second column and row adds up to the same (30) and has one start in each quarter,
 *  so the four taps in Clouds.at() average the pattern away wherever they land between texels */
const START = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 1, 7, 6, 2, 3, 5, 4, 9, 8, 14, 15, 11, 10, 12, 13].map(v => Math.round((v + .5) / 16 * 255))), 4, 4, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })();
/** 0..1 how much cloud there is at a point (km east, height 0..1 in the layer, km south): flat bases, heaped tops */
const shape = Fn(([p]) => {
  const q = vec2(p.x.add(C.t), p.z.add(C.t.mul(.35))).toVar(), n = vol(vec3(q.x.div(17), q.y.div(17), .31)).r.mul(.72).add(vol(vec3(q.x.div(6.1), q.y.div(6.1), .77)).g.mul(.28)).toVar(); const lo = mix(float(.665), float(.12), pow(C.cover, 1.6)), m = clamp(n.sub(lo).div(.17), 0, 1).toVar();
  const puff = vol(vec3(q.x.div(3.4), p.y.mul(.5), q.y.div(3.4))).g; const top = sqrt(m).mul(mix(float(.62), float(1), C.cover)); return clamp(top.sub(p.y).add(puff.sub(.5).mul(.55)).mul(3.6), 0, 1).mul(smoothstep(0, .07, p.y)).mul(smoothstep(0, .12, m));
});
const density = Fn(([p]) => { const d = shape(p).toVar(); If(d.greaterThan(.001), () => { const e = vol(vec3(p.x.add(C.t.mul(1.3)).div(1.35), p.y.mul(1.25), p.z.div(1.35))); d.assign(clamp(d.sub(e.b.oneMinus().mul(.62).add(e.a.oneMinus().mul(.3)).mul(d.mul(-.75).add(.95)).mul(.8)), 0, 1)); }); return d; });
/** ground covered by the shadow map: x0, z0, size (metres) */
const G0 = [-5400, -2800, 8000];
const ground = Fn(() => { const w = uv().mul(G0[2]).add(vec2(G0[0], G0[1])).div(1000), k = C.sun.xz.div(C.sun.y.max(.22)), tau = float(0).toVar(); for (const h of [.18, .42, .7]) { const q = w.add(k.mul(float(B).add(H * h))); tau.addAssign(shape(vec3(q.x, h, q.y))); } return vec4(vec3(exp(tau.mul(-1.7))), 1); });
/** panorama coordinates: more rows near the horizon, where the clouds are */
export const skyUV = d => vec2(atan(d.z, d.x).div(6.2831853).add(.5), sqrt(clamp(d.y, 0, 1)));
const march = SIZE => Fn(() => {
  const u = uv(), a = u.x.sub(.5).mul(6.2831853), y = u.y.mul(u.y).max(.0004).toVar(), r = sqrt(float(1).sub(y.mul(y)).max(0)), d = vec3(cos(a).mul(r), y, sin(a).mul(r)).toVar(); const k = y.add(.045).toVar(), N = 48, step_ = float(1 / N); const j = texture(START, u.mul(vec2(...SIZE)).div(4)).r; const sd = dot(d, C.sun), T = float(1).toVar(), L = vec3(0).toVar(), D = float(0).toVar();
  const phase = pow(max(sd, 0), 10).mul(2.2).add(pow(max(sd, 0), 2).mul(.35)).add(.72), S = C.sun, ds = float(.16); const kk = min(float(H).div(k), 9);
  Loop({ start: 0, end: N, type: 'int' }, ({ i }) => {
    const h = float(i).add(j).mul(step_), t = float(B).add(h.mul(H)).div(k), p = vec3(d.x.mul(t), h, d.z.mul(t)).toVar(), n = density(p).toVar();
    If(n.greaterThan(.004), () => {
      const tau = float(0).toVar(); for (const [q, w] of [[.7, 1], [2, 1.6], [4.6, 2.6]]) tau.addAssign(shape(p.add(vec3(S.x, S.y.max(.16).div(H), S.z).mul(ds.mul(q)))).mul(w));
      const beer = exp(tau.mul(-1.15)).mul(.84).add(exp(tau.mul(-.26)).mul(.3)), powder = float(1).sub(exp(n.mul(-5)).mul(.45)); const lit = C.col.mul(beer).mul(phase).mul(powder).add(C.amb.mul(h.mul(.75).add(.42))).add(C.glow.mul(h.oneMinus()));
      const al = float(1).sub(exp(n.mul(kk).mul(step_).mul(-26))); L.addAssign(lit.mul(al).mul(T)); D.addAssign(t.mul(al).mul(T)); T.mulAssign(al.oneMinus()); If(T.lessThan(.015), () => { Break(); });
    });
  });
  // a veil of high cirrus above
  const a0 = T.oneMinus(), pc = d.xz.div(y.add(.09)).add(vec2(C.t.mul(.6), 0)), w = fbm(vec2(pc.x.mul(.55), pc.y.mul(1.9)).add(fbm(pc.mul(.7)).mul(1.4))), ci = smoothstep(.46, .86, w).mul(smoothstep(.02, .3, y)).mul(mix(float(.34), float(.1), C.dark)); L.addAssign(C.col.mul(.62).add(C.amb.mul(.9)).mul(ci).mul(T)); const A = a0.add(T.mul(ci)).toVar();
  // distance haze
  const f = float(1).sub(exp(D.div(a0.max(.001)).mul(-.05))).mul(a0); L.assign(mix(L, C.hor.mul(A), f.div(A.max(.001)).clamp(0, 1))); const fade = smoothstep(.0, .035, y); return vec4(L.mul(fade), A.mul(fade));
});
export class Clouds {
  constructor(renderer, q) {
    this.r = renderer; const w = this.w = q.ao ? 3072 : 1536, h = this.h = q.ao ? 640 : 320; this.n = q.ao ? 64 : 32; const rt = this.rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.name = 'clouds';
    const m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, fog: false, toneMapped: false }); m.colorNode = march([w, h])(); m.blending = THREE.NoBlending; this.quad = new THREE.QuadMesh(m); this.i = 0; this.key = null;
    const g = this.gt = new THREE.RenderTarget(384, 384, { depthBuffer: false, generateMipmaps: false }), gm = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, fog: false, toneMapped: false }); g.texture.name = 'cloudShade'; gm.colorNode = ground(); gm.blending = THREE.NoBlending; this.gq = new THREE.QuadMesh(gm);
  }
  /** cloud colour (premultiplied) and cover in a direction */
  at(d) { const c = skyUV(d).toVar(), t = (x, y) => texture(this.rt.texture, c.add(vec2(x / this.w, y / this.h))); return t(-1, -1).add(t(1, -1)).add(t(-1, 1)).add(t(1, 1)).mul(.25); }
  /** share of the sunlight that reaches a point on the ground */
  shade(p) { return mix(float(.3), float(1), texture(this.gt.texture, p.xz.sub(vec2(G0[0], G0[1])).div(G0[2])).r); }
  drawShade() { const r = this.r, T = r.getRenderTarget(); r.setRenderTarget(this.gt); this.gq.render(r); r.setRenderTarget(T); }
  draw(x, w) { const r = this.r, rt = this.rt, T = r.getRenderTarget(), ac = r.autoClear; rt.scissorTest = w < this.w; rt.scissor.set(x, 0, w, this.h); r.setRenderTarget(rt); r.autoClear = w >= this.w; this.quad.render(r); r.setRenderTarget(T); r.autoClear = ac; }
  /** one strip a frame; all of it when the light has jumped */
  update(dt, key) { C.t.value += dt * .0045; if (this.key == null || Math.abs(key - this.key) > 1.1) { this.key = key; this.i = 0; this.draw(0, this.w); this.drawShade(); return; } this.key += (key - this.key) * Math.min(1, 2 / this.n); const s = this.w / this.n; this.draw(this.i * s, s); this.i = (this.i + 1) % this.n; if (this.i % 16 === 0) this.drawShade(); }
}
