// What years of traffic and rain do to a road, drawn once into a tile that repeats every 12 metres: r crazed surface, g long cracks, b cracks sealed with tar, a oil and rubber spots
import * as THREE from 'three/webgpu'; import { RNG } from '../core/util.js';
export const TILE_M = 12;
/** how near each pixel is to the edge between two of the cells round scattered points. Squares of distances are compared and only the two nearest have their root
    taken: ten million lengths were a quarter of a second of every start and more */
export function craze(R, n, out) {
  const m = 34, X = new Float64Array(m * m), Y = new Float64Array(m * m), near = new Int32Array(m * m * 9);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { X[j * m + i] = (i + R.range(.1, .9)) / m; Y[j * m + i] = (j + R.range(.1, .9)) / m; }
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) near[k++] = (j + v + m) % m * m + (i + u + m) % m;
  for (let y = 0, o = 0; y < n; y++) { const v = y / n, row = (v * m | 0) * m; for (let x = 0; x < n; x++, o++) {
    const u = x / n, from = (row + (u * m | 0)) * 9; let a = 81, b = 81;
    for (let k = from; k < from + 9; k++) { const q = near[k]; let dx = Math.abs(X[q] - u), dy = Math.abs(Y[q] - v); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    out[o] = Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) * m * 9) * 255;
  } }
}
export function wearTex(n = 1024) {
  const R = new RNG(90210), k = n / TILE_M, sheet = () => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = g.lineJoin = 'round'; return g; };
  /* everything is drawn nine times over, so that the tile has no seams */ const round = (g, f) => { for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) { g.setTransform(1, 0, 0, 1, a, b); f(g); } g.setTransform(1, 0, 0, 1, 0, 0); };
  const path = (x, y, a, len, step, bend) => { const P = [[x, y]]; for (let l = 0; l < len; l += step) { a += R.range(-bend, bend); x += Math.cos(a) * step; y += Math.sin(a) * step; P.push([x, y]); } return P; }, stroke = (g, P, w, c) => { g.strokeStyle = c; g.lineWidth = w; round(g, g => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); }); };
  // crazing: the edges between the cells of scattered points
  const r = new Uint8ClampedArray(n * n); craze(R, n, r);
  const g = sheet(); for (let i = 0; i < 15; i++) { const P = path(R.range(0, n), R.range(0, n), R.chance(.7) ? R.range(-.25, .25) : R.range(1.2, 1.9), R.range(2, 7) * k, .16 * k, .42); stroke(g, P, 1.5, `rgba(255,255,255,${R.range(.55, 1)})`); for (let j = 0; j < 4; j++) { const q = R.pick(P); stroke(g, path(q[0], q[1], R.range(0, 6.28), R.range(.4, 1.5) * k, .12 * k, .5), 1.1, 'rgba(255,255,255,.6)'); } }
  const b = sheet(); for (let i = 0; i < 4; i++) { const P = path(R.range(0, n), R.range(0, n), R.chance(.6) ? R.range(-.1, .1) : 1.57 + R.range(-.1, .1), R.range(4, 9) * k, .3 * k, .16); stroke(b, P, .055 * k, 'rgba(255,255,255,.9)'); }
  const a = sheet(); for (let i = 0; i < 150; i++) { const x = R.range(0, n), y = R.range(0, n), q = Math.pow(R.next(), 2.4) * .34 * k + 2, s = R.range(.1, .5); round(a, g => { const f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, `rgba(255,255,255,${s})`); f.addColorStop(.6, `rgba(255,255,255,${s * .55})`); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(x, y, q, q, 0, 0, 7); g.fill(); }); }
  const o = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) o[i * 4] = r[i]; [g, b, a].forEach((s, c) => { const D = s.getImageData(0, 0, n, n).data; for (let i = 0; i < n * n; i++) o[i * 4 + c + 1] = D[i * 4]; }); const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
