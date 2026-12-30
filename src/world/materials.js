// TSL surface shaders: streets with analytic markings, wetness, facades with interior mapping
import * as THREE from 'three/webgpu';
import {
  Fn, If, float, int, vec2, vec3, vec4, attribute, uv, texture, positionWorld, positionLocal, normalWorld, cameraPosition, cameraViewMatrix,
  mix, step, smoothstep, clamp, abs, min, max, fract, floor, mod, sin, cos, exp, dot, length, normalize, log2, fwidth, sign, select, hash, mx_noise_float, time, saturate, pow, varying, positionViewDirection, normalView, instanceIndex, normalGeometry, transformNormalToView, normalLocal, vertexColor, atan, struct, normalMap, varyingProperty, property, output, Discard, frontFacing, faceDirection, instance, cameraFar, cameraNear, frameId, screenCoordinate, interleavedGradientNoise
} from 'three/tsl'; import { uniform } from '../core/shared.js';
import { tex, texArray } from '../core/assets.js'; import { wearTex, TILE_M } from './wear.js'; import { inTownNode } from './nightlook.js';

export const U = {
  wet: uniform(0), rain: uniform(0), night: uniform(0), shopLit: uniform(1), t: uniform(0), wind: uniform(.4), snow: uniform(0), lamp: uniform(0), dayIdx: uniform(1), exposure: uniform(1), flash: uniform(0), beacon: uniform(.6), calm: uniform(0), show: uniform(0), hm: uniform(new THREE.Vector4()), hands: uniform(new THREE.Vector2()),
};
export const h21 = Fn(([p]) => { const q = fract(p.xyx.mul(vec3(.1031, .1030, .0973))).toVar(); q.addAssign(dot(q, q.yzx.add(33.33))); return fract(q.x.add(q.y).mul(q.z)); });
export const h22 = Fn(([p]) => { const q = fract(p.xyx.mul(vec3(.1031, .1030, .0973))).toVar(); q.addAssign(dot(q, q.yzx.add(33.33))); return fract(q.xx.add(q.yz).mul(q.zy)); });
export const vnoise = Fn(([p]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(float(3).sub(f.mul(2))); return mix(mix(h21(i), h21(i.add(vec2(1, 0))), u.x), mix(h21(i.add(vec2(0, 1))), h21(i.add(vec2(1, 1))), u.x), u.y); });
export const fbm = Fn(([p]) => vnoise(p).mul(.5).add(vnoise(p.mul(2.03).add(17.1)).mul(.25)).add(vnoise(p.mul(4.1).add(3.7)).mul(.125)).add(vnoise(p.mul(8.3).add(9.2)).mul(.0625)).div(.9375));
/* the same two read from the fourth channel of the concrete and grass pictures (see core/assets.js): for everything painted on large surfaces. They tile after 64 cells, and blur to their average in the distance */ const NOISE = {}; /* how small to read them (16 dots to a cell), worked out here so that the costly sharpening at flat angles is left out */ export const sizeOf = f => log2(f.x.max(f.y).mul(16)).sub(.5), fbmT = (p, l) => texture(NOISE.f, p.div(64)).level(l || sizeOf(fwidth(p))).a, vnoiseT = (p, l) => texture(NOISE.v, p.div(64)).level(l || sizeOf(fwidth(p))).a, fbmL = p => texture(NOISE.f, p.div(64)).level(0).a;
/** antialiased line of width w at distance d */
export const line = (d, w, aa) => { const a = max(aa, .004); return clamp(float(w * .5).sub(abs(d)).div(a).add(.5), 0, 1).mul(clamp(float(w).div(a), 0, 1)); };
export const boxm = (x, a, b, aa) => { const s = max(aa, .004); return clamp(x.sub(a).div(s).add(.5), 0, 1).mul(clamp(float(b).sub(x).div(s).add(.5), 0, 1)); };

// expanding ring ripples while it rains -> xz normal offset
const ripples = Fn(([p]) => {
  const out = vec2(0).toVar();
  for (const [sc, sp, o] of [[2.2, 1.1, 0], [3.1, 1.37, 5.3]]) {
    const q = p.mul(sc).add(o), c = floor(q), f = fract(q).sub(.5), r = h22(c), ph = fract(U.t.mul(sp).add(r.x)), ctr = r.sub(.5).mul(.5), d = f.sub(ctr), l = length(d).max(.001);
    const w = sin(l.sub(ph.mul(.42)).mul(62)).mul(smoothstep(.06, 0, abs(l.sub(ph.mul(.42))))).mul(ph.oneMinus());
    out.addAssign(d.div(l).mul(w));
  }
  return out;
});
/* tilt of the ground, worked out together with its colour and used again for its normal */ const TILT = property('vec2', 'groundTilt');
/** shared ground wetness: mutates col / rgh / nrm, and leaves the finished tilt for wetNormal. Dry ground skips all of it */
export function wetGround(p, col, rgh, nxz, bias) {
  const n = fbmT(p.mul(.11)).add(fbmT(p.mul(.9)).mul(.18)).toVar(); TILT.assign(nxz);
  If(U.wet.add(U.rain).greaterThan(.004), () => {
  const pud = smoothstep(.62, .74, n.add(bias).add(U.wet.mul(.16))).mul(smoothstep(.25, .8, U.wet));
  const film = U.wet.mul(.85);
  col.mulAssign(mix(float(1), float(.5), film)); col.mulAssign(mix(float(1), float(.62), pud));
  rgh.assign(mix(mix(rgh, rgh.mul(.42), film), float(.035), pud));
  /* rings only where they can be made out: further off they would crawl in every reflection, so there the water is just a little rougher */ const near = smoothstep(30, 8, length(positionWorld.sub(cameraPosition)));
  rgh.assign(max(rgh, U.rain.mul(near.oneMinus()).mul(.13))); TILT.assign(mix(nxz.mul(mix(float(1), float(.55), film)), vec2(0), pud));
    If(U.rain.mul(near).greaterThan(.004), () => { TILT.addAssign(ripples(p).mul(U.rain).mul(near).mul(mix(float(.07), float(.26), pud))); });
  });
}
/** a lit sign: pale plates are dimmed so that the lettering stays readable */
export const signGlow = c => c.mul(mix(float(1), float(.36), smoothstep(.25, .85, c.dot(vec3(.3, .59, .11)))));
export const planarNormal = nxz => transformNormalToView(normalize(vec3(nxz.x, 1, nxz.y)));
export const wetNormal = planarNormal(TILT);

export async function buildMaterials(signTex) {
  const T = async (n, o) => tex('tex/' + n + '.webp', o); const S = { srgb: true };
  const [turf, soil] = await Promise.all([T('sparse_grass_d', S), T('farm_soil_d', S)]), [asD, asN, asR, as2D, coD, coN, coR, cwD, cwN, grD, grN, saD, saN, roD, roN, tgD, tgN] = await Promise.all([T('asphalt_04_d', S), T('asphalt_04_n'), 0, T('asphalt_02_d', S), T('brushed_concrete_d', { ...S, noise: 4 }), T('brushed_concrete_n'), T('brushed_concrete_r'), T('concrete_floor_worn_001_d', S), T('concrete_floor_worn_001_n'), T('leafy_grass_d', { ...S, noise: 1 }), T('leafy_grass_n'), T('aerial_beach_01_d', S), T('aerial_beach_01_n'), 0, 0, T('tarred_gravel_d', S), T('tarred_gravel_n')]);
  const M = {}; NOISE.f = coD; NOISE.v = grD;
  const std = (o = {}) => { const m = new THREE.MeshStandardNodeMaterial(o); return m; };
  const P = positionWorld.xz;
  const nrm2 = (t, q, s) => texture(t, q).xy.mul(2).sub(1).mul(vec2(s, -s));

  const wear = wearTex(); /* asphalt: stones in a grey binder that the sun has bleached; younger stretches are darker. Returns {c, r, n, w}: colour, roughness, tilt, and the wear picture */
  const asphaltBase = (p) => {
    const q = vec2(p.x.mul(.8).sub(p.y.mul(.6)), p.x.mul(.6).add(p.y.mul(.8))), lum = c => c.rgb.dot(vec3(.33)), a = lum(texture(asD, p.mul(.31))), b = lum(texture(asD, q.mul(.213).add(.37))), k = smoothstep(.35, .65, fbmT(p.mul(.07))), mean = lum(texture(asD, p.mul(.31)).level(9)).max(.02), stone = lum(texture(as2D, q.mul(.86))), mean2 = lum(texture(as2D, p).level(9)).max(.02);
    const here = inTownNode(p.x, p.y).toVar(); /* the new look: a darker road with fewer and fainter sealed cracks, which read as scribbles under its lamps */
    const det = mix(a, b, k).div(mean), grit = stone.div(mean2), w = texture(wear, p.div(TILE_M)).toVar(), w2 = texture(wear, q.div(TILE_M * 1.36).add(.31)).toVar(); const age = smoothstep(.38, .62, fbmT(p.mul(.011).add(3))).toVar(), /* crazed patches are few, their cells a hand wide, their rims ragged */ broken = smoothstep(.6, .72, fbmT(p.mul(.055).add(21)).add(fbmT(p.mul(.7)).sub(.5).mul(.22))).toVar(), some = smoothstep(.42, .56, fbmT(p.mul(.031).add(60))).toVar();
    const c = mix(vec3(.074, .074, .076), vec3(.138, .136, .132), age).mul(mix(float(1), det, 1.25).clamp(.35, 1.9)).mul(mix(float(1), grit, .6).clamp(.5, 1.7)).mul(fbmT(p.mul(.35)).mul(.24).add(.88)).toVar();
    c.mulAssign(float(1).sub(w.a.mul(.42)).sub(w2.a.mul(.2))); /* crazing as it breaks: the cells pulled out of shape, large and small, and many edges not yet open */ const warp = vec2(fbmT(p.mul(1.9)), fbmT(p.mul(1.9).add(9.7))).sub(.5), craze = texture(wear, q.div(TILE_M * .43).add(warp.mul(.035))).r.mul(broken).mul(smoothstep(.3, .62, fbmT(p.mul(.9).add(31)))).mul(mix(float(.72), float(.42), here)); c.mulAssign(float(1).sub(max(craze, w.g.mul(some).mul(mix(float(.72), float(.28), here))))); const tar = max(w.b, w2.b.mul(.8).mul(here.oneMinus())).mul(some).toVar(); c.assign(mix(c, vec3(.022, .022, .024), smoothstep(.25, .6, tar).mul(mix(float(.85), float(.38), here)))); c.mulAssign(mix(float(1), float(.55), here));
    return { c, r: det.mul(.1).add(.76).sub(tar.mul(mix(float(.3), float(.1), here))).sub(w.a.mul(.14)).clamp(.3, .95), n: nrm2(asN, p.mul(.31), .85).add(nrm2(asN, q.mul(.86), .45)), w };
  };
  M.kit = { turf, soil, asphaltBase, nrm2, coD, coN, coR, cwD, cwN, grD, grN, saD, saN, asN };
  // ------------------------------------------------ road
  {
    const m = std(); const rd = attribute('rd', 'vec4'), re = attribute('re', 'vec2');
    const out = Fn(() => {
      const u = rd.x, v = rd.y, L = rd.z, ty = rd.w; const au = abs(u), fu = fwidth(u).mul(.75), fv = fwidth(v).mul(.75);
      const b = asphaltBase(P); const col = b.c.toVar(), rgh = b.r.toVar(), nx = b.n.toVar();
      const art = step(.5, ty), hw = mix(float(5.9), float(8.6), art);
      // wheel tracks / oil strip
      const lc = mix(abs(au.sub(1.85)), min(abs(au.sub(3.4)), abs(au.sub(6.75))), art);
      col.mulAssign(float(1).sub(smoothstep(.45, 0, lc).mul(.2).mul(vnoiseT(vec2(u.mul(2), v.mul(.05))).mul(.6).add(.5))));
      col.mulAssign(float(1).add(smoothstep(.32, 0, abs(lc.sub(.82))).mul(.07)));
      // utility patches
      const pc = floor(vec2(u.add(20).div(3.3), v.div(6.5))), pr = h22(pc.add(floor(rd.z.mul(3.7).add(.37)))); const pf = fract(vec2(u.add(20).div(3.3), v.div(6.5)));
      const patch = step(.88, pr.x).mul(boxm(pf.x, .1, .9, fu.mul(.3))).mul(boxm(pf.y, .16, .8, fv.mul(.16))); col.mulAssign(mix(float(1), mix(float(.62), float(.82), pr.y), patch));
      // tar-sealed joints
      const seam = abs(fract(v.div(13).add(vnoise(vec2(u.mul(.8), floor(v.div(13)))).mul(.09))).sub(.5)).mul(13); col.mulAssign(float(1).sub(smoothstep(.055, .02, seam).mul(.55)));
      col.mulAssign(mix(float(1), float(.7), smoothstep(hw.sub(.7), hw, au).mul(.7)));
      // --- markings
      const A = v, B = L.sub(v), wear = smoothstep(.2, .62, fbmT(P.mul(1.7)).add(vnoiseT(P.mul(9)).mul(.22))).mul(.55).add(.42);
      const nearEnd = min(A, B); const has = step(7, nearEnd);
      const yel = float(0).toVar(), wh = float(0).toVar();
      // local: double yellow close to junctions, broken yellow mid-block
      const dash = step(fract(v.div(12)), .27);
      const locY = mix(line(u, .11, fu).mul(dash), line(au.sub(.12), .1, fu), step(nearEnd, 26));
      const artY = max(line(au.sub(1.72), .11, fu), line(au.sub(1.45), .1, fu).mul(dash).mul(step(14, nearEnd)));
      yel.assign(mix(locY, artY, art).mul(has));
      const artW = line(au.sub(5.08), .11, fu).mul(max(dash, step(nearEnd, 24))); const locW = line(au.sub(3.72), .1, fu).mul(step(fract(v.div(6.4)), .06).max(boxm(fract(v.div(6.4)), 0, .03, fv)));
      const tee = line(fract(v.div(6.4)).sub(.03).mul(6.4), .1, fv).mul(boxm(au, 3.72, 5.7, fu)); wh.assign(mix(max(locW, tee).mul(step(9, nearEnd)), artW, art).mul(has));
      wh.assign(max(wh, line(au.sub(8.35), .1, fu).mul(art).mul(has).mul(.7)));
      // stop bars + ladder crosswalks at controlled ends
      const ends = [[A, re.x, step(u, 0)], [B, re.y, step(0, u)]];
      for (const [d, c, side] of ends) {
        const sig = step(.5, c).mul(step(c, 1.5)), stp = step(1.5, c).mul(step(c, 2.5));
        const lad = boxm(d, .5, 3.4, fv).mul(boxm(fract(u.div(1.15).add(.02)), .0, .46, fu.div(1.15))).mul(step(au, hw.sub(.5)));
        const twoLine = max(line(d.sub(.7), .25, fv), line(d.sub(3.3), .25, fv)).mul(step(au, hw.sub(.3)));
        const bar = boxm(d, 4.5, 5.05, fv).mul(side).mul(boxm(au, .25, mix(float(3.7), float(8.3), art), fu));
        wh.assign(max(wh, max(lad.mul(sig), max(twoLine.mul(stp), bar.mul(max(sig, stp))))));
      }
      const paint = max(yel, wh).mul(wear); col.assign(mix(col, mix(vec3(.62, .62, .6), vec3(.66, .43, .05), step(wh, yel)), paint)); rgh.assign(mix(rgh, float(.55), paint)); nx.mulAssign(float(1).sub(paint.mul(.5)));
      wetGround(P, col, rgh, nx, smoothstep(hw.sub(1.3), hw, au).mul(.13).add(smoothstep(.3, 0, abs(lc.sub(.82))).mul(.05)));
      return vec4(col, rgh);
    })().toVar('roadCR');
    m.colorNode = out.rgb; m.roughnessNode = out.a;
    m.normalNode = wetNormal; m.metalness = 0; M.road = m;
  }
  const flat = fn => { const m = std(); const o = fn().toVar(); m.colorNode = o.rgb; m.roughnessNode = o.a; m.metalness = 0; m.normalNode = wetNormal; return m; };
  // junction tarmac
  M.junction = flat(Fn(() => { const b = asphaltBase(P); const c = b.c.mul(.95).toVar(), r = b.r.toVar(), n = b.n.toVar(); c.mulAssign(mix(float(.82), float(1.05), fbmT(P.mul(.25)))); wetGround(P, c, r, n, float(0)); return vec4(c, r); }));
  // parking lots: attribute lot = (u across stalls, v depth, enable, _)
  {
    const lot = attribute('lot', 'vec4');
    M.lot = flat(Fn(() => { const b = asphaltBase(P); const c = b.c.mul(1.06).toVar(), r = b.r.toVar(), n = b.n.toVar(); const f = fwidth(lot.x).mul(.75);
      const ln = line(fract(lot.x.div(2.75)).sub(.5).mul(2.75), .1, f).mul(boxm(lot.y, .3, 5.2, fwidth(lot.y))).mul(lot.z).mul(fbmT(P.mul(2)).mul(.5).add(.45)); /* with the new look a car park is poured concrete, not the road's tarmac: paler, smoother, cast in slabs of four metres with sawn joints */ const here = inTownNode(P.x, P.y).toVar(); const slab = P.div(4), off = abs(fract(slab).sub(.5)).sub(.5).abs().mul(4), fw = fwidth(P).mul(.75); const joint = max(clamp(float(.016).sub(off.x).div(max(fw.x, .004)).add(.5), 0, 1).mul(clamp(float(.032).div(max(fw.x, .001)), 0, 1)), clamp(float(.016).sub(off.y).div(max(fw.y, .004)).add(.5), 0, 1).mul(clamp(float(.032).div(max(fw.y, .001)), 0, 1)));
      const cc = vec3(.135, .13, .12).mul(texture(coD, P.mul(.42)).rgb.dot(vec3(.33)).mul(.9).add(.62)).mul(h21(floor(slab)).mul(.16).add(.92)).mul(fbmT(P.mul(.3)).mul(.3).add(.85)).mul(float(1).sub(joint.mul(.6))).mul(mix(float(1), c.dot(vec3(.33)).mul(9.5) /* the stones show through, as on worn concrete */, .42)).mul(smoothstep(.3, .75, fbmT(P.mul(1.6).add(4))).mul(.24).add(.86)); c.assign(mix(c, cc, here)); r.assign(mix(r, float(.8), here)); n.mulAssign(float(1).sub(here.mul(.7)));
      c.assign(mix(c, vec3(.62, .62, .6), ln)); wetGround(P, c, r, n, float(.02)); return vec4(c, r); }));
  }
  // sidewalks: broom-finished concrete with score joints
  const walkFn = (sc, tint) => Fn(() => {
    const t = texture(coD, P.mul(.42)).rgb.dot(vec3(.33)), t2 = texture(coD, P.yx.mul(.13).add(.2)).rgb.dot(vec3(.33)); const cell = floor(P.div(sc)); const c = tint.mul(mix(t, t2, .35)).mul(h21(cell).mul(.16).add(.9)).mul(fbmT(P.mul(.3)).mul(.35).add(.8)).toVar();
    const g = abs(fract(P.div(sc)).sub(.5)).sub(.5).abs().mul(sc), fw = fwidth(P).mul(.75); const j = max(clamp(float(.018).sub(g.x).div(max(fw.x, .004)).add(.5), 0, 1).mul(clamp(float(.036).div(fw.x), 0, 1)), clamp(float(.018).sub(g.y).div(max(fw.y, .004)).add(.5), 0, 1).mul(clamp(float(.036).div(fw.y), 0, 1))); c.mulAssign(float(1).sub(j.mul(.55)));
    const gum = smoothstep(.93, .96, vnoiseT(P.mul(3.1))).mul(.25); c.mulAssign(gum.oneMinus());
    const r = texture(coR, P.mul(.42)).r.mul(.3).add(.62).toVar(), n = nrm2(coN, P.mul(.42), .5).toVar(); wetGround(P, c, r, n, float(-.06)); return vec4(c, r);
  });
  M.walk = flat(walkFn(1.5, vec3(1.02, 1.0, .96))); M.plaza = flat(walkFn(.9, vec3(.95, .9, .84))); M.drive = flat(walkFn(3, vec3(1.12, 1.1, 1.06)));
  { const m = std({ vertexColors: true }); m.colorNode = vertexColor().rgb.mul(texture(coD, positionWorld.xz.add(positionWorld.y).mul(.6)).rgb.dot(vec3(.33)).mul(1.35)).mul(mix(float(1), float(.55), U.wet)); m.roughnessNode = mix(float(.85), float(.35), U.wet); M.curb = m; }
  // grass
  { const m = std(); const n1 = fbmT(P.mul(.06)), n2 = fbmT(P.mul(.6)); const a = texture(grD, P.mul(.36)).rgb, b = texture(grD, P.yx.mul(.21).add(.4)).rgb; const g = mix(a, b, smoothstep(.3, .7, n2));
    const lum = g.dot(vec3(.33)); m.colorNode = mix(vec3(.115, .19, .035), vec3(.27, .27, .085), smoothstep(.45, .75, n1).mul(.75)).mul(lum.mul(3.1).add(.18)).mul(n2.mul(.4).add(.8)).mul(mix(float(1), float(.72), U.wet)); m.roughnessNode = mix(float(.95), float(.62), U.wet); m.normalNode = planarNormal(nrm2(grN, P.mul(.36), .9)); M.grass = m; }
  { const m = std(); const w = positionWorld.x.negate().sub(520).div(30); m.colorNode = mix(texture(saD, P.mul(.09)).rgb, texture(saD, P.yx.mul(.31)).rgb, .45).mul(mix(float(1.15), float(.55), clamp(w.add(U.wet.mul(.5)), 0, 1))); m.roughnessNode = float(.95); m.normalNode = planarNormal(nrm2(saN, P.mul(.12), .7)); M.sand = m; }
  // roofs
  { const m = std({ vertexColors: true }); const c = texture(tgD, P.mul(.3)).rgb.dot(vec3(.33)); m.colorNode = vertexColor().rgb.mul(c.mul(2.4).add(.25)).mul(fbmT(P.mul(.2)).mul(.5).add(.72)).mul(mix(float(1), float(.55), U.wet)); m.roughnessNode = mix(float(.94), float(.3), U.wet); m.normalNode = select(normalLocal.y.greaterThan(.9), planarNormal(nrm2(tgN, P.mul(.3), .6)), normalView); M.roofFlat = m; }
  { /* roofing, worked out from u along the eaves and v up the slope, in metres. The thousands of u say which: 0 waved concrete tiles, 1 flat ones, 2 corrugated sheets, 3 profiled metal, 4 glazed scales of a temple */
    const m = std({ vertexColors: true }), S5 = struct({ col: 'vec3', rgh: 'float', nx: 'float', ny: 'float' });
    const o = Fn(() => {
      const t = floor(uv().x.div(1000)), u = uv().x.sub(t.mul(1000)), v = uv().y, fw = fwidth(uv().x).add(fwidth(uv().y)).toVar(), is = k => step(k - .5, t).mul(step(t, k + .5)), base = vertexColor().rgb, col = base.toVar(), rgh = float(.8).toVar(), nx = float(0).toVar(), ny = float(0).toVar(); const big = fbmT(P.mul(.21)).toVar(), fine = fbmT(P.mul(1.9)).toVar(), st = vnoiseT(vec2(u.mul(5.2), v.mul(.32))).toVar(), ru = fbmT(vec2(u.mul(.7), v.mul(.36))).toVar();
      If(t.lessThan(1.5), () => { // concrete tiles, a row every 32 cm: each lies on the one below, so its lower edge throws a shadow
        const flat_ = is(1), row = v.div(.32), rf = fract(row), cw = mix(float(.3), float(.34), flat_), cu = u.div(cw).add(floor(row).mul(.5).mul(flat_)), cf = fract(cu), r = h21(vec2(floor(cu), floor(row))), near = smoothstep(.2, .05, fw); const wv = cf.mul(6.2832);
        nx.assign(mix(cos(wv).mul(.85), smoothstep(.06, 0, cf).sub(smoothstep(.94, 1, cf)).mul(.7), flat_).mul(near)); ny.assign(smoothstep(.16, .02, rf).mul(.8).sub(.1).mul(near)); const val = mix(sin(wv).mul(.18).add(.9), float(1).sub(smoothstep(.05, .015, min(cf, cf.oneMinus())).mul(.45)), flat_), edge = smoothstep(.13, .0, rf).mul(.55);
        col.mulAssign(mix(float(.86), val.mul(edge.oneMinus()).mul(r.mul(.3).add(.86)), near)); rgh.assign(mix(float(.62), float(.85), fine)); col.assign(mix(col, col.mul(.45).add(vec3(.018, .02, .012)), smoothstep(.5, .85, big.add(fine.mul(.25))).mul(.55)));
      }).ElseIf(t.lessThan(2.5), () => { // corrugated fibre cement or zinc: a wave every 15 cm, sheets 1.2 m long, stains that follow the water
        const cf = u.div(.15).mul(6.2832), near = smoothstep(.13, .035, fw), sh = fract(v.div(1.2)), sid = h21(vec2(floor(u.div(.9)), floor(v.div(1.2)))); nx.assign(cos(cf).mul(.95).mul(near)); ny.assign(smoothstep(.05, 0, sh).mul(.5).mul(near)); const rust = smoothstep(.52, .86, ru.add(st.mul(.24)));
        col.mulAssign(sin(cf).mul(.16).mul(near).add(.9).mul(smoothstep(.045, .0, sh).mul(.5).oneMinus()).mul(sid.mul(.24).add(.86)).mul(st.mul(.3).add(.82))); col.assign(mix(col, vec3(.16, .075, .035).mul(st.mul(.7).add(.6)), rust.mul(.62))); rgh.assign(.72);
      }).ElseIf(t.lessThan(3.5), () => { // profiled steel: a rib every 25 cm
        const cf = fract(u.div(.25)), near = smoothstep(.14, .03, fw), rib = smoothstep(.0, .05, cf).mul(smoothstep(.24, .19, cf)); nx.assign(smoothstep(.05, .0, abs(cf.sub(.025))).sub(smoothstep(.05, 0, abs(cf.sub(.215)))).mul(-.9).mul(near)); col.mulAssign(rib.mul(.1).mul(near).add(.95).mul(big.mul(.22).add(.86))); col.mulAssign(float(1).sub(smoothstep(.34, .28, cf).mul(smoothstep(.2, .25, cf)).mul(.3).mul(near))); rgh.assign(mix(float(.36), float(.6), fine));
      }).Else(() => { // glazed scales
        const row = v.div(.13), rf = fract(row), cu = u.div(.15).add(floor(row).mul(.5)), cf = fract(cu).sub(.5), near = smoothstep(.09, .02, fw), r = h21(vec2(floor(cu), floor(row))), tip = rf.sub(cf.mul(cf).mul(1.5)); nx.assign(cf.mul(.8).mul(near)); ny.assign(smoothstep(.22, .02, abs(tip)).mul(.55).mul(near)); col.mulAssign(mix(float(.9), smoothstep(-.02, .2, tip).mul(.55).add(.5).mul(r.mul(.24).add(.88)), near)); rgh.assign(.3);
      });
      col.mulAssign(mix(float(1), float(.62), U.wet)); rgh.assign(mix(rgh, rgh.mul(.4), U.wet)); return S5(col, rgh, nx, ny);
    })().toVar('roofOut');
    m.colorNode = o.get('col'); m.roughnessNode = o.get('rgh'); m.normalNode = normalMap(vec3(o.get('nx').mul(-.5).add(.5), o.get('ny').mul(-.5).add(.5), 1)); M.shingle = m; }
  { const m = std({ vertexColors: true }); m.colorNode = vertexColor().rgb.mul(fbmT(P.add(positionWorld.y).mul(1.3)).mul(.25).add(.87)); m.roughness = .7; M.solid = m; }
  /* old brick and stone under floodlights: they glow warm from below, far above where the lamp map reaches (it fades over a storey).
   * Two banks of lamps, the stronger to the south-east: faces turned from both stay dim, so the shape of the stone still reads */
  const floodGlow = c => { const lit = max(dot(normalWorld, vec3(.8, -.25, .55)), dot(normalWorld, vec3(-.55, -.25, -.8)).mul(.6)).max(0).mul(.8).add(.2); return c.mul(vec3(1, .64, .28)).mul(U.lamp).mul(lit).mul(mix(float(.2), float(.4), smoothstep(0, 5, positionWorld.y))).mul(mix(float(1), float(.3), smoothstep(8, 32, positionWorld.y))).mul(float(1).sub(normalWorld.y.max(0).mul(.6))); };
  { const m = std({ vertexColors: true }), c = vertexColor().rgb.mul(fbmT(P.add(positionWorld.y).mul(1.3)).mul(.25).add(.87)); m.colorNode = c; m.emissiveNode = floodGlow(c); m.roughness = .75; M.flood = m; }
  /* old brickwork (the walls and towers of the old cities): courses and staggered joints drawn in world space, every brick its own shade, the whole weathered in patches */
  const brickwork = () => { const n = normalWorld, v = positionWorld.y.div(.16), row = floor(v), w = select(abs(n.x).greaterThan(abs(n.z)), positionWorld.z, positionWorld.x).div(.44).add(fract(row.mul(.5))), far = smoothstep(.2, .55, fwidth(v)), joint = max(step(fract(v), .14), step(fract(w), .055)).mul(far.oneMinus()), tone = mix(fract(sin(row.mul(12.9898).add(floor(w).mul(78.233))).mul(437.585)).mul(.36).add(.82), float(1), far), c = vertexColor().rgb.mul(tone).mul(fbmT(P.add(positionWorld.y).mul(.37)).mul(.5).add(.75)); return mix(c, c.mul(.55).add(vec3(.07, .06, .05)), joint); };
  { const m = std({ vertexColors: true }); m.colorNode = brickwork(); m.roughness = .86; M.brick = m; }
  { const m = std({ vertexColors: true }), c = brickwork(); m.colorNode = c; m.emissiveNode = floodGlow(c); m.roughness = .86; M.brickFlood = m; }
  { const m = std({ vertexColors: true }); m.colorNode = vertexColor().rgb; m.roughness = .38; m.metalness = .75; M.metal = m; }
  // gilded spires and finials of a floodlit monument
  { const m = std({ vertexColors: true }), c = vertexColor().rgb; m.colorNode = c; m.roughness = .38; m.metalness = .75; m.emissiveNode = floodGlow(c).mul(1.5); M.goldFlood = m; }
  // the same steel under floodlights (the bridge over the Kwae at night): warm, strongest near the deck
  { const m = std({ vertexColors: true }); m.colorNode = vertexColor().rgb; m.roughness = .38; m.metalness = .75; m.emissiveNode = vec3(.9, .48, .18).mul(U.lamp).mul(mix(float(.105), float(.035), smoothstep(0, 5, positionWorld.y))); M.steel = m; }
  /* the carved gold of Chiang Rai's clock tower: a lattice of lozenges with a boss in each, worn to an even gold in the distance. Lit all night; at 7, 8 and 9 in the evening (U.show, sky.js) its light turns through colours that climb the tower */
  { const m = std({ vertexColors: true }), u = positionWorld.x.mul(normalWorld.z).sub(positionWorld.z.mul(normalWorld.x)).mul(4.8), v = positionWorld.y.mul(4.8), s = u.add(v), t = u.sub(v), a = abs(fract(s).sub(.5)), b = abs(fract(t).sub(.5)), far = smoothstep(.15, .45, max(fwidth(s), fwidth(t))), c = vertexColor().rgb.mul(mix(float(1.18).sub(step(.42, max(a, b)).mul(.34)).add(step(a.add(b), .24).mul(.3)), float(1.1), far));
    const lit = max(dot(normalWorld, vec3(.8, -.25, .55)), dot(normalWorld, vec3(-.55, -.25, -.8)).mul(.6)).max(0).mul(.7).add(.3), hue = vec3(.5).add(cos(vec3(0, 2.094, 4.189).add(U.t.mul(.8)).add(positionWorld.y.mul(.42))).mul(.5));
    m.colorNode = c; m.roughness = .34; m.metalness = .5; m.emissiveNode = mix(c.mul(vec3(1, .66, .28)).mul(U.lamp).mul(.42), hue.mul(c.r.add(c.g)).mul(.48), U.show).mul(lit); M.gild = m; }
  /* the rods of balconies and window cages, on one flat sheet. gb.x counts them (one starts at every whole number), gb.y is the share of the gap a rod takes. A few streets off a rod is thinner than a pixel, and rods built one by one break up into black blots; here each pixel is filled as often as it has iron in it, and the smoothing over frames evens that out */
  { const m = std({ vertexColors: true, alphaTest: .5, side: THREE.DoubleSide }); const g = attribute('gb', 'vec2'), u = g.x, see = positionWorld.sub(cameraPosition), /* a rod is square: looked at from the side its flank fills part of the gap as well */ slant = abs(see.x.mul(normalWorld.z).sub(see.z.mul(normalWorld.x))).div(abs(dot(see, normalWorld)).max(.05)), d = g.y.mul(slant.add(1)).min(1), w = fwidth(u).max(1e-4), upTo = x => floor(x).mul(d).add(min(fract(x), d)), iron = upTo(u.add(w.mul(.5))).sub(upTo(u.sub(w.mul(.5)))).div(w);
    m.colorNode = vertexColor().rgb; m.opacityNode = step(interleavedGradientNoise(screenCoordinate.xy.add(float(frameId).mod(16).mul(5.588))), iron); m.roughness = .38; m.metalness = .75; M.grate = m; }
  { const m = std({ transparent: false, alphaTest: .5, side: THREE.DoubleSide }); const q = uv().div(.075), r = vec2(q.x.add(q.y), q.x.sub(q.y)).mul(.5); const f = abs(fract(r).sub(.5)), w = fwidth(r); const wire = max(smoothstep(.41, .45, f.x), smoothstep(.41, .45, f.y)); const far = smoothstep(.25, .6, max(w.x, w.y)); m.colorNode = vec3(.36, .37, .38); m.opacityNode = mix(wire, step(hash(positionWorld.x.mul(13).add(positionWorld.y.mul(57)).add(positionWorld.z.mul(91)).floor()), .3), far); m.roughness = .5; m.metalness = .6; M.chain = m; }
  { const m = std(); const w = P.mul(1.3), t = U.t.mul(.35); const n = vec2(vnoise(w.add(vec2(t, 0))).sub(.5).add(vnoise(w.mul(2.7).sub(vec2(0, t.mul(1.6)))).sub(.5).mul(.5)), vnoise(w.add(vec2(9, t))).sub(.5).add(vnoise(w.mul(2.9).add(vec2(t.mul(1.4), 4))).sub(.5).mul(.5))).mul(.12).add(ripples(P).mul(U.rain).mul(.2)); m.colorNode = vec3(.018, .035, .03); m.roughness = .05; m.metalness = .0; m.normalNode = planarNormal(n); M.water = m; }
  { const m = std(); const w = P.mul(1.7), t = U.t.mul(.5); const a = abs(vnoise(w.add(vec2(t, t.mul(.6)))).sub(vnoise(w.mul(1.27).sub(vec2(t.mul(.8), t).add(5))))); m.colorNode = mix(vec3(.07, .33, .42), vec3(.3, .62, .66), smoothstep(.09, 0, a).mul(.55)).mul(mix(float(1), float(.7), U.wet)); m.normalNode = transformNormalToView(normalize(vec3(vnoise(w.mul(1.9).add(t)).sub(.5).mul(.12), 1, vnoise(w.mul(2.1).sub(t)).sub(.5).mul(.12)))); m.emissiveNode = vec3(.02, .22, .3).mul(U.night).mul(.35); m.roughness = .06; M.pool = m; }
  // self-lit vertex coloured (lamp heads, signs without text); intensity scaled by night
  { const m = std({ vertexColors: true }); m.colorNode = vertexColor().rgb.mul(.5); m.emissiveNode = vertexColor().rgb.mul(U.lamp.mul(9).add(.06)); m.roughness = .4; M.lampGlow = m; }
  // clock faces: twelve marks and two hands at the game's own time (U.hands: the angle of each, clockwise from twelve), lit from behind at night
  { const m = std({ vertexColors: true }), p = uv().mul(2).sub(1), r = length(p), k = atan(p.x, p.y).div(6.28319).mul(12);
    const hand = (a, len, w) => { const d = vec2(sin(a), cos(a)); return step(length(p.sub(d.mul(clamp(dot(p, d), -.12, len)))), w); }, mark = (every, w, r0) => step(abs(fract(k.div(every).add(.5)).sub(.5)).mul(every).mul(.5236).mul(r), w).mul(step(r0, r)).mul(step(r, .93));
    const ink = clamp(hand(U.hands.x, .52, .065).add(hand(U.hands.y, .8, .04)).add(mark(1, .022, .82)).add(mark(3, .045, .72)).add(step(r, .09)), 0, 1), face = vertexColor().rgb;
    m.colorNode = mix(face.mul(.75), vec3(.012), ink); m.emissiveNode = face.mul(U.lamp.mul(.38)).mul(float(1).sub(ink)); m.roughness = .5; M.dial = m; }
  // the display of a town's clock tower: four figures of seven red bars each, lit as U.hm says (sky.js), and the colon between
  { const m = std(), p = uv(), x = p.x, q = (a, b, c, d) => select(x.lessThan(.25), a, select(x.lessThan(.5), b, select(x.lessThan(.75), c, d))), mask = q(U.hm.x, U.hm.y, U.hm.z, U.hm.w), s = x.sub(q(float(.07), float(.27), float(.57), float(.77))).div(.16), t = p.y.sub(.14).div(.72);
    const bar = (k, s0, s1, t0, t1) => step(s0, s).mul(step(s, s1)).mul(step(t0, t)).mul(step(t, t1)).mul(mod(floor(mask.div(1 << k).add(.001)), 2));
    const on = clamp(bar(0, .12, .88, .88, 1).add(bar(1, .74, 1, .54, .9)).add(bar(2, .74, 1, .1, .46)).add(bar(3, .12, .88, 0, .12)).add(bar(4, 0, .26, .1, .46)).add(bar(5, 0, .26, .54, .9)).add(bar(6, .12, .88, .44, .56)).add(step(abs(x.sub(.5)), .016).mul(max(step(abs(p.y.sub(.35)), .06), step(abs(p.y.sub(.65)), .06)))), 0, 1);
    m.colorNode = vec3(.012); m.emissiveNode = vec3(1, .05, .02).mul(on.mul(mix(float(2.2), float(1.1), U.lamp)).add(.006)); m.roughness = .3; M.digits = m; }
  // the water of a fountain: pale, half seen through, in moving streaks; lit in slowly changing colours at night
  { const m = std({ vertexColors: true, transparent: true, depthWrite: false }), f = vnoise(vec2(positionWorld.y.mul(6).sub(U.t.mul(11)), positionWorld.x.add(positionWorld.z).mul(8)));
    m.colorNode = vec3(.8, .88, .92); m.opacityNode = f.mul(.55).add(.2); m.emissiveNode = cos(vec3(0, 2.1, 4.2).add(U.t.mul(.5)).add(positionWorld.y.mul(.4))).mul(.5).add(.5).mul(U.lamp).mul(.45); m.roughness = .25; M.jet = m; }

  { const m = std(); const em = attribute('em', 'float'); const c = texture(signTex, uv()).rgb; m.colorNode = c.mul(.8); m.emissiveNode = signGlow(c).mul(em).mul(U.lamp.mul(mix(float(.35), float(1.5), U.shopLit))); m.roughness = .38; M.sign = m; }
  // ------------------------------------------------ facade
  const LAY = ['red_brick', 'brick_wall_001', 'brick_wall_10', 'brown_brick_02', 'white_stucco_02', 'white_stucco', 'concrete_wall_008', 'concrete_tile_facade', 'rectangular_facade_tiles', 'white_planks_clean', 'concrete_block_wall', 'corrugated_iron', 'painted_metal_shutter'];
  const [fD, fN] = await Promise.all([texArray(LAY.map(n => `tex/${n}_d.webp`), { srgb: true }), texArray(LAY.map(n => `tex/${n}_n.webp`))]);
  M.LAY = LAY;
  {
    const m = std(); const fa = attribute('fa', 'vec4'), fb = attribute('fb', 'vec4'), fc = attribute('fc', 'vec3');
    const N = normalize(varying(normalGeometry)), Tn = vec3(N.z, 0, N.x.negate());
    const layerScale = l => select(l.lessThan(3.5), float(.45), select(l.lessThan(5.5), float(.7), select(l.lessThan(6.5), float(.27), select(l.lessThan(8.5), float(.4), select(l.lessThan(9.5), float(.5), float(.42))))));
    const eval_ = () => {
      const st = uv(), lay = floor(fa.x.add(.5)), wt = floor(fa.y.add(.5)), seed = floor(fa.z.mul(1024)).add(.5).div(1024), fh = fa.w, W = fb.x, H = fb.y, gt = floor(fb.z.add(.5)), GH0 = fb.w;
      const V = normalize(positionWorld.sub(cameraPosition)); const vd = vec3(dot(V, Tn), V.y, dot(V, N).negate().max(.04)); // z into the wall
      const here = inTownNode(positionWorld.x, positionWorld.z).toVar(); // the new look (nightlook.js)
      const q0 = select(lay.equal(9), st.yx, st).mul(layerScale(lay)); const tx = texture(fD, q0).depth(int(lay)).rgb;
      const lum = tx.dot(vec3(.3, .59, .11));
      const brick = step(lay, 3.5), tin = step(10.5, lay);
      /* the picture's own average, so plaster grain can be pushed without changing the paint colour; a second, much larger copy hides the repeat */ const la = texture(fD, q0).depth(int(lay)).level(9).rgb.dot(vec3(.3, .59, .11)).max(.05), big = texture(fD, q0.yx.mul(.173).add(seed.mul(7))).depth(int(lay)).rgb.dot(vec3(.3, .59, .11)).div(la); const det = mix(float(1), lum.div(la), /* a smooth coat of paint, not popcorn */ select(lay.equal(4).or(lay.equal(5)), float(.7), float(1.4))).mul(mix(float(1), big, .6)).clamp(.3, 1.6); const base = mix(fc.mul(det).mul(.94), tx.mul(fc).mul(mix(float(1), big, .5)), brick);
      const sx9 = st.x.add(seed.mul(173)), fine = vnoiseT(vec2(sx9.mul(13), st.y.mul(.5))).toVar(), mid = vnoiseT(vec2(sx9.mul(4.1), st.y.mul(.3))), blot = fbmT(vec2(sx9.mul(.45), st.y.mul(.42))).toVar(), age = h21(vec2(seed.mul(61), 5.5));
      /* a black film grows down from the parapet, soil splashes up from the pavement, sun-bleached paint comes away in patches */
      const down = H.sub(st.y), reach = vnoiseT(vec2(sx9.mul(1.9), 3.3)).mul(3.4).mul(age.mul(.9).add(.25)).add(.25); const film_ = smoothstep(reach, 0, down).mul(smoothstep(.28, .8, fine.mul(.55).add(mid.mul(.6)))).mul(mix(float(.05), float(.62), age.mul(age).mul(age))).mul(tin.oneMinus());
      const splash = smoothstep(.95, .02, st.y.add(blot.sub(.5).mul(.9))).mul(.55), soil = blot.mul(.34).add(.83).mul(mix(float(.86), float(1), smoothstep(0, 2.6, st.y)));
      const pf = fbmT(vec2(sx9.mul(1.15), st.y.mul(1.15))).add(vnoiseT(st.mul(7.3)).sub(.5).mul(.16)).add(vnoiseT(st.mul(23)).sub(.5).mul(.07)).toVar(), pk = float(.95).sub(smoothstep(.45, 1, age).mul(.2)).sub(smoothstep(1.6, 0, st.y).mul(age).mul(.09)), peel = smoothstep(pk, pk.add(.012), pf).mul(step(3.5, lay)).mul(step(lay, 6.5)), lip = smoothstep(pk.sub(.022), pk, pf).mul(peel.oneMinus()).mul(step(3.5, lay)).mul(step(lay, 6.5));
      const foot = h21(vec2(seed.mul(29), 2.7)), fut = clamp(float(.82).sub(st.y).div(.012), 0, 1).mul(step(.45, foot)).mul(step(2.4, H)).mul(step(3.5, lay)).mul(step(lay, 6.5)), ftl = step(.03, fract(st.x.div(.3))).mul(step(.03, fract(st.y.div(.3)))); const footC = mix(fc.mul(.42).mul(det), mix(vec3(.3, .24, .2), vec3(.4, .42, .42), step(.9, foot)).mul(ftl.mul(.5).add(.5)), step(.8, foot)); const col = mix(mix(base, footC, fut).mul(lip.mul(-.25).add(1)), vec3(.34, .32, .29).mul(det.mul(.9).add(.05)), peel.mul(.85)).mul(soil).toVar(); col.assign(mix(col, vec3(.052, .053, .046).mul(det), film_)); col.assign(mix(col, vec3(.085, .078, .062).mul(det), splash)); const rgh = float(.88).toVar(), met = float(0).toVar(), emi = vec3(0).toVar(), nz = float(1).toVar(), tl = vec2(0).toVar(); // nz: how much wall normal map; tl: how a pane of glass sits in its frame
      const pxw = fwidth(st.x).add(fwidth(st.y)).mul(.6).max(.002);

      const window_ = (cx, cw, cy, ch, rec, rw, rh, roomId, kind) => { // local rect: centre-relative coords
        const p = vec2(cx, cy); const half = vec2(cw, ch).mul(.5); const dd = abs(p).sub(half), d = max(dd.x, dd.y);
        const ins = clamp(d.negate().div(pxw).add(.5), 0, 1);
        const p2 = p.add(vd.xy.div(vd.z).mul(rec)); const d2 = max(abs(p2.x).sub(half.x), abs(p2.y).sub(half.y));
        const glassM = clamp(d2.negate().div(pxw).add(.5), 0, 1);
        return { ins, p2, glassM, d2 };
      };
      const room = Fn(([p, half, depth, id, lit, kind]) => { // kind: -1 home/office floor, 0 goods, 1 food & bar, 2 clothing, 3 service
        const shop = step(-.5, kind); // interior mapping, p relative to room centre
        const inv = vec3(vd.x.abs().max(1e-4).mul(sign(vd.x.add(1e-6))), vd.y.abs().max(1e-4).mul(sign(vd.y.add(1e-6))), vd.z).reciprocal();
        const tX = half.x.mul(sign(vd.x.add(1e-6))).sub(p.x).mul(inv.x), tY = half.y.mul(sign(vd.y.add(1e-6))).sub(p.y).mul(inv.y), tZ = depth.mul(inv.z);
        const t = min(min(tX, tY), tZ), h = vec3(p, 0).add(vd.mul(t)); const r1 = h22(id), r2 = h22(id.add(31.7));
        const wallc = mix(vec3(.62, .56, .47), vec3(.5, .55, .58), r1.x).mul(r2.x.mul(.5).add(.6)); const isB = step(tZ, min(tX, tY).add(1e-4)), isF = step(tY, min(tX, tZ).add(1e-4)), up = step(0, vd.y);
        // crude furniture / shelving silhouettes on the back wall
        const fy = h.y.add(half.y), cel = floor(vec2(h.x.mul(1.1).add(r2.y.mul(9)), fy.mul(.9))); const fur = h21(cel.add(id)); const home = mix(wallc, mix(vec3(.2, .14, .1), h22(cel.add(3)).xyx.mul(.5).add(.1), step(.7, fur)), step(fy, fur.mul(2)).mul(.85));
        const shelfF = (u, y, k) => { const gu = floor(u.mul(13)), gr = h22(vec2(gu, floor(y.div(1.04)).add(k)).add(id)), gy1 = fract(y.div(1.04)), grp = h21(vec2(floor(u.mul(1.4)), k).add(id)); const garm = mix(mix(vec3(.06, .08, .13), vec3(.5, .45, .37), grp), mix(vec3(.4, .1, .1), vec3(.14, .24, .2), step(.5, gr.x)), step(.72, gr.y)).mul(abs(fract(u.mul(13)).sub(.5)).mul(-.9).add(1.15)); const rack = mix(mix(vec3(.05), garm, step(float(.32).sub(gr.x.mul(.2)), gy1).mul(step(gy1, .9))), vec3(.55, .56, .58), step(.955, gy1)); const sy = fract(y.div(.42)), pc = floor(vec2(u.mul(5.5), y.div(.42))), pr = h22(pc.add(id.mul(k))), bay = abs(fract(u.div(1.25)).sub(.5)); const prod = mix(vec3(.42, .39, .34), mix(vec3(.55, .22, .16), mix(vec3(.2, .33, .42), vec3(.62, .55, .32), step(.6, pr.y)), step(.35, pr.y)), step(.45, pr.x).mul(.75)).mul(pr.x.mul(.5).add(.55)); return mix(mix(prod, vec3(.05), step(pr.x.mul(.35).add(.5), sy)), vec3(.5, .49, .46), max(step(.93, sy), step(.47, bay))).mul(step(kind, 1.5)).add(rack.mul(step(1.5, kind))); };
        const c = mix(mix(wallc.mul(.85), mix(vec3(.24, .17, .11), vec3(.95), up), isF), home, isB).toVar(); const fall = exp(h.z.mul(-.16)).mul(.9).add(.1).toVar();
        const lampSpot = isF.mul(up).mul(smoothstep(.5, .1, length(vec2(h.x.div(half.x.mul(.8)), h.z.sub(depth.mul(.45)).div(depth.mul(.5)))))).toVar();
        const warm = mix(vec3(1, .72, .42), vec3(.86, .94, 1), step(.62, mix(r1.y, float(.8), shop)));
        If(shop.greaterThan(.5), () => {
          const isS = isB.oneMinus().mul(isF.oneMinus()); const u = mix(h.z, h.x, isB); const accent = mix(vec3(.55, .2, .14), mix(vec3(.12, .3, .36), vec3(.5, .4, .2), step(.5, r2.y)), step(.35, r1.y));
          const wc = mix(wallc, accent, step(.55, r2.x).mul(isB)).mul(mix(float(1), float(.75), step(2.5, fy).mul(isB)));
          const isG = step(kind, .5).add(step(1.5, kind).mul(step(kind, 2.5))); const wal = mix(wc, shelfF(u, fy, float(3).add(isS.mul(4))), step(fy, 2.05).mul(max(isB, step(.35, h21(id.add(sign(vd.x).mul(5.3)))))).mul(isG));
          const gr = max(step(.975, fract(h.x.div(.6))), step(.975, fract(h.z.div(.6)))); const flr = mix(mix(vec3(.4, .38, .35), vec3(.26, .17, .1), step(.6, r1.x)), vec3(.2, .19, .18), gr.mul(step(r1.x, .6)));
          const pan = step(abs(fract(h.x.div(1.9)).sub(.5)), .16).mul(step(abs(fract(h.z.div(2.4)).sub(.5)), .27)); lampSpot.assign(isF.mul(up).mul(pan).mul(.8));
          c.assign(mix(wal, mix(flr, vec3(.6), up), isF));
          If(isG.greaterThan(.5), () => {
          // free-standing shelving in the middle of the shop
          const g = float(3), qg = p.add(vd.xy.mul(g.mul(inv.z))), gy = qg.y.add(half.y); const og = step(g, h.z).mul(step(gy, 1.4)).mul(step(0, gy)).mul(step(abs(fract(qg.x.div(3.3).add(r1.y)).sub(.5)), .34)); c.assign(mix(c, mix(shelfF(qg.x, gy, float(9)), vec3(.55, .54, .5), step(1.35, gy)), og)); fall.assign(mix(fall, float(.62), og));
          // window display just behind the glass: a low plinth carrying goods, or dressed mannequins
          const ph = float(.36), z0 = float(.3), dz = float(.62), qp = p.add(vd.xy.mul(z0.mul(inv.z))), py = qp.y.add(half.y), tt = ph.sub(half.y).sub(p.y).mul(inv.y), tz = tt.mul(vd.z), onTop = step(vd.y, 0).mul(step(z0, tz)).mul(step(tz, .98)).mul(step(tz, h.z)), onF = step(py, ph).mul(step(0, py)).mul(step(z0, h.z));
          const pc0 = mix(vec3(.5, .49, .46), vec3(.2, .14, .09), step(.55, r2.y)); const pl = max(onTop, onF); c.assign(mix(c, mix(pc0.mul(.7), pc0.mul(1.2), onTop), pl)); fall.assign(mix(fall, float(.9), pl));
          const cloth = step(1.5, kind), cw = mix(float(.4), float(1.15), cloth); const qd = p.add(vd.xy.mul(dz.mul(inv.z))), dy = qd.y.add(half.y).sub(ph), ci = floor(qd.x.div(cw)), cx = fract(qd.x.div(cw)).sub(.5).mul(cw), rr = h22(vec2(ci, 4.4).add(id.mul(2.3))), rq = h22(vec2(ci, 8.1).add(id)); const some = step(mix(float(.3), float(.4), cloth), rr.x).mul(step(dz, h.z)).mul(step(0, dy));
          const torso = max(step(abs(cx), smoothstep(.98, 1.38, dy).mul(.055).add(.135).add(smoothstep(1.02, .86, dy).mul(.03)).sub(smoothstep(1.38, 1.5, dy).mul(.1))).mul(step(.86, dy)).mul(step(dy, 1.5)), step(abs(abs(cx).sub(dy.mul(-.09).add(.345))), .038).mul(step(.98, dy)).mul(step(dy, 1.42))), legs = step(abs(abs(cx).sub(.075)), .058).mul(step(.06, dy)).mul(step(dy, 1.0)), head = step(length(vec2(cx, dy.sub(1.66).mul(.8))), .088), neck = step(abs(cx), .04).mul(step(1.4, dy)).mul(step(dy, 1.62)), foot = step(abs(cx), .2).mul(step(dy, .05)); const dress = mix(mix(vec3(.5, .1, .1), vec3(.09, .14, .3), step(.35, rq.x)), mix(vec3(.62, .58, .5), vec3(.12, .3, .2), step(.8, rq.y)), step(.6, rq.x)); const mq = max(max(torso, legs), max(max(head, neck), foot)); const mc = mix(mix(vec3(.62, .58, .54), dress.mul(cx.mul(1.6).add(.95)), torso), mix(vec3(.07, .08, .12), vec3(.3, .24, .17), step(.5, rq.y)), legs.mul(torso.oneMinus()));
          const iw = rq.x.mul(.07).add(.06), ih = rq.y.mul(.24).add(.1), round = step(.5, rr.y); const it = mix(step(abs(cx), iw).mul(step(dy, ih)), step(abs(cx), iw).mul(step(dy, ih.mul(.92))), round).toVar(); const neckB = step(abs(cx), iw.mul(.35)).mul(step(dy, ih.mul(1.35))).mul(round); it.assign(max(it, neckB)); const bc = dress.mul(1.2).mul(mix(cx.div(iw).mul(.18).add(.95), float(1).sub(cx.div(iw).mul(cx.div(iw)).mul(.45)), round)).add(step(abs(dy.sub(ih.mul(.5))), ih.mul(.17)).mul(.16));
          const om = some.mul(mix(it, mq, cloth)); c.assign(mix(c, mix(bc, mc, cloth), om)); fall.assign(mix(fall, float(.95), om)); lampSpot.mulAssign(om.oneMinus().mul(og.oneMinus()).mul(pl.oneMinus()));
          }).ElseIf(kind.lessThan(1.5), () => {
            // restaurant or bar: menu boards, service counter, two rows of tables under pendant lamps
            const mb = isB.mul(step(1.95, fy)).mul(step(fy, 2.65)).mul(step(abs(fract(h.x.div(1.5)).sub(.5)), .43)); const tx = step(.45, fract(fy.mul(11))).mul(step(h21(vec2(floor(h.x.mul(9)), floor(fy.mul(11)))), .62)); c.assign(mix(c, mix(vec3(.03, .035, .03), vec3(.75, .7, .55), tx.mul(.7)), mb)); fall.assign(mix(fall, float(.7), mb));
            const lay2 = (z, off) => { const q = p.add(vd.xy.mul(z.mul(inv.z))), y = q.y.add(half.y); return { y, x: q.x.add(off), v: step(z, h.z).mul(step(0, y)) }; };
            { const q = lay2(float(5.1), 0); const m = q.v.mul(step(q.y, 1.08)); c.assign(mix(c, mix(mix(accent, vec3(.22, .14, .08), .55).mul(step(.06, fract(q.x.div(.8))).mul(.35).add(.65)), vec3(.55, .5, .43), step(1.02, q.y)), m)); fall.assign(mix(fall, float(.6), m)); lampSpot.mulAssign(m.oneMinus()); }
            for (const [z, off] of [[3.7, .9], [1.7, 0]]) {
              const q = lay2(float(z), off), cw = float(1.9), cx = fract(q.x.div(cw)).sub(.5).mul(cw), ax = abs(cx); const top = step(abs(q.y.sub(.745)), .022).mul(step(ax, .4)), leg = step(ax, .03).mul(step(q.y, .74)).add(step(ax, .2).mul(step(q.y, .03))).min(1); const seat = step(abs(ax.sub(.62)), .19).mul(step(abs(q.y.sub(.45)), .025)), bk = step(abs(ax.sub(.79)), .02).mul(step(.45, q.y)).mul(step(q.y, .88)), cl = step(abs(abs(ax.sub(.62)).sub(.17)), .014).mul(step(q.y, .45)); const it = step(abs(cx.sub(.12)), .035).mul(step(.76, q.y)).mul(step(q.y, .93)); const f = max(max(max(top, leg), max(seat, bk)), max(cl, it)).mul(q.v);
              c.assign(mix(c, mix(mix(vec3(.05, .045, .04), vec3(.34, .21, .12), max(top, seat)), accent, it), f)); fall.assign(mix(fall, float(.85), f));
              const sy = q.y.sub(2.05), sh = step(0, sy).mul(step(sy, .17)).mul(step(ax, float(.17).sub(sy.mul(.62)))), cord = step(ax, .008).mul(step(.17, sy)), bulb = step(length(vec2(cx, sy)), .05); const l = max(sh, cord).mul(q.v); c.assign(mix(c, vec3(.03), l)); lampSpot.mulAssign(max(f, l).oneMinus()); lampSpot.addAssign(bulb.mul(q.v).mul(sh.oneMinus()).mul(1.6)); lampSpot.addAssign(smoothstep(.75, 0, length(vec2(cx, sy.add(.12)))).mul(.05).mul(q.v));
            }
          }).Else(() => {
            // service counter, waiting chairs, a plant and framed prints
            const fr = isB.mul(step(abs(fy.sub(1.75)), .38)).mul(step(abs(fract(h.x.div(2.1)).sub(.5)), .17)); c.assign(mix(c, mix(vec3(.62, .6, .55), accent.mul(1.2), step(abs(fy.sub(1.75)), .3).mul(step(abs(fract(h.x.div(2.1)).sub(.5)), .135))), fr));
            const lay2 = z => { const q = p.add(vd.xy.mul(z.mul(inv.z))), y = q.y.add(half.y); return { y, x: q.x, v: step(z, h.z).mul(step(0, y)) }; };
            { const q = lay2(float(4.2)); const m = q.v.mul(step(q.y, 1.12)).mul(step(abs(fract(q.x.div(5.2).add(r1.y)).sub(.5)), .36)); c.assign(mix(c, mix(mix(vec3(.55, .54, .52), accent, step(.5, r2.x).mul(.6)), vec3(.2, .14, .09), step(1.06, q.y).add(step(q.y, .1)).min(1)), m)); fall.assign(mix(fall, float(.62), m)); lampSpot.mulAssign(m.oneMinus()); }
            { const q = lay2(float(1.5)), cw = float(.66), n = floor(q.x.div(cw)), cx = fract(q.x.div(cw)).sub(.5).mul(cw); const on = step(.3, h21(vec2(floor(n.div(4)), 2.2).add(id))); const seat = step(abs(cx), .25).mul(step(abs(q.y.sub(.44)), .035)), bk = step(abs(cx), .24).mul(step(.47, q.y)).mul(step(q.y, .86)), cl = step(abs(abs(cx).sub(.22)), .014).mul(step(q.y, .44)); const f = max(max(seat, bk), cl).mul(on).mul(q.v); c.assign(mix(c, mix(mix(vec3(.16, .2, .26), accent.mul(.8), step(.5, r1.x)), vec3(.4), cl), f)); fall.assign(mix(fall, float(.88), f)); lampSpot.mulAssign(f.oneMinus()); }
            { const q = lay2(float(.75)), cw = float(3.1), cx = fract(q.x.div(cw).add(r2.x)).sub(.5).mul(cw); const pot = step(abs(cx), float(.13).add(q.y.mul(.12))).mul(step(q.y, .36)); const a = cx.div(q.y.sub(.3).max(.02)), leaf = step(abs(fract(a.mul(3.2)).sub(.5)), .3).mul(step(abs(cx), smoothstep(.34, .75, q.y).mul(smoothstep(1.5, .9, q.y)).mul(.42))).mul(step(.36, q.y)); const f = max(pot, leaf).mul(q.v); c.assign(mix(c, mix(vec3(.5, .47, .42), vec3(.05, .14, .04).mul(q.y.mul(.9).add(.4)), leaf), f)); fall.assign(mix(fall, float(.95), f)); lampSpot.mulAssign(f.oneMinus()); }
          });
        });
        return c.mul(fall).mul(warm).mul(lit).add(lampSpot.mul(warm).mul(lit).mul(2.2));
      });
      const bayT = select(wt.equal(1), float(3.1), select(wt.equal(2), float(1.6), select(wt.equal(3), float(5.2), select(wt.equal(4), float(3.7), select(wt.equal(5), float(3.4), select(wt.equal(6), float(2.3), float(4.4)))))));
      const nb = max(floor(W.div(bayT)), 1), bw = W.div(nb), cu = st.x.div(bw), ci = floor(cu), fu = fract(cu).sub(.5).mul(bw);
      const GH = select(gt.greaterThan(0), GH0, float(0)); const v2 = st.y.sub(GH), fi = floor(v2.div(fh)), fv = v2.sub(fi.mul(fh));
      const glassCol = (tintA) => mix(vec3(.05, .07, .08), vec3(.16, .23, .27), tintA);
      // ---------- upper floors
      const nf = floor(H.sub(GH).sub(select(wt.greaterThan(3.5), float(-.1), float(.7))).div(fh)); const upper = step(0, v2).mul(step(fi, nf.sub(.5))).mul(step(.5, wt));
      const pat = step(4.5, wt).mul(step(wt, 5.5)); const ww = select(wt.equal(1), min(bw.sub(1.05), 1.7), select(wt.equal(2), bw.sub(.1), select(wt.equal(3), bw.sub(.22), select(wt.equal(5), min(bw.sub(.7), 2.6), select(wt.equal(6), min(bw.sub(.9), 1.2), min(bw.sub(1.3), 1.75))))));
      const wh = select(wt.equal(1), fh.mul(.55), select(wt.equal(2), fh.sub(.62), select(wt.equal(3), fh.mul(.52), select(wt.equal(5), float(2.2), fh.mul(.48))))); const sill = select(wt.equal(2), float(.55), select(wt.equal(5), float(.04), fh.mul(.3)));
      const rid = vec2(select(wt.equal(2), floor(ci.div(2)), ci).add(seed.mul(317)), fi.add(seed.mul(91)));
      If(upper.greaterThan(.5), () => {
        const w = window_(fu, ww, fv.sub(sill.add(wh.mul(.5))), wh, select(wt.equal(2), float(.05), mix(float(.16), float(.27), here)), bw, fh, rid, 0);
        /* everything from here to the sill happens inside the opening: a pixel of plain wall, two in three of them, skips it */
        If(w.ins.greaterThan(0), () => {
        const r = h22(rid.add(7.7)), r3 = h22(rid.add(vec2(3.1, 9.4)));
        const lit = step(r.x, mix(float(.03), select(wt.equal(2), float(.42), float(.5)).add(here.mul(.15)), U.night)).mul(mix(float(.35), float(.7), U.night)).mul(r3.x.mul(.95).add(.35)).mul(here.mul(U.night).mul(.2).add(1));
        const isHouse = step(3.5, wt);
        const rm = room(w.p2.add(vec2(0, sill.add(wh.mul(.5)).sub(fh.mul(.5)))), vec2(bw.mul(.5), fh.mul(.5)), float(4.6), rid, lit, float(-1));
        const blindH = wh.mul(select(wt.equal(2), r3.y.mul(.35), r3.y.mul(1.25).sub(.12))); const blind = step(wh.mul(.5).sub(w.p2.y), blindH); const slat = sin(w.p2.y.mul(120)).mul(.08).add(.92);
        const curt = mix(vec3(.62, .58, .5), vec3(.78, .76, .72), r.y).mul(slat);
        const open_ = mix(rm.add(vec3(.006, .007, .008)), curt.mul(lit.mul(.34)).mul(vec3(1, .78, .52)), blind);
        /* some rooms have curtains drawn part of the way from each side */ const drape = here.mul(step(h21(rid.add(2.9)), .38)).mul(step(ww.mul(.5).sub(ww.mul(r3.y.mul(.16).add(.1))), abs(w.p2.x))).toVar(), dcol = mix(vec3(.3, .1, .09), mix(vec3(.11, .2, .24), vec3(.5, .42, .27), step(.5, r.y)), step(.35, r3.x)).mul(sin(w.p2.x.mul(62)).mul(.22).add(.82)); const inside = mix(open_, dcol.mul(lit.mul(.45).add(.008)), drape);
        const fr = clamp(w.d2.add(.055).div(pxw).add(.5), 0, 1), sash = mix(clamp(float(.028).sub(abs(w.p2.y)).div(pxw).add(.5), 0, 1), clamp(float(.024).sub(abs(w.p2.x)).div(pxw).add(.5), 0, 1), step(1.5, wt).mul(step(wt, 3.5)).add(pat).min(1)).mul(select(wt.equal(2), float(0), float(1)));
        const frame = max(fr, sash); const fcol = mix(vec3(.72, .71, .68), vec3(.06, .06, .07), step(.55, h21(vec2(seed.mul(77), 3)))).mul(select(wt.equal(2), float(.35), float(1)));
        const gl = w.glassM.mul(frame.oneMinus()).mul(w.ins), rv = w.ins.mul(w.glassM.oneMinus());
        const dayBlind = blind.mul(.5).mul(isHouse.mul(.4).add(.6));
        /* the head of the opening throws a shadow on the glass and the reveal; steel grilles are welded over many shophouse windows */ const shd = mix(float(.38), float(1), smoothstep(0, .42, wh.mul(.5).sub(w.p2.y))).mul(mix(float(.7), float(1), smoothstep(0, .16, ww.mul(.5).sub(abs(w.p2.x))))); const gk = h21(vec2(seed.mul(41), 8.2)), gon = step(gk, .42).mul(max(isHouse, step(wt, 1.5))).mul(step(wt, 4.5)).mul(step(h21(rid.add(1.7)), .72)).mul(w.ins), gst = select(gk.lessThan(.2), float(.125), float(.17)), bar = max(clamp(float(.0085).sub(abs(fract(fu.div(gst)).sub(.5)).mul(gst)).div(pxw).add(.5), 0, 1).mul(min(float(.017).div(pxw), 1)), clamp(float(.011).sub(abs(fract(fv.sub(sill).div(wh).mul(3)).sub(.5)).mul(wh).div(3)).div(pxw).add(.5), 0, 1).mul(min(float(.022).div(pxw), 1))).mul(gon), gcol = mix(vec3(.62, .61, .57), vec3(.07, .07, .075), step(gk, .26));
        col.assign(mix(col, mix(col.mul(.42), fcol, w.glassM).mul(shd), w.ins)); col.assign(mix(col, mix(mix(glassCol(select(wt.equal(2), float(1), r.y.mul(.4))), curt.mul(.4).mul(mix(vec3(1), h22(rid.add(4.4)).xyx.mul(.5).add(.55), step(.62, r3.x))), dayBlind), dcol.mul(.3), drape).mul(shd), gl));
        /* the grille's own shadow on the glass, a little below and beside it */ const lost = here.mul(gon).mul(max(clamp(float(.014).sub(abs(fract(fu.sub(.04).div(gst)).sub(.5)).mul(gst)).div(pxw).add(.5), 0, 1).mul(min(float(.028).div(pxw), 1)), clamp(float(.018).sub(abs(fract(fv.add(.07).sub(sill).div(wh).mul(3)).sub(.5)).mul(wh).div(3)).div(pxw).add(.5), 0, 1).mul(min(float(.036).div(pxw), 1)))).mul(gl).oneMinus().toVar(); col.mulAssign(lost.mul(.4).add(.6));
        rgh.assign(mix(mix(rgh, float(.5), w.ins), mix(float(.045), float(.3), dayBlind.mul(.6)), gl)); met.assign(mix(met, select(wt.equal(2), float(.82), float(.35)), gl.mul(dayBlind.mul(1.6).oneMinus().max(0)))); emi.addAssign(inside.mul(gl).mul(bar.oneMinus()).mul(lost.mul(.55).add(.45))); nz.assign(mix(nz, float(0), w.ins)); col.assign(mix(col, gcol, bar)); rgh.assign(mix(rgh, float(.6), bar)); met.mulAssign(bar.oneMinus());
        /* no two panes are set quite alike and each bows a little: the sky breaks from one to the next instead of running across the wall as one mirror */ tl.assign(h22(rid.add(11.3)).sub(.5).mul(.05).add(w.p2.div(vec2(bw, fh)).mul(h22(rid.add(5.9)).sub(.5)).mul(.06)).mul(gl));
        });
        /* water runs off the ends of the sill */ const un = sill.sub(.13).sub(fv), run = smoothstep(vnoise(vec2(sx9.mul(6), fi)).mul(.95).add(.15), 0, un).mul(step(0, un)).mul(smoothstep(.36, .05, abs(abs(fu).sub(ww.mul(.5).sub(.02))))).mul(smoothstep(.2, .75, fine)).mul(w.ins.oneMinus()).mul(age.mul(.5).add(.3)); col.assign(mix(col, vec3(.06, .06, .052), run));
        // stone sill + lintel shading
        const sl = clamp(float(.07).sub(abs(fv.sub(sill.sub(.06)))).div(pxw).add(.5), 0, 1).mul(step(abs(fu), ww.mul(.5).add(.1))).mul(select(wt.equal(1), float(1), select(wt.equal(4), float(1), float(0)))); col.assign(mix(col, vec3(.5, .48, .45), sl.mul(w.ins.oneMinus())));
        const sh = smoothstep(.45, 0, sill.sub(.13).sub(fv)).mul(step(fv, sill.sub(.13))).mul(step(abs(fu), ww.mul(.5))).mul(.16); col.mulAssign(sh.oneMinus());
      });
      // floor bands
      const band = clamp(float(.13).sub(abs(st.y.sub(GH))).div(pxw).add(.5), 0, 1).mul(step(.5, gt)); col.assign(mix(col, vec3(.42, .41, .39).mul(lum.add(.5)), band));
      // ---------- ground floor
      If(gt.greaterThan(.5).and(st.y.lessThan(GH0)), () => {
        If(gt.lessThan(2.5), () => { // 1 storefront, 2 lobby
          const sb = max(floor(W.div(4.2)), 1), sw = W.div(sb), sc = floor(st.x.div(sw)), sx = fract(st.x.div(sw)).sub(.5).mul(sw); const shn = max(floor(W.div(12).add(.5)), 1), shi = min(floor(st.x.div(W).mul(shn)), 4), code = max(floor(fb.z.sub(gt).mul(4096).add(.5)), 0), kind = mod(floor(code.div(pow(float(4), shi)).add(.002)), 4);
          const top = GH0.sub(select(gt.equal(1), float(1.15), float(.5))), bot = select(gt.equal(1), float(.42), float(.08)); const hgt = top.sub(bot);
          const w = window_(sx, sw.sub(.42), st.y.sub(bot.add(hgt.mul(.5))), hgt, .12, sw, GH0, vec2(sc, seed), 1);
          const id = vec2(shi.add(seed.mul(133)), seed.mul(57)); const open = step(h21(id), .86); const lit = mix(float(.4), float(.56), U.night).mul(mix(float(.12), float(1), U.shopLit.mul(open))).mul(here.mul(U.night).mul(open).mul(U.shopLit.oneMinus().mul(1.6).add(.2)).add(1)); /* the lift is for late at night, when the shops have turned down: in the evening, all lit, it burnt them white */
          const pharm = step(1023.5, code).mul(here).toVar(); const rm = room(w.p2, vec2(sw, hgt.mul(.55)), mix(float(7), float(1.7), pharm), id, mix(lit, mix(float(.5), float(1.2).sub(U.shopLit.mul(.4)), U.night), pharm), kind).mul(mix(vec3(1), vec3(.88, 1.07, 1.1), pharm)); const mull = clamp(float(.03).sub(abs(abs(w.p2.x).sub(sw.mul(.2)))).div(pxw).add(.5), 0, 1), fr = max(max(clamp(w.d2.add(.06).div(pxw).add(.5), 0, 1), mull), clamp(float(.03).sub(abs(w.p2.y.sub(hgt.mul(.27)))).div(pxw).add(.5), 0, 1));
          const gl = w.glassM.mul(fr.oneMinus()).mul(w.ins); const dado = fc.mul(.35).add(.03);
          col.assign(mix(mix(dado, vec3(.05), .4).mul(lum.add(.6)), mix(vec3(.05), vec3(.035), w.glassM), w.ins)); col.assign(mix(col, vec3(.05, .06, .065), gl)); rgh.assign(mix(float(.55), float(.05), gl)); met.assign(gl.mul(.4)); emi.addAssign(rm.mul(gl)); nz.assign(0);
        }).ElseIf(gt.lessThan(3.5), () => { // 3 roll-up doors
          const sb = max(floor(W.div(6.2)), 1), sw = W.div(sb), sc = floor(st.x.div(sw)), sx = fract(st.x.div(sw)).sub(.5).mul(sw); const ins = mix(step(abs(sx), 2.1).mul(step(st.y, min(GH0.sub(.7), 3.9))).mul(step(h21(vec2(sc, seed.mul(37))), .72)), /* in town a shut shop always has its shutter down, between the rails built in front of it */ step(abs(sx), sw.mul(.5).sub(.17)).mul(step(st.y, GH0.sub(1.05))), here).toVar();
          const sh = texture(fD, st.yx.mul(.42)).depth(int(12)).rgb.dot(vec3(.33)); col.assign(mix(col, mix(vec3(.62, .63, .62), vec3(.25, .33, .42), step(.6, h21(vec2(sc, seed)))).mul(sh.mul(1.3).add(.25)), ins)); rgh.assign(mix(rgh, float(.45), ins)); nz.mulAssign(ins.oneMinus());
          /* slats: a shadow under each, a glint on its round */ const sl = fract(st.y.div(.095)), seen = here.mul(ins).mul(min(float(.02).div(pxw), 1)); col.mulAssign(float(1).sub(smoothstep(.72, .95, sl).mul(.55).mul(seen))); col.mulAssign(float(1).add(smoothstep(.45, .15, sl).mul(smoothstep(0, .12, sl)).mul(.3).mul(seen)));
        }).Else(() => { // 4 residential/office door bays
          const ins = step(abs(st.x.sub(W.mul(.5))), 1.0).mul(step(st.y, 2.5)); col.assign(mix(col, vec3(.09, .07, .06), ins)); rgh.assign(mix(rgh, float(.3), ins)); emi.addAssign(vec3(1, .8, .5).mul(U.night).mul(.5).mul(ins).mul(step(1.9, st.y))); nz.mulAssign(ins.oneMinus());
        });
      });
      col.mulAssign(mix(float(1), float(.72), U.wet)); rgh.assign(mix(rgh, rgh.mul(.7), U.wet));
      return [col, rgh, met, emi, nz, tl];
    };
    const E = facadeOutputs(eval_);
    m.colorNode = E.col; m.roughnessNode = E.rgh; m.metalnessNode = E.met; m.emissiveNode = E.emi;
    const lay = floor(fa.x.add(.5)), st = uv(); const q0 = select(lay.equal(9), st.yx, st).mul(layerScale(lay)); const nt = texture(fN, q0).depth(int(lay)).xy.mul(2).sub(1).mul(select(lay.equal(4).or(lay.equal(5)), float(.5), float(1.2)));
    const ntr = select(lay.equal(9), nt.yx, nt); const k = E.nz; const wn = normalize(N.add(Tn.mul(ntr.x.mul(k).add(E.tl.x))).add(vec3(0, 1, 0).mul(ntr.y.mul(k).add(E.tl.y)))); m.normalNode = transformNormalToView(wn);
    M.facade = m;
  }
  return M;
}
function facadeOutputs(ev) {
  const S = struct({ col: 'vec3', rgh: 'float', met: 'float', emi: 'vec3', nz: 'float', tl: 'vec2' });
  const f = Fn(() => { const [c, r, m, e, n, t] = ev(); return S(c, r, m, e, n, t); });
  const v = f().toVar('facadeOut'); return { col: v.get('col'), rgh: v.get('rgh'), met: v.get('met'), emi: v.get('emi'), nz: v.get('nz'), tl: v.get('tl') };
}
