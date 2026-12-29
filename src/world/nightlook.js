// Pattaya's night look. The old light burnt white shirts and faces out and turned the whole road yellow: the street lamps were strong and orange, and dipped beams
// lit a shirt twenty metres off as they lit the tarmac. Everything that is changed here is changed for Pattaya only, and ?oldnight in the address takes it all back
import * as THREE from 'three/webgpu';
import { regionBy } from './region.js'; import { clamp } from '../core/util.js'; import { uniform } from '../core/shared.js';
export const NIGHT = { on: !new URLSearchParams(globalThis.location?.search || '').has('oldnight') };
export const inLook = r => NIGHT.on && r?.id === 'pattaya';
/** where the shaders are to use the new look (x0, z0, x1, z1); nowhere until the map is known */
export const townRect = uniform(new THREE.Vector4(1, 1, 0, 0));
export function markTown() { const r = NIGHT.on && regionBy('pattaya'); if (r) townRect.value.set(r.x0, r.z0, r.x1, r.z1); }
export const inTown = (x, z) => { const r = townRect.value; return x > r.x && x < r.z && z > r.y && z < r.w; };
/** what of a dipped beam is taken away above the lamp, at a place: all of it inside the city, fading out over the first 80 m beyond */
let city = null; export const dipCut = (x, z) => { if (!NIGHT.on || !(city ||= regionBy('pattaya'))) return 0; return .88 * clamp(1 - Math.hypot(Math.max(city.x0 - x, x - city.x1, 0), Math.max(city.z0 - z, z - city.z1, 0)) / 80, 0, 1); };
/** street lamps (marked st): less than half as strong, and soft white instead of orange. Shop fronts and awnings keep their warm light */
/** site: the lamps of the station, the house and the dealer, which washed their walls flat. A warm shop front (spill) also lays a band of light along the pavement at its door */
export function relight(lamps) { for (const L of lamps) if (L.st) { L.p *= .36; L.c = [1, .9, .77]; } else if (L.site) L.p *= .62; else if (L.shop) { L.p *= 1.7; L.spill = L.c[0] > L.c[2]; } }
