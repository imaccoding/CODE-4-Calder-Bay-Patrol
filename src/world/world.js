// Assembles the country: open land, highways, and the cities that are built and taken away as the player travels
import * as THREE from 'three/webgpu';
import { buildSigns } from './signs.js'; import { buildMaterials } from './materials.js'; import { LampMapLight, DARK, LightPool } from './lights.js'; import { Scatter, defineProps } from './props.js'; import { parkedPools, PAINTS, CIV } from '../sim/carmesh.js'; import { loadLods } from '../core/assets.js'; import { groundH, regionAt, CURB } from './layout.js'; import { RNG } from '../core/util.js';
import { Pools, Pool } from './pool.js'; import { SHRUB } from './trees.js'; import { Grass } from './grass.js'; import { Meadow } from './meadow.js'; import { Collide } from '../sim/collision.js'; import { loadCountry, buildNetwork, regions, regionBy, linkOf } from './region.js'; import { Country, country } from './country.js'; import { Cities } from './thai.js'; import { Roadside } from './roadside.js'; import { thaiMats, thaiSigns } from './thaimat.js'; import { setHub, dropAt, drops, STATION } from './hub.js'; import { markTown, nearTowns, inLook } from './nightlook.js'; import { Contact } from './contact.js'; import { linkRows } from './kerbside.js';
const R = new RNG(4242);
export const pickPaint = (r = R) => r.weighted(PAINTS.map(p => [p[0], p[3]]));
export class World {
  /** post: the city the player serves in */
  async build(scene, onStep = () => {}, post = 'bangkok') {
    this.scene = scene; onStep('กางแผนที่ประเทศไทย'); const plan = loadCountry(); this.signTex = buildSigns(); this.M = await buildMaterials(this.signTex); await loadLods(); buildNetwork(await plan); markTown(); setHub(regionBy(post)); this.sign = thaiSigns(regions.map(r => ({ id: r.id, th: r.th, en: r.en, big: inLook(r) /* larger lettering on the police station */ }))); thaiMats(this.M, this.sign);
    const root = this.root = new THREE.Group(); scene.add(root); root.matrixWorldAutoUpdate = false; this.folk = new Map(); this.col = new Collide(); this.pools = new Pools(); this.scatter = new Scatter(scene); await defineProps(this.scatter, this.M, this.signTex); const P = this.scatter.P;
    this.trees = {}; for (const k in P) if (P[k].plant) this.trees[k] = this.pools.add(new Pool(scene, [], P[k](), {}, SHRUB.test(k) ? 1100 : 900)); this.flags = this.pools.add(new Pool(scene, [], P.thflag(), {}, 24)); this.hyd = this.pools.add(new Pool(scene, [], P.fire_hydrant(), {}, 40)); onStep('จอดรถตามถนน'); this.cars = await parkedPools([...CIV, 'wave', 'scooter', 'police', 'police_pickup', 'police_suv'], scene, this.pools);
    this.lampLight = new LampMapLight(...['w', 'h_'].map(k => Math.ceil(Math.max(...regions.map(r => r[k])) / 2))); scene.add(this.lampLight); this.pool = new LightPool(scene); this.contact = new Contact(scene, this); onStep('วางภูเขา ทุ่งนา และทะเล'); this.land = new Country(this); this.cities = this.thai = new Cities(this); this.roadside = new Roadside(this); onStep('ลาดทางหลวงทั่วประเทศ'); { let t = performance.now(); for (const _ of this.roadside.build()) if (performance.now() - t > 30) { await new Promise(f => setTimeout(f)); t = performance.now(); } } this.land.plant();
    this.grass = new Grass(scene, this.cities.slots.map(s => ({ in: (x, z) => !!s.isle?.done && s.isle.r.in(x, z), tex: () => s.map.value, mask: s.lawn, a: [.072, .112, .028], b: [.152, .154, .055], f: .12 })), (await import('../core/ctx.js')).G.q?.grass ?? 12000); this.meadow = new Meadow(this, scene, (await import('../core/ctx.js')).G.q?.grass ?? 12000); await this.arrive(STATION.x, STATION.z, onStep); return this;
  }
  /** have everything round a point ready: cities, land, trees */
  async arrive(x, z, onStep) { await this.cities.ensure(x, z, onStep); this.roadside.near(x, z); this.land.ground.update(x, z, 1, true); this.land.flora?.update(x, z, 1, true); this.pools.force(); this.lampLight.now = 1; }
  treeName(k, n) { return this.trees[k] ? k : this.trees[k + n % 2] ? k + n % 2 : this.trees[k + '0'] ? k + '0' : null; }
  /** hand the loose things of a finished city to the shared pools */
  furnish(I) {
    const id = I.r.id, by = {}; for (const t of I.trees) { const k = this.treeName(t.p, Math.abs(t.x * 13.7 + t.z * 7.1) | 0); if (k) (by[k] ||= []).push(t); } for (const k in by) this.trees[k].put(id, by[k]); for (const k of ['wave', 'scooter']) this.cars[k].put(id, I.bikes.filter(b => b.model === k)); this.flags.put(id, I.flags.map(f => ({ ...f }))); this.hyd.put(id, I.hyd); linkRows(I);
    const m = {}; for (const p of [...I.parked, ...I.patrol.map((p, i) => ({ ...p, dirt: .05, y: CURB + .012, model: ['police', 'police_pickup', 'police_suv'][(i * 7 + 1) % 5 % 3] }))]) { if (!this.cars[p.model]) continue; p.paint ??= pickPaint(); (m[p.model] ||= []).push(p); const s = this.cars[p.model].size; I.cols.push(p.st = this.col.addStatic({ box: 1, x: p.x, z: p.z, yaw: p.yaw, hw: s[0] / 2, hl: s[2] / 2, h: 1.5, car: p })); } for (const k in m) this.cars[k].put(id, m[k]);
  }
  /** nearest police post ('police') or hospital ('hospital') */
  get drops() { return drops(); }
  drop(k, x, z) { return dropAt(k, x, z); }
  /** what a foot or a tyre is on */
  surface(x, z) { const r = regionAt(x, z); if (r) { const d = r.road(x, z); return d < 0 ? 'road' : r.drop(x, z) > .05 ? 'sand' : r.lot(x, z) ? 'road' : d < 2.1 ? 'walk' : r.green(x, z) > .5 ? 'grass' : 'gravel'; } const l = linkOf(x, z); if (l) return (l.near(x, z)?.d ?? 99) < l.hw + l.sh ? 'road' : 'gravel'; const h = groundH(x, z); if (h > -.03 && h < .03) return 'road'; return country.coast(x, z) < 24 ? 'sand' : 'grass'; }
  onGrass(x, z) { const s = this.surface(x, z); return s === 'grass' || s === 'sand'; }
  update(dt, camera, simT, q) {
    nearTowns(camera.position.x, camera.position.z); this.land.update(camera, q); this.roadside.update(camera, q); this.cities.update(dt, camera, simT, q); this.pools.update(camera.position, camera.getWorldDirection(this._d ||= new THREE.Vector3()), q); this.grass.update(camera); this.meadow.update(camera); this.contact.update(dt, camera);
    const { x, z } = camera.position, d = m => Math.hypot(Math.max(m.x0 - x, x - m.x0 - m.w, 0), Math.max(m.z0 - z, z - m.z0 - m.h, 0)), L = this.lampLight; let a = null, b = null; for (const s of this.cities.isles) { const m = s.done && s.map; if (!m) continue; m.d = d(m) - (m === L.m0 || m === L.m1 ? 12 : 0); if (!a || m.d < a.d) { b = a; a = m; } else if (!b || m.d < b.d) b = m; } a ||= DARK; b ||= DARK; if (L.m0 === b && b !== DARK || L.m1 === a && a !== DARK) [a, b] = [b, a]; L.show(0, a); L.show(1, b); L.update(dt);
  }
}
