// Assembles the country: open land, highways, and the cities that are built and taken away as the player travels
import * as THREE from 'three/webgpu';
import { buildSigns } from './signs.js'; import { buildMaterials } from './materials.js'; import { LampMapLight, DARK, LightPool } from './lights.js'; import { Scatter, defineProps } from './props.js'; import { parkedPools, PAINTS, CIV } from '../sim/carmesh.js'; import { loadLods } from '../core/assets.js'; import { groundH, regionAt, CURB } from './layout.js'; import { RNG } from '../core/util.js';
import { Pools, Pool } from './pool.js'; import { Grass } from './grass.js'; import { Collide } from '../sim/collision.js'; import { loadCountry, buildNetwork, regions, regionBy, linkOf } from './region.js'; import { Country, country } from './country.js'; import { Cities } from './thai.js'; import { Roadside } from './roadside.js'; import { thaiMats, thaiSigns } from './thaimat.js'; import { bikeMats, parkedBike } from './bike.js'; import { setHub, dropAt, drops, STATION } from './hub.js'; import { linkRows } from './kerbside.js';
const R = new RNG(4242);
export const pickPaint = (r = R) => r.weighted(PAINTS.map(p => [p[0], p[3]]));
const SZ = { compact: [1.7, 3.6], coupe: [1.95, 4.7], hatch: [1.8, 4.4], minivan: [1.95, 5.1], offroad: [2, 4.4], pickup: [2.1, 5.8], sedan: [1.95, 4.85], sport: [1.85, 4.35], suv: [2.1, 5.1], wagon: [1.95, 4.9], police: [2, 5.1], police_pickup: [2.1, 5.8], police_suv: [2.1, 5.1] };
export class World {
  /** post: the city the player serves in */
  async build(scene, onStep = () => {}, post = 'bangkok') {
    this.scene = scene; onStep('กางแผนที่ประเทศไทย'); const plan = loadCountry(); this.signTex = buildSigns(); this.M = await buildMaterials(this.signTex); await loadLods(); buildNetwork(await plan); setHub(regionBy(post)); this.sign = thaiSigns(regions.map(r => ({ id: r.id, th: r.th, en: r.en }))); thaiMats(this.M, this.sign); bikeMats(this.M);
    const root = this.root = new THREE.Group(); scene.add(root); root.matrixWorldAutoUpdate = false; this.folk = new Map(); this.col = new Collide(); this.pools = new Pools(); this.scatter = new Scatter(scene); await defineProps(this.scatter, this.M, this.signTex); const P = this.scatter.P;
    this.trees = {}; for (const k in P) if (/^(palm|oak|ash|pine|bush|bloom)\d?$/.test(k)) this.trees[k] = this.pools.add(new Pool(scene, [], P[k](), {}, /bush|bloom/.test(k) ? 1100 : 1500)); this.bikes = this.pools.add(new Pool(scene, [], parkedBike(this.M), { iC: [3, b => b.c] }, 700)); this.flags = this.pools.add(new Pool(scene, [], P.thflag(), {}, 24)); this.hyd = this.pools.add(new Pool(scene, [], P.fire_hydrant(), {}, 40)); onStep('จอดรถตามถนน'); this.cars = await parkedPools([...CIV, 'police', 'police_pickup', 'police_suv'], scene, this.pools);
    this.lampLight = new LampMapLight(...['w', 'h_'].map(k => Math.ceil(Math.max(...regions.map(r => r[k])) / 2))); scene.add(this.lampLight); this.pool = new LightPool(scene); onStep('วางภูเขา ทุ่งนา และทะเล'); this.land = new Country(this); this.cities = this.thai = new Cities(this); this.roadside = new Roadside(this); onStep('ลาดทางหลวงทั่วประเทศ'); { let t = performance.now(); for (const _ of this.roadside.build()) if (performance.now() - t > 30) { await new Promise(f => setTimeout(f)); t = performance.now(); } } this.land.plant();
    this.grass = new Grass(scene, this.cities.slots.map(s => ({ in: (x, z) => !!s.isle?.done && s.isle.r.in(x, z), mask: s.lawn, a: [.082, .107, .032], b: [.182, .168, .07], f: .12 })), (await import('../core/ctx.js')).G.q?.grass ?? 12000); await this.arrive(STATION.x, STATION.z, onStep); return this;
  }
  /** have everything round a point ready: cities, land, trees */
  async arrive(x, z, onStep) { await this.cities.ensure(x, z, onStep); this.roadside.near(x, z); this.land.ground.update(x, z, 1, true); this.land.flora?.update(x, z, 1, true); this.pools.force(); this.lampLight.now = 1; }
  treeName(k, n) { return this.trees[k] ? k : this.trees[k + n % 2] ? k + n % 2 : this.trees[k + '0'] ? k + '0' : null; }
  /** hand the loose things of a finished city to the shared pools */
  furnish(I) {
    const id = I.r.id, by = {}; for (const t of I.trees) { const k = this.treeName(t.p, Math.abs(t.x * 13.7 + t.z * 7.1) | 0); if (k) (by[k] ||= []).push(t); } for (const k in by) this.trees[k].put(id, by[k]); this.bikes.put(id, I.bikes); this.flags.put(id, I.flags.map(f => ({ ...f }))); this.hyd.put(id, I.hyd); linkRows(I);
    const m = {}; for (const p of [...I.parked, ...I.patrol.map((p, i) => ({ ...p, dirt: .05, y: CURB + .012, model: ['police', 'police_pickup', 'police_suv'][(i * 7 + 1) % 5 % 3] }))]) { if (!this.cars[p.model]) continue; p.paint ??= pickPaint(); (m[p.model] ||= []).push(p); const s = SZ[p.model]; I.cols.push(p.st = this.col.addStatic({ box: 1, x: p.x, z: p.z, yaw: p.yaw, hw: s[0] / 2, hl: s[1] / 2, h: 1.5, car: p })); } for (const k in m) this.cars[k].put(id, m[k]);
  }
  /** nearest police post ('police') or hospital ('hospital') */
  get drops() { return drops(); }
  drop(k, x, z) { return dropAt(k, x, z); }
  /** what a foot or a tyre is on */
  surface(x, z) { const r = regionAt(x, z); if (r) { const d = r.road(x, z); return d < 0 ? 'road' : r.drop(x, z) > .05 ? 'sand' : r.lot(x, z) ? 'road' : d < 2.1 ? 'walk' : r.green(x, z) > .5 ? 'grass' : 'gravel'; } const l = linkOf(x, z); if (l) return (l.near(x, z)?.d ?? 99) < l.hw + l.sh ? 'road' : 'gravel'; const h = groundH(x, z); if (h > -.03 && h < .03) return 'road'; return country.coast(x, z) < 24 ? 'sand' : 'grass'; }
  onGrass(x, z) { const s = this.surface(x, z); return s === 'grass' || s === 'sand'; }
  update(dt, camera, simT, q) {
    this.land.update(camera, q); this.roadside.update(camera, q); this.cities.update(dt, camera, simT, q); this.pools.update(camera.position, camera.getWorldDirection(this._d ||= new THREE.Vector3()), q); this.grass.update(camera);
    const { x, z } = camera.position, d = m => Math.hypot(Math.max(m.x0 - x, x - m.x0 - m.w, 0), Math.max(m.z0 - z, z - m.z0 - m.h, 0)), L = this.lampLight; let a = null, b = null; for (const s of this.cities.isles) { const m = s.done && s.map; if (!m) continue; m.d = d(m) - (m === L.m0 || m === L.m1 ? 12 : 0); if (!a || m.d < a.d) { b = a; a = m; } else if (!b || m.d < b.d) b = m; } a ||= DARK; b ||= DARK; if (L.m0 === b && b !== DARK || L.m1 === a && a !== DARK) [a, b] = [b, a]; L.show(0, a); L.show(1, b); L.update(dt);
  }
}
