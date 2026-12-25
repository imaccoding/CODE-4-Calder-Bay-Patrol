// Small water and park masks of every city for the maps on screen: public/assets/maps/<id>.map.webp (red = water, green = park, 2 m a pixel)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { inflateSync } from 'node:zlib'; import sharp from 'sharp';
const D = new URL('../public/assets/maps/', import.meta.url); let sum = 0;
for (const f of readdirSync(D).filter(f => f.endsWith('.bld.json')).map(f => f.replace('.bld.json', ''))) {
  const { w, h } = JSON.parse(readFileSync(new URL(f + '.json', D))), raw = inflateSync(readFileSync(new URL(f + '.bin', D))), N = w * h, px = new Uint8Array(N * 4);
  for (let k = 0; k < 4; k++) for (let y = 0, i = 0; y < h; y++) { let v = 0; for (let x = 0; x < w; x++, i++) { v = v + raw[k * N + i] & 255; px[i * 4 + k] = v; } } /* same unpacking as raster.worker.js */
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2), o = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sea = 0, park = 0, n = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const u = x * 2 + a, v = y * 2 + b; if (u >= w || v >= h) continue; const i = (v * w + u) * 4; n++; if (px[i + 2] < 128 || px[i + 3] > 48) sea++; else if (px[i + 1] > 128) park++; } const j = (y * W + x) * 3; o[j] = sea / n * 255; o[j + 1] = park / n * 255; }
  const b = await sharp(o, { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true, effort: 6 }).toBuffer(); writeFileSync(new URL(f + '.map.webp', D), b); sum += b.length; console.log(f, W, H, (b.length / 1024).toFixed(0) + ' KB');
}
console.log('total', (sum / 1024).toFixed(0), 'KB');
