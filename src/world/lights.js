// City night lighting: every lamp is baked into one top-down irradiance map that all lit materials read
import * as THREE from 'three/webgpu';
import { texture, positionWorld, normalWorld, vec2, vec3, float, smoothstep, clamp, max, mix } from 'three/tsl'; import { uniform } from '../core/shared.js'; import { touchAll } from '../core/still.js';
/** two maps are read at once: where the camera is, and the next nearest */
export const lampRect = [uniform(new THREE.Vector4(1e6, 1e6, 1, 1)), uniform(new THREE.Vector4(1e6, 1e6, 1, 1))];
const dk = new THREE.DataTexture(new Uint16Array(16 * 4), 4, 4, THREE.RGBAFormat, THREE.HalfFloatType); dk.minFilter = dk.magFilter = THREE.LinearFilter; dk.needsUpdate = true;
export const DARK = { tex: dk, x0: 1e6, z0: 1e6, w: 1, h: 1 };
export class LampMapLight extends THREE.Light { constructor(a, b) { super(0xffffff, 1); this.isLampMapLight = true; this.type = 'LampMapLight'; this.maps = [texture(a), texture(b)]; }
  /** slot k shows map m ({ tex, x0, z0, w, h }), null: dark */
  show(k, m) { m ||= DARK; if (this['m' + k] === m) return; this['m' + k] = m; this.maps[k].value = m.tex; touchAll(); lampRect[k].value.set(m.x0, m.z0, m.w, m.h); } }
export const lampPower = uniform(0);
class LampMapNode extends THREE.AnalyticLightNode {
  static get type() { return 'LampMapNode'; }
  setup(builder) {
    const n = normalWorld, p = positionWorld.add(n.mul(vec3(.9, 0, .9))); const rd = k => this.light.maps[k].sample(p.xz.sub(lampRect[k].xy).div(lampRect[k].zw)).rgb; const s = rd(0).add(rd(1));
    const up = n.y.mul(.5).add(.5); const w = mix(float(.1), float(1), up.mul(up)).add(n.y.abs().oneMinus().mul(.22)); const fall = smoothstep(12.5, 4.5, positionWorld.y).mul(.94).add(.06);
    builder.context.irradiance.addAssign(s.mul(w).mul(fall).mul(lampPower));
  }
}
LampMapLight.registerNode ? LampMapLight.registerNode(LampMapNode) : 0;
/** rect in metres, st metres per texel; a generator, so that a city can be lit a slice at a time while the game runs */
export function* bakeLamps(lamps, rect, st = 2) {
  const X0 = rect.x0, Z0 = rect.z0, W = Math.ceil(rect.w / st), H = Math.ceil(rect.h / st); const buf = new Float32Array(W * H * 3); let n = 0;
  for (const L of lamps) { if (!(++n % 60)) yield;
    const r = L.r, r2 = r * r, h2 = L.y * L.y * .55 + 1.5; const x0 = Math.max(0, Math.floor((L.x - r - X0) / st)), x1 = Math.min(W - 1, Math.ceil((L.x + r - X0) / st)), z0 = Math.max(0, Math.floor((L.z - r - Z0) / st)), z1 = Math.min(H - 1, Math.ceil((L.z + r - Z0) / st));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const dx = (x + .5) * st + X0 - L.x, dz = (z + .5) * st + Z0 - L.z, d2 = dx * dx + dz * dz; if (d2 > r2) continue; const f = Math.pow(h2 / (d2 + h2), 1.25), k = 1 - d2 / r2, e = L.p * f * k * k * 1.15; const i = (z * W + x) * 3; buf[i] += e * L.c[0]; buf[i + 1] += e * L.c[1]; buf[i + 2] += e * L.c[2]; }
  }
  const d = new Uint16Array(W * H * 4), f = THREE.DataUtils.toHalfFloat; yield; for (let i = 0; i < W * H; i++) { if (!(i & 131071)) yield; if (!buf[i * 3]) { d[i * 4 + 3] = 15360; continue; } d[i * 4] = f(buf[i * 3]); d[i * 4 + 1] = f(buf[i * 3 + 1]); d[i * 4 + 2] = f(buf[i * 3 + 2]); d[i * 4 + 3] = 15360; }
  for (let x = 0; x < W; x++) for (const z of [0, H - 1]) d.fill(0, (z * W + x) * 4, (z * W + x) * 4 + 3); for (let z = 0; z < H; z++) for (const x of [0, W - 1]) d.fill(0, (z * W + x) * 4, (z * W + x) * 4 + 3);
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return { tex: t, x0: X0, z0: Z0, w: W * st, h: H * st };
}
/** small pool of real lights for moving sources: headlights, beacons, flashlight */
export class LightPool {
  constructor(scene, nSpot = 8, nPoint = 6) {
    this.spots = []; this.points = []; this.scene = scene;
    for (let i = 0; i < nSpot; i++) { const s = new THREE.SpotLight(0xffffff, 0, 46, .52, .75, 1.6); s.position.set(0, -50, 0); s.castShadow = false; scene.add(s, s.target); this.spots.push(s); }
    for (let i = 0; i < nPoint; i++) { const s = new THREE.PointLight(0xffffff, 0, 26, 1.7); s.position.set(0, -50, 0); scene.add(s); this.points.push(s); }
  }
  begin() { this.si = 0; this.pi = 0; }
  spot(x, y, z, dx, dy, dz, color, I, dist = 46, ang = .52) { const s = this.spots[this.si]; if (!s) return null; this.si++; s.position.set(x, y, z); s.target.position.set(x + dx * 10, y + dy * 10, z + dz * 10); s.color.set(color); s.intensity = I; s.distance = dist; s.angle = ang; return s; }
  point(x, y, z, color, I, dist = 26) { const s = this.points[this.pi]; if (!s) return null; this.pi++; s.position.set(x, y, z); s.color.set(color); s.intensity = I; s.distance = dist; return s; }
  end() { for (let i = this.si; i < this.spots.length; i++) this.spots[i].intensity = 0; for (let i = this.pi; i < this.points.length; i++) this.points[i].intensity = 0; }
}
