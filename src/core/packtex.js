// The pictures the game is painted with, squeezed on the graphics card as they are loaded. An ordinary picture takes four bytes a pixel of its memory; written as BC7
// blocks (4 x 4 pixels in 16 bytes) it takes one, and the card reads the blocks as they are. Nothing new is shipped: the files stay as they were and a compute shader
// writes the blocks. A canvas that is drawn on again is squeezed again into the same blocks: the card's texture stays the one it was, which matters because the still things
// of the world are recorded once with it (still.js). The picture itself is kept, so a texture thrown away and wanted later goes back to being an ordinary one.
// ?rawtex in the address turns it all off
import * as THREE from 'three/webgpu';

let device = null, pipes = null, ready = null;
/** what has been squeezed, and the bytes it took before and takes now */
export const packed = new Map();
export function initPack(renderer) {
  const b = renderer.backend; if (!b?.isWebGPUBackend || !b.device.features.has('texture-compression-bc') || new URLSearchParams(location.search).has('rawtex')) return;
  device = b.device;
  /* the driver takes a second or so over the shaders: it starts now, beside the loading of the files. Should it refuse them, pictures stay as they are */
  ready = Promise.all(specs().map(d => device.createComputePipelineAsync(d))).then(use).catch(e => { console.warn('packtex: ' + e.message); device = null; });
}
/** resolves when pictures can be squeezed without making the game wait for a compiler */
export const packReady = () => ready;

// ------------------------------------------------------------------ the smaller levels: each pixel the mean of four of the level above, colours averaged as light
const DOWN = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>;
override SRGB: bool = false;
fn lin(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
fn enc(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(dst))) { return; }
  let last = textureDimensions(src) - vec2u(1u);
  var s = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) { var c = textureLoad(src, min(id.xy * 2u + vec2u(k & 1u, k >> 1u), last), 0); if (SRGB) { c = vec4f(lin(c.rgb), c.a); } s += c; }
  s *= 0.25; if (SRGB) { s = vec4f(enc(s.rgb), s.a); }
  textureStore(dst, id.xy, s);
}`;

// ------------------------------------------------------------------ BC7. Mode 6 (one line through all four channels, 16 steps) for nearly every block; where that
// misses, mode 5 (one channel on a line of its own, 4 steps each), for blocks with two things going on: two colours of a sign, or noise kept in alpha
const ENCODE = /* wgsl */`
struct Cfg { blocks: vec2u, stride: u32, base: u32 }
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
@group(0) @binding(2) var<uniform> cfg: Cfg;
var<private> W4: array<f32, 16> = array<f32, 16>(0., 4., 9., 13., 17., 21., 26., 30., 34., 38., 43., 47., 51., 55., 60., 64.);
var<private> W2: array<f32, 4> = array<f32, 4>(0., 21., 43., 64.);
var<private> px: array<vec4f, 16>;
// (the blocks are put together word by word: a bit writer with a moving position takes the driver's compiler seconds longer)
fn mix64(a: vec4f, b: vec4f, w: f32) -> vec4f { return floor((a * (64.0 - w) + b * w + 32.0) / 64.0); }

// the ends of the line the pixels of the block lie nearest to (power iteration on their covariance)
fn fit(mask: vec4f, lo: ptr<function, vec4f>, hi: ptr<function, vec4f>) {
  var mean = vec4f(0.0);
  for (var i = 0u; i < 16u; i++) { mean += px[i] * mask; }
  mean /= 16.0;
  var C = mat4x4f();
  for (var i = 0u; i < 16u; i++) { let d = px[i] * mask - mean; C += mat4x4f(d * d.x, d * d.y, d * d.z, d * d.w); }
  var axis = C[0]; var most = C[0].x;
  if (C[1].y > most) { most = C[1].y; axis = C[1]; }
  if (C[2].z > most) { most = C[2].z; axis = C[2]; }
  if (C[3].w > most) { most = C[3].w; axis = C[3]; }
  if (most < 0.5) { *lo = mean; *hi = mean; return; }
  for (var k = 0u; k < 8u; k++) { let v = C * normalize(axis); if (dot(v, v) < 1e-6) { break; } axis = v; }
  axis = normalize(axis);
  var a = 1e9; var b = -1e9;
  for (var i = 0u; i < 16u; i++) { let t = dot(px[i] * mask - mean, axis); a = min(a, t); b = max(b, t); }
  *lo = clamp(mean + axis * a, vec4f(0.0), vec4f(255.0));
  *hi = clamp(mean + axis * b, vec4f(0.0), vec4f(255.0));
}
// given which step each pixel took, the two ends that fit those steps best (least squares)
fn solve(t: ptr<function, array<f32, 16>>, mask: vec4f, lo: ptr<function, vec4f>, hi: ptr<function, vec4f>) -> bool {
  var a = 0.0; var b = 0.0; var c = 0.0; var x = vec4f(0.0); var y = vec4f(0.0);
  for (var i = 0u; i < 16u; i++) { let s = (*t)[i] / 64.0; let r = 1.0 - s; a += r * r; b += r * s; c += s * s; x += r * px[i] * mask; y += s * px[i] * mask; }
  let det = a * c - b * b;
  if (det < 1e-3) { return false; }
  *lo = clamp((c * x - b * y) / det, vec4f(0.0), vec4f(255.0));
  *hi = clamp((a * y - b * x) / det, vec4f(0.0), vec4f(255.0));
  return true;
}

// ---- mode 6: ends of 7 bits a channel and one shared low bit, 4-bit steps
struct End { q: vec4u, p: u32, v: vec4f }
fn end6(c: vec4f, solid: bool) -> End {
  var best: End; var err = 1e12;
  for (var p = 0u; p < 2u; p++) {
    if (solid && p == 0u) { continue; }   // only a set low bit gives alpha 255 exactly
    let q = clamp(round((c - f32(p)) / 2.0), vec4f(0.0), vec4f(127.0));
    let v = q * 2.0 + f32(p); let e = dot(v - c, v - c);
    if (e < err) { err = e; best = End(vec4u(q), p, v); }
  }
  return best;
}
fn steps6(a: vec4f, b: vec4f, idx: ptr<function, array<u32, 16>>, w: ptr<function, array<f32, 16>>) -> f32 {
  let d = b - a; let dd = dot(d, d); var err = 0.0;
  for (var i = 0u; i < 16u; i++) {
    var t = 0.0; if (dd > 0.0) { t = clamp(dot(px[i] - a, d) / dd, 0.0, 1.0); }
    let g = i32(round(t * 15.0));
    var bi = g; var be = 1e12;
    for (var j = max(g - 1, 0); j <= min(g + 1, 15); j++) { let v = mix64(a, b, W4[j]) - px[i]; let e = dot(v, v); if (e < be) { be = e; bi = j; } }
    (*idx)[i] = u32(bi); (*w)[i] = W4[bi]; err += be;
  }
  return err;
}
fn mode6(solid: bool, out: ptr<function, vec4u>) -> f32 {
  var lo: vec4f; var hi: vec4f; fit(vec4f(1.0), &lo, &hi);
  var a = end6(lo, solid); var b = end6(hi, solid);
  var idx: array<u32, 16>; var w: array<f32, 16>; var err = steps6(a.v, b.v, &idx, &w);
  for (var k = 0u; k < 2u; k++) {
    if (err == 0.0 || !solve(&w, vec4f(1.0), &lo, &hi)) { break; }
    let a2 = end6(lo, solid); let b2 = end6(hi, solid); var i2: array<u32, 16>; var w2: array<f32, 16>; let e2 = steps6(a2.v, b2.v, &i2, &w2);
    if (e2 >= err) { break; }
    err = e2; a = a2; b = b2; idx = i2; w = w2;
  }
  if (idx[0] > 7u) { let t = a; a = b; b = t; for (var i = 0u; i < 16u; i++) { idx[i] = 15u - idx[i]; } }   // the first step is stored one bit short
  var w2 = b.p | (idx[0] << 1u); var w3 = 0u;
  for (var i = 1u; i < 8u; i++) { w2 |= idx[i] << (i * 4u); }
  for (var i = 0u; i < 8u; i++) { w3 |= idx[i + 8u] << (i * 4u); }
  *out = vec4u(64u | (a.q.x << 7u) | (b.q.x << 14u) | (a.q.y << 21u) | (b.q.y << 28u), (b.q.y >> 4u) | (a.q.z << 3u) | (b.q.z << 10u) | (a.q.w << 17u) | (b.q.w << 24u) | (a.p << 31u), w2, w3);
  return err;
}

// ---- mode 5: colour ends of 7 bits, alpha ends of 8, 2-bit steps for each; rot says which channel has changed places with alpha
fn steps2(a: vec4f, b: vec4f, mask: vec4f, idx: ptr<function, array<u32, 16>>, w: ptr<function, array<f32, 16>>) -> f32 {
  var err = 0.0;
  for (var i = 0u; i < 16u; i++) {
    var bi = 0u; var be = 1e12;
    for (var j = 0u; j < 4u; j++) { let v = (mix64(a, b, W2[j]) - px[i]) * mask; let e = dot(v, v); if (e < be) { be = e; bi = j; } }
    (*idx)[i] = bi; (*w)[i] = W2[bi]; err += be;
  }
  return err;
}
fn colour5(c: vec4f) -> vec4f { let q = round(c * 127.0 / 255.0); return q * 2.0 + floor(q / 64.0); }
fn turned(c: vec4f, rot: u32) -> vec4f { if (rot == 1u) { return c.wyzx; } if (rot == 2u) { return c.xwzy; } if (rot == 3u) { return c.xywz; } return c; }
fn two(idx: ptr<function, array<u32, 16>>) -> u32 { var v = (*idx)[0]; for (var i = 1u; i < 16u; i++) { v |= (*idx)[i] << (2u * i - 1u); } return v; }
fn mode5(rot: u32, out: ptr<function, vec4u>) -> f32 {
  var keep = px;
  for (var i = 0u; i < 16u; i++) { px[i] = turned(px[i], rot); }
  let RGB = vec4f(1.0, 1.0, 1.0, 0.0); let A = vec4f(0.0, 0.0, 0.0, 1.0);
  var lo: vec4f; var hi: vec4f; fit(RGB, &lo, &hi);
  var ca = colour5(lo); var cb = colour5(hi);
  var ci: array<u32, 16>; var w: array<f32, 16>; var ce = steps2(ca, cb, RGB, &ci, &w);
  if (ce > 0.0 && solve(&w, RGB, &lo, &hi)) {
    let a2 = colour5(lo); let b2 = colour5(hi); var i2: array<u32, 16>; var w2: array<f32, 16>; let e2 = steps2(a2, b2, RGB, &i2, &w2);
    if (e2 < ce) { ce = e2; ca = a2; cb = b2; ci = i2; }
  }
  var mn = 255.0; var mx = 0.0;
  for (var i = 0u; i < 16u; i++) { mn = min(mn, px[i].w); mx = max(mx, px[i].w); }
  var aa = vec4f(mn); var ab = vec4f(mx);
  var ai: array<u32, 16>; var ae = steps2(aa, ab, A, &ai, &w);
  if (ae > 0.0 && solve(&w, A, &lo, &hi)) {
    let a2 = round(lo.wwww); let b2 = round(hi.wwww); var i2: array<u32, 16>; var w2: array<f32, 16>; let e2 = steps2(a2, b2, A, &i2, &w2);
    if (e2 < ae) { ae = e2; aa = a2; ab = b2; ai = i2; }
  }
  px = keep;
  if (ci[0] > 1u) { let t = ca; ca = cb; cb = t; for (var i = 0u; i < 16u; i++) { ci[i] = 3u - ci[i]; } }
  if (ai[0] > 1u) { let t = aa; aa = ab; ab = t; for (var i = 0u; i < 16u; i++) { ai[i] = 3u - ai[i]; } }
  let c0 = vec3u(ca.xyz) >> vec3u(1u); let c1 = vec3u(cb.xyz) >> vec3u(1u); let x = u32(aa.w); let y = u32(ab.w); let cs = two(&ci); let as_ = two(&ai);
  *out = vec4u(32u | (rot << 6u) | (c0.x << 8u) | (c1.x << 15u) | (c0.y << 22u) | (c1.y << 29u), (c1.y >> 3u) | (c0.z << 4u) | (c1.z << 11u) | (x << 18u) | (y << 26u), (y >> 6u) | (cs << 2u), (cs >> 30u) | (as_ << 1u));
  return ce + ae;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= cfg.blocks)) { return; }
  let last = textureDimensions(src) - vec2u(1u);
  var solid = true;
  for (var i = 0u; i < 16u; i++) { px[i] = round(textureLoad(src, min(id.xy * 4u + vec2u(i & 3u, i >> 2u), last), 0) * 255.0); solid = solid && px[i].w == 255.0; }
  var best: vec4u; var err = mode6(solid, &best);
  if (err > 192.0) {   // out by more than about 1.7 steps of 255 a pixel and channel; below that mode 5 is not worth its time
    for (var r = 0u; r < 4u; r++) { if (r == 0u && solid) { continue; } var b: vec4u; let e = mode5(r, &b); if (e < err) { err = e; best = b; } }
  }
  let o = cfg.base + id.y * cfg.stride + id.x * 4u;
  dst[o] = best.x; dst[o + 1u] = best.y; dst[o + 2u] = best.z; dst[o + 3u] = best.w;
}`;

const specs = () => [[DOWN, { SRGB: 0 }], [DOWN, { SRGB: 1 }], [ENCODE]].map(([code, constants]) => ({ label: 'packtex', layout: 'auto', compute: { module: device.createShaderModule({ label: 'packtex', code }), entryPoint: 'main', constants } }));
const use = ([a, b, c]) => pipes = { down: [a, b], encode: c };
/** can it be squeezed: an ordinary four-channel picture whose sides are whole blocks, and big enough to be worth it */
function fits(t) {
  const im = t.image; return !!im && im.width >= 64 && im.height >= 64 && !(im.width % 4) && !(im.height % 4) && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType && !t.internalFormat && !t.mipmaps.length &&
    !(t.isExternalTexture || t.isRenderTargetTexture || t.isCompressedTexture || t.isDepthTexture || t.isCubeTexture || t.isStorageTexture || t.isData3DTexture) && !(im.data && (t.flipY || t.premultiplyAlpha));
}
function squeeze(t, into) {
  if (!pipes) use(specs().map(d => device.createComputePipeline(d))); // a picture that could not wait
  const im = t.image, w = im.width, h = im.height, layers = t.isDataArrayTexture ? im.depth : 1, levels = t.generateMipmaps ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, srgb = t.colorSpace === THREE.SRGBColorSpace;
  const L = []; let bytes = 0, plain = 0; for (let i = 0; i < levels; i++) { const W = Math.max(1, w >> i), H = Math.max(1, h >> i), bw = Math.ceil(W / 4), bh = Math.ceil(H / 4), row = Math.ceil(bw * 16 / 256) * 256; L.push({ W, H, bw, bh, row, at: bytes }); bytes += Math.ceil(row * bh / 256) * 256; plain += W * H * 4; }
  const bc = into || device.createTexture({ label: t.name, size: [w, h, layers], format: srgb ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm', mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
  const temp = [];
  for (let z = 0; z < layers; z++) {
    const src = device.createTexture({ size: [w, h], format: 'rgba8unorm', mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    if (im.data) device.queue.writeTexture({ texture: src }, im.data, { offset: z * w * h * 4, bytesPerRow: w * 4, rowsPerImage: h }, [w, h]);
    else device.queue.copyExternalImageToTexture({ source: im, flipY: t.flipY }, { texture: src, premultipliedAlpha: t.premultiplyAlpha }, [w, h]);
    const out = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }); temp.push(src, out);
    const view = i => src.createView({ baseMipLevel: i, mipLevelCount: 1 }), enc = device.createCommandEncoder(), pass = enc.beginComputePass();
    const run = (pipe, entries, x, y) => { pass.setPipeline(pipe); pass.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) })); pass.dispatchWorkgroups(Math.ceil(x / 8), Math.ceil(y / 8)); };
    for (let i = 1; i < levels; i++) run(pipes.down[+srgb], [view(i - 1), view(i)], L[i].W, L[i].H);
    for (let i = 0; i < levels; i++) { const l = L[i], cfg = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(cfg, 0, new Uint32Array([l.bw, l.bh, l.row / 4, l.at / 4])); temp.push(cfg); run(pipes.encode, [view(i), { buffer: out }, { buffer: cfg }], l.bw, l.bh); }
    pass.end();
    L.forEach((l, i) => enc.copyBufferToTexture({ buffer: out, offset: l.at, bytesPerRow: l.row, rowsPerImage: l.bh }, { texture: bc, mipLevel: i, origin: [0, 0, z] }, [l.bw * 4, l.bh * 4, 1]));
    device.queue.submit([enc.finish()]);
  }
  for (const x of temp) x.destroy(); // what has been submitted keeps them until it is done
  return { bc, plain: plain * layers, now: L.reduce((n, l) => n + l.bw * l.bh * 16, 0) * layers };
}
/** hand a texture to the card squeezed; call it when it is made, before anything has drawn with it. Gives the texture back */
export function pack(t) {
  if (!device || !fits(t)) return t;
  const { bc, plain, now } = squeeze(t);
  /* the renderer takes a texture marked "external" as it is and uploads nothing */
  t.isExternalTexture = true; t.sourceTexture = bc; packed.set(t, { plain, now });
  const back = () => { t.removeEventListener('dispose', back); delete t.needsUpdate; t.isExternalTexture = false; t.sourceTexture = null; packed.delete(t); bc.destroy(); };
  t.addEventListener('dispose', back);
  /* drawn on again: the blocks are written afresh. A picture of another size cannot go into them, and is left to the renderer */
  Object.defineProperty(t, 'needsUpdate', { configurable: true, set(v) { if (v !== true) return; if (t.image.width === bc.width && t.image.height === bc.height) squeeze(t, bc); else { t.dispose(); t.needsUpdate = true; } } });
  return t;
}
