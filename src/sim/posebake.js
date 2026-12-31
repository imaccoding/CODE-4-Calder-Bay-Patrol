// The people far off are played back from poses kept in two pictures: where every corner of the body is and which way it faces, for every frame of every clip.
// The corners are moved by the graphics card: the processor only poses the skeleton, frame by frame, and hands over the bones (a second and a half of it at every start
// when it did the whole thing). Without WebGPU the processor still does
import * as THREE from 'three/webgpu';

const CODE = /* wgsl */`
struct Corner { p: vec4f, q: vec4f, w: vec4f, i: vec4u }
struct Cfg { n: u32, bones: u32, count: u32, pad: u32 }
@group(0) @binding(0) var<storage, read> corners: array<Corner>;
@group(0) @binding(1) var<storage, read> M: array<mat4x4f>;
@group(0) @binding(2) var<uniform> cfg: Cfg;
@group(0) @binding(3) var pos: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var nrm: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.y * textureDimensions(pos).x + id.x;
  if (k >= cfg.count) { return; }
  let c = corners[k % cfg.n]; let o = (k / cfg.n) * cfg.bones;
  let m = M[o + c.i.x] * c.w.x + M[o + c.i.y] * c.w.y + M[o + c.i.z] * c.w.z + M[o + c.i.w] * c.w.w;
  textureStore(pos, id.xy, vec4f((m * vec4f(c.p.xyz, 1.0)).xyz, 0.0));
  textureStore(nrm, id.xy, vec4f(floor(clamp((m * vec4f(c.q.xyz, 0.0)).xyz * 127.0 + 128.0, vec3f(0.0), vec3f(255.0))) / 255.0, 0.0));
}`;

let made = null, on = null;
function pipeline(device) {
  if (on !== device) { on = device; made = device.createComputePipelineAsync({ label: 'posebake', layout: 'auto', compute: { module: device.createShaderModule({ label: 'posebake', code: CODE }), entryPoint: 'main' } }).catch(e => { console.warn('posebake: ' + e.message); return null; }); }
  return made;
}
/** p, q: where each of the n corners is and faces at rest (3 numbers each); si, sw: its four bones and their weights; M: the bone matrices of every frame, one after
    the other; W: how wide the pictures are. Gives { pos, nrm }: corner v of frame f is texel f * n + v */
export async function skin(renderer, job) {
  const b = renderer.backend, pipe = b.isWebGPUBackend ? await pipeline(b.device) : null;
  return pipe ? onCard(b.device, pipe, job) : onProcessor(job);
}
function onCard(device, pipe, { p, q, si, sw, M, n, frames, W }) {
  const H = Math.ceil(n * frames / W), V = new ArrayBuffer(n * 64), F = new Float32Array(V), U = new Uint32Array(V);
  for (let v = 0; v < n; v++) { const o = v * 16; F.set(p.subarray(v * 3, v * 3 + 3), o); F.set(q.subarray(v * 3, v * 3 + 3), o + 4); F.set(sw.subarray(v * 4, v * 4 + 4), o + 8); U.set(si.subarray(v * 4, v * 4 + 4), o + 12); }
  const hand = (data, usage) => { const x = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(x, 0, data); return x; };
  const temp = [hand(F, GPUBufferUsage.STORAGE), hand(M, GPUBufferUsage.STORAGE), hand(new Uint32Array([n, M.length / 16 / frames, n * frames, 0]), GPUBufferUsage.UNIFORM)];
  const picture = format => device.createTexture({ label: 'poses', size: [W, H], format, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
  const pos = picture('rgba16float'), nrm = picture('rgba8unorm');
  const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
  pass.setPipeline(pipe); pass.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [...temp.map(buffer => ({ buffer })), pos.createView(), nrm.createView()].map((resource, binding) => ({ binding, resource })) }));
  pass.dispatchWorkgroups(Math.ceil(W / 8), Math.ceil(H / 8)); pass.end(); device.queue.submit([enc.finish()]);
  for (const x of temp) x.destroy(); // what has been submitted keeps them until it is done
  /* the renderer takes a texture marked "external" as it is and uploads nothing */
  const take = (gpu, type) => { const t = new THREE.ExternalTexture(gpu); t.type = type; return t; };
  return { pos: take(pos, THREE.HalfFloatType), nrm: take(nrm, THREE.UnsignedByteType) };
}
const half = THREE.DataUtils.toHalfFloat;
async function onProcessor({ p, q, si, sw, M, n, frames, W }) {
  const H = Math.ceil(n * frames / W), A = new Uint16Array(W * H * 4), B = new Uint8Array(W * H * 4), nb = M.length / 16 / frames, m = new Float32Array(12); let o = 0, t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    for (let v = 0; v < n; v++) {
      m.fill(0); for (let j = 0; j < 4; j++) { const w = sw[v * 4 + j]; if (!w) continue; const b = (f * nb + si[v * 4 + j]) * 16; for (let a = 0; a < 4; a++) { m[a * 3] += M[b + a * 4] * w; m[a * 3 + 1] += M[b + a * 4 + 1] * w; m[a * 3 + 2] += M[b + a * 4 + 2] * w; } }
      const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], a = q[v * 3], b = q[v * 3 + 1], d = q[v * 3 + 2]; A[o] = half(m[0] * x + m[3] * y + m[6] * z + m[9]); A[o + 1] = half(m[1] * x + m[4] * y + m[7] * z + m[10]); A[o + 2] = half(m[2] * x + m[5] * y + m[8] * z + m[11]); B[o] = (m[0] * a + m[3] * b + m[6] * d) * 127 + 128; B[o + 1] = (m[1] * a + m[4] * b + m[7] * d) * 127 + 128; B[o + 2] = (m[2] * a + m[5] * b + m[8] * d) * 127 + 128; o += 4;
    }
    if (performance.now() - t0 > 5) { await new Promise(r => setTimeout(r)); t0 = performance.now(); }
  }
  const mk = (d, type) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, type); t.needsUpdate = true; return t; };
  return { pos: mk(A, THREE.HalfFloatType), nrm: mk(B, THREE.UnsignedByteType) };
}
