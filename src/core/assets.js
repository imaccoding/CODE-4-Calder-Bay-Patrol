import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = import.meta.env.BASE_URL + 'assets/';
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const progress = { done: 0, total: 0, label: '' };
const track = async p => { progress.total++; try { return await p; } finally { progress.done++; } };
let aniso = 8;
export const setAniso = v => { aniso = v; };

async function bitmap(url, flip = false) {
  const r = await fetch(url); if (!r.ok) throw new Error('missing ' + url);
  return createImageBitmap(await r.blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
export function tex(path, { srgb = false, repeat = true, flip = false } = {}) {
  return once('t:' + path + srgb + flip, () => track((async () => {
    const t = new THREE.Texture(await bitmap(BASE + path, flip));
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    return t;
  })()));
}
/** Stack same-size images in one array texture so a whole district shares one facade material. */
export function texArray(paths, { srgb = false, size = 512 } = {}) {
  return once('ta:' + paths.join() + srgb, () => track((async () => {
    const data = new Uint8Array(size * size * 4 * paths.length);
    const cv = new OffscreenCanvas(size, size), cx = cv.getContext('2d', { willReadFrequently: true });
    const imgs = await Promise.all(paths.map(p => bitmap(BASE + p)));
    imgs.forEach((im, i) => { cx.drawImage(im, 0, 0, size, size); data.set(cx.getImageData(0, 0, size, size).data, i * size * size * 4); im.close(); });
    const t = new THREE.DataArrayTexture(data, size, size, paths.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
  })()));
}
const bin = async p => { const r = await fetch(BASE + p); if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) throw new Error('missing ' + p); return r.arrayBuffer(); };
const head = b => { const n = new DataView(b).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)).trim()), 4 + n]; };

// ------------------------------------------------------------------ characters
export const loadChar = name => once('c:' + name, () => track((async () => {
  const b = await bin(`chars/${name}.chr`); const [h, o0] = head(b); let o = o0; const n = h.nv;
  const take = (T, c) => { const a = new T(b.slice(o, o + n * c * T.BYTES_PER_ELEMENT)); o += n * c * T.BYTES_PER_ELEMENT; return a; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(take(Float32Array, 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, 4), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(take(Float32Array, 2), 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o, o + h.ni * 2)), 1));
  h.groups.forEach(x => { x.m = x.m.replace('equpiment', 'equipment'); });
  h.geo = g; h.invM = h.inv.map(a => new THREE.Matrix4().fromArray(a));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.6);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -.2, -1), new THREE.Vector3(1, 2.1, 1));
  return h;
})()));
export const clips = {};
export const loadAnims = () => once('anims', () => track(Promise.all([0, 1, 2, 3].map(async i => {
  const b = await bin(`anim/a${i}.bin`); const [hs, o] = head(b);
  for (const h of hs) {
    let p = o + h.off; const root = new Int16Array(b, p, h.n * 4); p += h.n * 8;
    const c = { name: h.name, dur: h.dur, n: h.n, speed: h.speed, root, bones: h.bones, tracks: [] };
    for (let k = 0; k < h.bones.length; k++) { c.tracks.push(new Int16Array(b, p, h.k[k] * 4)); p += h.k[k] * 8; }
    clips[h.name] = c;
  }
}))));

// ------------------------------------------------------------------ vehicles
export const loadCar = name => once('v:' + name, () => track((async () => {
  const b = await bin(`cars/${name}.car`); const [h, o0] = head(b); h.geo = {};
  for (const [k, p] of Object.entries(h.parts)) {
    let o = o0 + p.off; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, o, p.nv * 3), 3)); o += p.nv * 12;
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o, p.nv * 4), 4, true)); o += p.nv * 4;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, o, p.nv * 2), 2)); o += p.nv * 8;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, p.ni), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); h.geo[k] = g;
  }
  return h;
})()));

// ------------------------------------------------------------------ props
const gltf = new GLTFLoader();
export const loadProp = name => once('p:' + name, () => track((async () => {
  const s = (await gltf.loadAsync(BASE + `props/${name}.glb`)).scene; s.updateMatrixWorld(true);
  const parts = []; s.traverse(m => { if (m.isMesh) { const g = m.geometry.clone(); g.applyMatrix4 && deq(g); g.applyMatrix4(m.matrixWorld); parts.push({ geo: g, mat: m.material, name: m.name }); } });
  return parts;
})()));
function deq(g) { // quantized -> float so the node transform can be baked in
  for (const k of ['position', 'normal']) { const a = g.attributes[k]; if (!a || a.array instanceof Float32Array) continue; const f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } g.setAttribute(k, new THREE.BufferAttribute(f, 3)); }
  if (g.attributes.tangent) g.deleteAttribute('tangent');
}

// ------------------------------------------------------------------ distance LOD index buffers
export const lods = new Map();
export const loadLods = () => once('lods', () => track((async () => { const b = await bin('lods.bin'), [h, o] = head(b); const g = r => r && new Uint16Array(b, o + r[0], r[1]); for (const k in h) { if (k.startsWith('car/')) { const e = {}; for (const p in h[k]) e[p] = h[k][p]?.map(g); lods.set(k, e); } else lods.set(k, h[k].map(l => l.map(g))); } })()));
