// The new night look, brought to one city after another. The old light burnt white shirts and faces out and turned the whole road yellow: the street lamps were strong
// and orange, and dipped beams lit a shirt twenty metres off as they lit the tarmac. A city in LOOK has the new light and street detail; ?oldnight takes it all back
import * as THREE from 'three/webgpu'; import { step } from 'three/tsl';
import { regionBy } from './region.js'; import { clamp } from '../core/util.js'; import { uniform } from '../core/shared.js';
export const NIGHT = { on: !new URLSearchParams(globalThis.location?.search || '').has('oldnight') };
/** the cities that have it, and what is each one's own. lamp: the colour of its street lamps, power: how strong they are beside the old ones (main: on its main roads, when those are lit better
 *  than the rest), head: the colour of the glass under them, navy: how far the glow of the town in the sky is turned down (1: a deep blue night, as over the beach; 0: the warm haze of a great city), flood: its old monuments are floodlit */
export const LOOK = {
  pattaya: { lamp: [1, .9, .77], power: .36, head: '#fff0da', navy: 1 },
  bangkok: { lamp: [1, .83, .58], power: .52, main: .8, head: '#ffe6bd', navy: .25, flood: true }, // the capital is better lit than a beach town, under a warm haze; its monuments are floodlit
  siam: { lamp: [1, .91, .8], power: .55, main: .95, head: '#fff1dc', navy: .25 }, // the shopping district: newer, whiter lamps
  ayutthaya: { lamp: [1, .8, .54], power: .5, main: .72, head: '#ffe0a8', navy: .65, flood: true }, // a quiet old capital: low amber lamps, and its ruins under floodlights
  huahin: { lamp: [1, .86, .66], power: .44, main: .86, head: '#ffe9c6', navy: .85 }, // the old royal seaside town: warm lamps under a clear sea night
  kanchanaburi: { lamp: [1, .84, .6], power: .46, main: .84, head: '#ffe4b8', navy: .9 }, // a river town under the hills: warm lamps, a deep dark sky, the bridge lit up
  phitsanulok: { lamp: [1, .83, .57], power: .48, main: .84, head: '#ffe2ae', navy: .6, flood: true }, // a city of the lower north on the Nan: amber lamps, the golden prang of its great temple under floodlights
  chiangrai: { lamp: [1, .83, .58], power: .5, main: .95, head: '#ffe2ae', navy: .8, flood: true }, // the northern tip, a hill town under a cool clear sky: amber lamps, floodlights round the golden clock tower
  korat: { lamp: [1, .83, .57], power: .5, main: .95, head: '#ffe2ae', navy: .55, flood: true }, // the great city of the north-east: bright amber streets; Ya Mo and the Chumphon Gate under floodlights
  khonkaen: { lamp: [1, .86, .64], power: .5, main: .96, head: '#ffe6b8', navy: .55, flood: true }, // the busy centre of the north-east: clean bright streets, its dinosaur under floodlights
  udon: { lamp: [1, .84, .62], power: .5, main: .96, head: '#ffe4b0', navy: .55, flood: true }, // a trading town that stays up late: bright streets, its two roundabouts lit
  ubon: { lamp: [1, .82, .57], power: .5, main: .95, head: '#ffdfa6', navy: .65, flood: true }, // the city of the candle festival: warm gold light, the great candle lit
  surat: { lamp: [1, .83, .58], power: .5, main: .95, head: '#ffe0a8', navy: .65, flood: true }, // the river town of the pull-the-Buddha festival: warm light, its float and clock tower lit
  nakhonsi: { lamp: [1, .84, .59], power: .5, main: .95, head: '#ffe1a6', navy: .65, flood: true }, // the old city of the south: warm light, the great relic chedi floodlit from all four sides
  hatyai: { lamp: [1, .83, .6], power: .5, main: .96, head: '#ffe2ae', navy: .55, flood: true }, // the trading city of the far south that shops late: bright warm streets, lanterns over its old quarter
  phukettown: { lamp: [1, .8, .52], power: .5, main: .94, head: '#ffd89a', navy: .65, flood: true }, // the old town by night: amber lamps and lanterns on the Sino-Portuguese fronts, the clock tower lit
  patong: { lamp: [1, .88, .7], power: .46, main: .9, head: '#fff0d8', navy: 1 }, // the island's night-life beach: bright warm lamps along the sand, a deep blue sea night
  chiangmai: { lamp: [1, .84, .59], power: .5, main: .96, head: '#ffe3b0', navy: .65, flood: true }, // the capital of the north: warm lamps, the old moat city's gate and great chedi under floodlights
};
export const inLook = r => NIGHT.on && !!LOOK[r?.id];
let towns = [];
/** to be called once the map is known */
export function markTown() { towns = NIGHT.on ? Object.keys(LOOK).map(regionBy).filter(Boolean) : []; }
const gap = (r, x, z) => Math.hypot(Math.max(r.x0 - x, x - r.x1, 0), Math.max(r.z0 - z, z - r.z1, 0));
/** where the shaders are to use the new look: the two such cities nearest the camera (x0, z0, x1, z1). Cities stand hundreds of metres apart, so a third is never near enough to tell */
const rects = [uniform(new THREE.Vector4(1, 1, 0, 0)), uniform(new THREE.Vector4(1, 1, 0, 0))];
export function nearTowns(x, z) { let a = null, b = null, da = 1e9, db = 1e9; for (const r of towns) { const d = gap(r, x, z); if (d < da) { b = a; db = da; a = r; da = d; } else if (d < db) { b = r; db = d; } } [a, b].forEach((r, i) => r ? rects[i].value.set(r.x0, r.z0, r.x1, r.z1) : rects[i].value.set(1, 1, 0, 0)); }
const inRect = (r, x, z) => step(r.x, x).mul(step(x, r.z)).mul(step(r.y, z)).mul(step(z, r.w));
/** 1 inside one of those cities, 0 outside, for the shaders */
export const inTownNode = (x, z) => inRect(rects[0], x, z).max(inRect(rects[1], x, z));
const townAt = (x, z) => towns.find(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || null;
export const inTown = (x, z) => !!townAt(x, z);
export const navyAt = (x, z) => LOOK[townAt(x, z)?.id]?.navy || 0;
/** what of a dipped beam is taken away above the lamp, at a place: all of it inside such a city, fading out over the first 80 m beyond */
export const dipCut = (x, z) => { let d = 1e9; for (const r of towns) d = Math.min(d, gap(r, x, z)); return .88 * clamp(1 - d / 80, 0, 1); };
/** street lamps (marked st): weaker, and softer than the old orange. Shop fronts and awnings keep their warm light */
/** site: the lamps of the station, the house and the dealer, which washed their walls flat. A warm shop front (spill) also lays a band of light along the pavement at its door */
export function relight(lamps, id) { const { lamp, power, main = power } = LOOK[id]; for (const L of lamps) if (L.st) { L.p *= L.st > 1 ? main : power; L.c = lamp; } else if (L.site) L.p *= .62; else if (L.shop) { L.p *= 1.7; L.spill = L.c[0] > L.c[2]; } }
