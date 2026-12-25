// Volumetric cloud layer. Marched into a panorama a strip at a time, so the whole sky costs a fraction of a millisecond a frame
import * as THREE from 'three/webgpu';
import { Fn, Loop, If, Break, uv, vec2, vec3, vec4, float, texture, texture3D, dot, normalize, max, min, pow, exp, mix, smoothstep, clamp, fract, sin, cos, atan, sqrt } from 'three/tsl'; import { uniform } from '../core/shared.js';
import { fbm } from './materials.js';
export const C = { sun: uniform(new THREE.Vector3(0, 1, 0)), col: uniform(new THREE.Color()), amb: uniform(new THREE.Color()), hor: uniform(new THREE.Color()), glow: uniform(new THREE.Color()), cover: uniform(.3), dark: uniform(0), t: uniform(0), az: uniform(new THREE.Vector2(0, 1)), side: uniform(new THREE.Color()), near: uniform(new THREE.Color()), far: uniform(new THREE.Color()) };
/** colour of the air low over the horizon in a direction: bright towards the sun, blue away from it */
export const air = d => { const c = dot(normalize(d.xz.add(vec2(1e-5, 0))), C.az), a = max(c, 0), b = max(c.negate(), 0); return C.side.add(C.near.sub(C.side).mul(a.mul(a).mul(a))).add(C.far.sub(C.side).mul(b.mul(b))); };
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
/** x: 0..1 how much cloud there is at a point (km east, height 0..1 in the layer, km south): flat bases, heaped tops; y: how thick the cloud is here from base to top */
const shape = Fn(([p]) => {
  const q = vec2(p.x.add(C.t), p.z.add(C.t.mul(.35))).toVar(), n = vol(vec3(q.x.div(19), q.y.div(19), .31)).r.mul(.62).add(vol(vec3(q.x.div(7.3), q.y.div(7.3), .77)).g.mul(.24)).add(vol(vec3(q.x.div(3.1), q.y.div(3.1), .13)).g.mul(.14)).toVar(); const lo = mix(float(.71), float(.08), pow(C.cover, 1.3)), m = clamp(n.sub(lo).div(mix(float(.2), float(.3), C.cover)), 0, 1).toVar();
  /* towers lean with the wind and swell in heaps; the base is flat, but not a ruler's edge */ const w = vec2(q.x.sub(p.y.mul(.35)), q.y), puff = vol(vec3(w.x.div(2.3), p.y.mul(.62), w.y.div(2.3))).g; const top = sqrt(m).mul(mix(float(.55), float(1), C.cover)), lump = puff.oneMinus().mul(.11); return vec2(clamp(top.sub(p.y).add(puff.sub(.52).mul(.78)).mul(2.5), 0, 1).mul(smoothstep(lump, lump.add(.07), p.y)).mul(smoothstep(.05, .3, m)), m);
});
/** the same with its edges eaten into cauliflower heads, wispier near the base */
const density = Fn(([p0, far]) => { /* the air stirs the heaps, so none of them is a ball */ const z = vec3(p0.x.add(C.t), p0.y.mul(H), p0.z), a = vol(z.div(1.9)), b = vol(z.div(.62).add(.21)), p = p0.add(vec3(a.r.sub(.5).mul(.62).add(b.r.sub(.5).mul(.2)), a.a.sub(.45).mul(.16).add(b.g.sub(.5).mul(.07)), a.b.sub(.5).mul(.5).add(b.b.sub(.5).mul(.16)))).toVar(), s = shape(p).toVar(), d = s.x.toVar(); If(d.greaterThan(.001), () => { const q = vec3(p.x.add(C.t.mul(1.3)), p.y.mul(H), p.z), e = vol(q.div(1.25)), f = vol(q.div(.47).add(.37)), g = vol(q.div(.83).add(vec3(.61, .13, .29))); const heads = e.b.mul(.4).add(e.a.mul(.17)).add(g.b.mul(.17)).add(mix(f.b.mul(.55).add(f.a.mul(.45)), float(.5), far).mul(.28)).oneMinus(); const rim = d.mul(-.92).add(1.04); d.assign(clamp(d.sub(heads.mul(rim).mul(1.12)).mul(1.7), 0, 1)); d.assign(d.mul(d.mul(.55).add(.45))); /* edges thin out instead of stopping */ }); return vec2(d, s.y); });
/** ground covered by the shadow map: x0, z0, size (metres) */
const G0 = [-5400, -2800, 8000];
const ground = Fn(() => { const w = uv().mul(G0[2]).add(vec2(G0[0], G0[1])).div(1000), k = C.sun.xz.div(C.sun.y.max(.22)), tau = float(0).toVar(); for (const h of [.18, .42, .7]) { const q = w.add(k.mul(float(B).add(H * h))); tau.addAssign(shape(vec3(q.x, h, q.y)).x); } return vec4(vec3(exp(tau.mul(-1.7))), 1); });
/** panorama coordinates: more rows near the horizon, where the clouds are */
const ROW = .72; export const skyUV = d => vec2(atan(d.z, d.x).div(6.2831853).add(.5), pow(clamp(d.y, 0, 1), ROW));
const march = SIZE => Fn(() => {
  const u = uv(), a = u.x.sub(.5).mul(6.2831853), y = pow(u.y, 1 / ROW).max(.0004).toVar(), r = sqrt(float(1).sub(y.mul(y)).max(0)), d = vec3(cos(a).mul(r), y, sin(a).mul(r)).toVar(); const k = y.add(.045).toVar(); const j = texture(START, u.mul(vec2(...SIZE)).div(4)).r; const sd = dot(d, C.sun), T = float(1).toVar(), L = vec3(0).toVar(), D = float(0).toVar();
  /* droplets throw light forwards: a bright rim round the sun, soft light elsewhere */ const hg = (g, w) => float(w * (1 - g * g)).div(pow(float(1 + g * g).sub(sd.mul(2 * g)), 1.5)); const phase = hg(.78, .22).min(3.2).add(hg(.25, .5)).add(hg(-.3, .3)), S = C.sun, sy = S.y.max(.13).div(H);
  /* steps grow with distance and never jump over a cloud: far ones used to break up into terraces */ const t = float(B).div(k).toVar(), end = float(B + H).div(k).min(52).toVar(), st = t.mul(.0122).add(.014).toVar(); t.addAssign(st.mul(j));
  Loop({ start: 0, end: 90, type: 'int' }, () => {
    If(t.greaterThan(end), () => { Break(); }); const h = t.mul(k).sub(B).div(H).toVar(), p = vec3(d.x.mul(t), h, d.z.mul(t)).toVar(), q = density(p, smoothstep(9, 26, t)).toVar(), n = q.x;
    If(n.greaterThan(.004), () => {
      const tau = float(0).toVar(); for (const [g, w] of [[.05, .09], [.17, .2], [.5, .36], [1.15, .8]]) { const s = p.add(vec3(S.x, sy, S.z).mul(g)); tau.addAssign((g < .3 ? density(s, float(0)) : shape(s)).x.mul(w)); } /* the near samples see the folds, so every head shades the next */
      const beer = exp(tau.mul(-7)).mul(.8).add(exp(tau.mul(-1.7)).mul(.3)).add(exp(tau.mul(-.45)).mul(.07)), powder = float(1.28).sub(exp(n.mul(-6)).mul(.4)); /* skylight reaches the tops and thin places; the middle of a thick base stays dark */ const sky = mix(float(1), float(.46), q.y.mul(h.oneMinus())).mul(h.mul(.62).add(.5)); const lit = C.col.mul(beer).mul(phase).mul(powder).add(C.amb.mul(sky)).add(C.glow.mul(h.oneMinus().mul(.8).add(.2)).mul(q.y.mul(.6).add(.4)));
      const al = float(1).sub(exp(n.mul(st).mul(-11.5))); L.addAssign(lit.mul(al).mul(T)); D.addAssign(t.mul(al).mul(T)); T.mulAssign(al.oneMinus()); If(T.lessThan(.015), () => { Break(); });
    });
    t.addAssign(st); st.assign(t.mul(.0122).add(.014));
  });
  // a veil of high cirrus above
  const a0 = T.oneMinus(), pc = d.xz.div(y.add(.09)).add(vec2(C.t.mul(.6), 0)), w = fbm(vec2(pc.x.mul(.55), pc.y.mul(1.9)).add(fbm(pc.mul(.7)).mul(1.4))), ci = smoothstep(.46, .86, w).mul(smoothstep(.02, .3, y)).mul(mix(float(.34), float(.1), C.dark)); L.addAssign(C.col.mul(.62).add(C.amb.mul(.9)).mul(ci).mul(T)); const A = a0.add(T.mul(ci)).toVar();
  // distance haze
  const f = float(1).sub(exp(D.div(a0.max(.001)).mul(-.05))).mul(a0); L.assign(mix(L, air(d).mul(A), f.div(A.max(.001)).clamp(0, 1))); const fade = smoothstep(.0, .035, y); return vec4(L.mul(fade), A.mul(fade));
});
export class Clouds {
  constructor(renderer, q) {
    this.r = renderer; const w = this.w = q.ssr ? 4096 : q.ao ? 3072 : 1792, h = this.h = q.ssr ? 1152 : q.ao ? 864 : 512; this.n = q.ssr ? 128 : q.ao ? 96 : 56; const rt = this.rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.name = 'clouds';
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
  update(dt, key) { C.t.value += dt * .0045; if (this.key == null || Math.abs(key - this.key) > 1.1) { this.key = key; this.i = 0; this.draw(0, this.w); this.drawShade(); return; } this.key += (key - this.key) * Math.min(1, 4 / this.n); const s = this.w / this.n; this.draw(this.i * s, s); this.i = (this.i + 1) % this.n; if (this.i % 16 === 0) this.drawShade(); }
}
