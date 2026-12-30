// Small canvas atlas: the flag and the lamps for people crossing (street signs and shop fronts: thaimat.js)
import * as THREE from 'three/webgpu'; import { pack } from '../core/packtex.js';
const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
let cx = 0, cy = 0, rowH = 0; export const UV = {};
function slot(name, w, h, draw) { if (cx + w > S) { cx = 0; cy += rowH + 4; rowH = 0; } g.save(); g.translate(cx, cy); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore(); UV[name] = [(cx + 1) / S, (cy + 1) / S, (cx + w - 1) / S, (cy + h - 1) / S]; UV[name].ar = w / h; cx += w + 4; rowH = Math.max(rowH, h); }
export function buildSigns() {
  g.fillStyle = '#777'; g.fillRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle';
  slot('white', 16, 16, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
  slot('thflag', 360, 240, (g, w, h) => { [['#a51931', 1], ['#f4f5f8', 1], ['#2d2a4a', 2], ['#f4f5f8', 1], ['#a51931', 1]].reduce((y, [c, k]) => { g.fillStyle = c; g.fillRect(0, y * h / 6, w, k * h / 6 + 1); return y + k; }, 0); });
  slot('ped0', 100, 100, (g, w, h) => { g.fillStyle = '#080808'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff6a1a'; g.font = '80px Arial'; g.fillText('✋', 50, 56); });
  slot('ped1', 100, 100, (g, w, h) => { g.fillStyle = '#080808'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.beginPath(); g.arc(52, 22, 9, 0, 7); g.fill(); g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(50, 36); g.lineTo(48, 62); g.lineTo(34, 88); g.moveTo(48, 62); g.lineTo(66, 86); g.moveTo(50, 40); g.lineTo(32, 56); g.moveTo(50, 40); g.lineTo(70, 54); g.stroke(); });
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (cy + rowH > S) console.warn('sign atlas overflow', cy + rowH); return pack(t);
}
