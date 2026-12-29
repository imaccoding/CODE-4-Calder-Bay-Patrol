// Cars left at the kerb: rows of lawful ones where the paint allows it, single ones where it does not, and the room traffic must leave them
import { RNG, dist2 } from '../core/util.js'; import { CURB, lanePos, lanes } from './layout.js';
const W2 = 1.05, HL = { compact: 2.03, hatch: 2.19, sedan: 2.33, saloon: 2.33, suv: 2.53, pickup: 2.63, oldpickup: 2.43, minivan: 2.25, wagon: 2.28, coupe: 2.25 }; const MODEL = [['sedan', 4], ['saloon', 4], ['pickup', 6], ['oldpickup', 2.5], ['hatch', 2.5], ['compact', 5], ['suv', 3], ['minivan', 2.5], ['wagon', 2.5], ['coupe', .5]];
/** world point beside lane L: s along it, q metres toward the kerb from its centre */
export const beside = (L, s, q) => { const [x, z, y] = lanePos(L, s); return { x: x - Math.cos(y) * q * L.sd, z: z + Math.sin(y) * q * L.sd, yaw: y }; };
/** the furthest toward the kerb a body of half width hw can keep between s0 and s1; null: nothing in the way */
export const roomBy = (L, s0, s1, hw) => { let m = null; for (const k of L.pk || []) if (!k.off && k.s1 > s0 && k.s0 < s1 && (m == null || k.lo < m)) m = k.lo; return m == null ? null : m - hw - .38; };
export const rowsAt = (L, s0, s1) => !!L.pk?.some(k => !k.off && k.s1 > s0 && k.s0 < s1);
/** city: the Isle being built. Fills city.parked and city.hyd; every car carries kb: what the kerb is like where it stands */
export function* parkKerbs(city) {
  const { r } = city, R = new RNG([...r.id].reduce((a, c) => a * 33 + c.charCodeAt(0) | 0, 911) >>> 0); city.hyd = []; let n = 0, made = 0;
  const grid = new Map(), key = (x, z) => Math.floor(x / 8) * 65536 + Math.floor(z / 8); for (const s of city.cols) if (!s.box) { const k = key(s.x, s.z); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(s); } yield;
  const busy = (x, z, m) => { for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) for (const s of grid.get(key(x + a, z + b)) || []) if (Math.hypot(s.x - x, s.z - z) < s.r + m) return true; return false; };
  for (const e of r.edges) {
    if (!(++n % 12)) yield; if (e.link || e.way || e.ring || e.len < 34) continue; for (const L of e.lanes || []) {
      if (L.li !== L.n - 1 || L.n > 1 || L.len < 32) continue; const half = e.hw - L.off, wide = e.r ? e.hw > 4.15 : e.hw > 2.75, soi = !wide && e.r && e.hw > 2.7; if (!wide && !soi) continue; const major = e.rank >= 3;
      const J = L.to.arms?.length > 2, I = L.from.arms?.length > 2, row = [], paint = s => { const p = beside(L, s, half + .1); return city.paint(p.x, p.z); };
      const put = (s, kind) => {
        const model = R.weighted(MODEL), hl = HL[model], foot = kind === 'foot', q = foot ? soi ? half - .05 : half + .55 : half - W2 - R.range(.08, .22), p = beside(L, s, q), a = beside(L, s - hl, q), b = beside(L, s + hl, q); if (r.drop(p.x, p.z) > .02 || city.at(p.x, p.z)) return false;
        for (const c of [a, p, b]) { const o = beside(L, s, q + W2 - .1), x = c.x + (o.x - p.x), z = c.z + (o.z - p.z), d = r.road(x, z); if (foot ? d > 2.6 || r.land(x, z) < .5 || city.at(x, z) || city.kept(c.x, c.z, W2) || busy(c.x, c.z, W2 + .1) || r.lot(x, z, 1.5) : d > .45) return false; if (!foot && r.road(c.x - (o.x - p.x), c.z - (o.z - p.z)) > -.6) return false; }
        const wrong = kind === 'wrong', pk = { s0: s - hl - .5, s1: s + hl + .5, lo: q - W2 }, end = Math.min(I ? s : 99, J ? L.len - s : 99) - hl * .5; let hyd = null; for (const h of city.hyd) { const d = dist2(h.x, h.z, p.x, p.z) - hl * .8; if (d < 3.4) hyd = Math.max(.4, +d.toFixed(1)); }
        row.push(pk); city.parked.push({ x: p.x, z: p.z, y: foot ? soi ? CURB * .55 : CURB : .01, yaw: p.yaw + (wrong ? Math.PI : 0) + R.range(-.012, .012), model, L, pk, kb: { paint: paint(s), wrong, foot, hyd, end: Math.max(1, +end.toFixed(1)), kind } }); made++; return true;
      };
      let s = 14 + R.range(0, 16); const end = L.len - 14;
      // a hydrant now and then on the larger streets, with somebody in front of it every third time
      if (wide && e.rank > 1 && L.len > 60 && R.chance(.45)) { const h = R.range(24, L.len - 24), p = beside(L, h, half + .75); if (!busy(p.x, p.z, .4) && !city.at(p.x, p.z) && r.land(p.x, p.z) > .8 && r.road(p.x, p.z) > .3) { city.hyd.push({ x: p.x, z: p.z, y: CURB, yaw: p.yaw + Math.PI / 2 * L.sd }); city.solid({ x: p.x, z: p.z, r: .2, h: .8 }); if (R.chance(.36)) { const k = h + R.range(-1.2, 1.2); if (put(k, 'hyd')) s = Math.max(s, k + 7); } } }
      if (wide && e.rank > 1 && L.len > 50) { if (I && R.chance(.09)) put(R.range(6.2, 8.4), 'near'); if (J && R.chance(.09)) put(L.len - R.range(6.4, 8.6), 'near'); }
      while (s < end) {
        const free = q => q > 13 && q < end && !row.some(p => p.s0 < q + 3.3 && p.s1 > q - 3.3); if (soi) { if (R.chance(.16) && free(s)) put(s, 'foot'); s += R.range(26, 60); continue; }
        const p = paint(s); if (p) { if (free(s) && R.chance(major ? .13 : .2)) put(s, R.chance(.18) ? 'foot' : 'paint'); s += R.range(16, 34); continue; }
        // bare kerb: a row of cars, bumper to bumper, one of them perhaps facing the wrong way
        const k = R.weighted([[0, 3], [1, 3], [2, 3], [3, 3], [5, 2]]); let i = 0; for (; i < k && s < end; i++) { if (paint(s + 3)) break; if (free(s)) put(s, R.chance(.07) ? 'wrong' : 'ok'); s += R.range(5.9, 7.6); } s += R.range(9, 38);
      }
    }
  }
  return made;
}
/** the lanes learn what stands beside them while the city is there */
export const linkRows = I => { for (const p of I.parked) if (p.L) (p.L.pk ||= []).push(p.pk); for (const L of lanes) L.pk?.sort((a, b) => a.s0 - b.s0); };
export const dropRows = I => { const S = new Set(I.parked.filter(p => p.L).map(p => p.L)); for (const L of S) L.pk = null; };
/** take one car away for good, or for a while: picture, body and the room it needs */
export const lift = (p, on = true) => { p.off = on ? 1 : 0; if (p.st) p.st.off = p.off; if (p.pk) p.pk.off = p.off; };
