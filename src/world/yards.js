// Garden walls, railings, gates and planting along the plots of houses and flats, on the line where the footway ends
import { plant, TRUNK } from './plants.js'; import { RNG } from '../core/util.js'; import { C } from './geo.js'; import { CURB, strip } from './layout.js';
const hyp = Math.hypot, D = 2.58, STEP = 1.2, HOME = { house: 1, apt: 1, shack: 1, block: 1 };
const PLASTER = ['#e6e0d0', '#d9d0bb', '#ccd3cf', '#d6c6b0', '#c4b295', '#b6c4c6', '#dfcbba', '#a4b09d', '#ece9e0'], STEEL = ['#2b3a33', '#4a3326', '#c9ccca', '#34424e', '#1f2224', '#6b2a24'];
/** drawn only near the camera */
export const YARD = {
  /** upright bars between two posts; w: length, y0..y1 */
  rails(g, r, p) { const c = p.c, h = p.w / 2, n = Math.max(2, Math.round(p.w / .15)); for (const y of [p.y0 + .08, p.y1 - .12]) g.box('metal', -h, y, -.02, h, y + .04, .02, c, 'tns'); for (let i = 0; i < n; i++) { const x = -h + (i + .5) * p.w / n; g.box('metal', x - .009, p.y0, -.009, x + .009, p.y1, .009, c, 'nsew'); if (p.tip) g.box('metal', x - .016, p.y1, -.016, x + .016, p.y1 + .06, .016, '#b8973e', 'nsewt'); } },
  /** a sliding steel gate: bars above, sheet below */
  slide(g, r, p) { const c = p.c, h = p.w / 2, T = p.y1; g.box('metal', -h, .1, -.025, h, .16, .025, c); g.box('metal', -h, T - .05, -.025, h, T, .025, c); for (const s of [-1, 1]) g.box('metal', s * h - .03, .1, -.025, s * h + .03, T, .025, c); g.box('solid', -h, .16, -.008, h, T * .52, .008, c, 'ns'); g.box('metal', -h, T * .52, -.02, h, T * .52 + .04, .02, c); const n = Math.round(p.w / .16); for (let i = 1; i < n; i++) { const x = -h + i * p.w / n; g.box('metal', x - .009, T * .52, -.009, x + .009, T - .05, .009, c, 'nsew'); } for (const x of [-h + .4, h - .4]) g.cyl('metal', x, 0, .02, .1, .05, .05, '#333', 6); },
  /** letter box and house number on a gate post */
  plate(g, r) { g.box('solid', -.13, 1.02, 0, .13, 1.3, .12, r.pick(['#8a1f1f', '#7d8a90', '#2f4a3c'])); g.box('solid', -.11, 1.24, .12, .11, 1.27, .125, '#111', 's'); g.box('solid', -.09, 1.38, 0, .09, 1.5, .012, '#1d3f77', 's'); },
};
/** city: the Isle being built, after its furniture and places */
export function* yards(city) {
  const { r } = city, grid = new Map(), key = (x, z) => Math.floor(x / 8) * 65536 + Math.floor(z / 8), mark = (x, z, m) => { const k = key(x, z); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push([x, z, m]); };
  for (const p of city.pois) if (p.type !== 'junction') mark(p.x, p.z, p.type === 'lot' || p.type === 'plaza' ? 7 : p.type === 'shop' ? 3 : 2.6); for (const p of city.parked) if (p.lot) mark(p.x, p.z, 3.1); for (const t of city.trees) mark(t.x, t.z, .7); for (const s of city.cols) if (!s.box && s.r < 3) mark(s.x, s.z, s.r + .3); yield;
  const busy = (x, z) => { for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) for (const q of grid.get(key(x + a, z + b)) || []) if (hyp(q[0] - x, q[1] - z) < q[2]) return true; return false; }, rail = (x, z) => city.rl.has(Math.floor(x / 3) * 99991 + Math.floor(z / 3));
  const open = (x, z, m = .8) => r.road(x, z) > 2.25 && r.land(x, z) > .9 && r.drop(x, z) < .02 && !r.lot(x, z, 1.6) && !rail(x, z) && !city.at(x, z) && !city.at(x + m, z) && !city.at(x - m, z) && !city.at(x, z + m) && !city.at(x, z - m) && !city.kept(x, z, m) && !busy(x, z);
  const T = .075, doors = city.pois.filter(p => p.type === 'house' || p.type === 'apt'); let made = 0, n = 0;
  /** one straight piece from a to b */
  const piece = (a, b, S) => {
    const l = hyp(b[0] - a[0], b[1] - a[1]); if (l < .3) return; const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = -uz * T, nz = ux * T, g = city.ch((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).g, h = S.low || S.h, o = { lay: S.lay, wt: 0, seed: S.seed, fh: h, H: h, tint: S.tint }; g.at(0, 0, 0);
    g.wall(a[0] + nx, a[1] + nz, b[0] + nx, b[1] + nz, CURB, h, o); g.wall(b[0] - nx, b[1] - nz, a[0] - nx, a[1] - nz, CURB, h, o); const yaw = Math.atan2(-uz, ux), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; g.at(mx, mz, yaw, CURB); if (S.lay !== 11) g.box('solid', -l / 2, h, -T - .035, l / 2, h + .055, T + .035, S.cap, 'tns');
    const k = Math.max(1, Math.round(l / (S.low ? 2.4 : 3.2))); for (let i = 0; i <= k; i++) { const x = -l / 2 + i * l / k; if (S.lay === 11) g.box('solid', x - .04, 0, -T - .07, x + .04, h + .05, -T, '#6d5a45', 'nsewt'); else g.box('solid', x - .12, 0, -.12, x + .12, S.h + .1, .12, S.pier, 'nsewt'); }
    if (S.low) for (let i = 0; i < k; i++) { const x = -l / 2 + (i + .5) * l / k; city.prop('rails', mx + ux * x, mz + uz * x, yaw, { w: l / k - .24, y0: S.low + .06, y1: S.h, c: S.steel, tip: S.tip }); }
    city.solid({ box: 1, x: mx, z: mz, yaw: Math.atan2(ux, uz), hw: .11, hl: l / 2, h: S.h, yard: 1 }); made += l;
  };
  /** a run of points along the street, corners kept */
  const line = (Q, i0, i1, S) => { let i = i0; while (i < i1) { let j = Math.min(i1, i + 1); const a = Q[i]; while (j < i1) { const b = Q[j + 1], m = Q[(i + j + 1) >> 1], l = hyp(b.x - a.x, b.z - a.z), off = Math.abs((m.x - a.x) * (b.z - a.z) - (m.z - a.z) * (b.x - a.x)) / (l || 1); if (off > .06 || l > 26) break; j++; } piece([a.x, a.z], [Q[j].x, Q[j].z], S); i = j; } };
  for (const e of r.edges) {
    if (e.link || e.len < 16) continue; const s0 = e.t[0] + 2.5, s1 = e.len - e.t[1] - 2.5; if (s1 - s0 < 8) continue;
    for (const sd of [-1, 1]) {
      const Q = []; for (let s = s0; s < s1; s += STEP) {
        if (!(++n % 160)) yield; const L = strip(e.P, e.C, s, Math.min(e.len, s + .5)), p = L[0], q = L[1] || p, y = Math.atan2(q[0] - p[0], q[1] - p[1]), ox = Math.cos(y) * sd, oz = -Math.sin(y) * sd, x = p[0] + ox * (e.hw + D), z = p[1] + oz * (e.hw + D); let own = null;
        if (open(x, z) && r.road(x, z) < D + .5) for (const d of [1.6, 3.5, 6, 9, 12.5]) { for (const a of [0, -3.6, 3.6]) { const b = city.at(x + ox * d + oz * a, z + oz * d - ox * a); if (b) { own = b; break; } } if (own) break; } if (own && (!HOME[own.kind] || own.E.some(f => f.u && hyp(f.mx - x, f.mz - z) < f.l / 2 + 16))) own = null; Q.push({ x, z, ox, oz, own });
      }
      // shade along the open grass beside the larger streets
      { const R = new RNG(e.id * 97 + sd + 5); for (let i = 2 + R.int(0, 4); i < Q.length; i += R.int(6, 13)) { const q = Q[i], d = R.range(.6, e.rank > 1 ? 5.5 : 3), x = q.x + q.ox * d, z = q.z + q.oz * d; if (q.own || !open(x, z, 2.2) || r.green(x, z) < .3) continue; const k = R.chance(.07) ? 'bloom' : plant(R, 'street', city.zone), sc = R.range(.75, 1.2); city.trees.push({ p: k, x, z, y: CURB - .05, yaw: R.range(0, 6), s: sc }); if (TRUNK[k]) city.solid({ x, z, r: TRUNK[k] * sc, h: 6 }); mark(x, z, 4); } }
      for (let i = 0; i < Q.length;) {
        const b = Q[i].own; if (!b) { i++; continue; } let j = i; while (j + 1 < Q.length && Q[j + 1].own === b) j++; const len = (j - i) * STEP; if (len < 6) { i = j + 1; continue; }
        const R = new RNG(b.id * 613 + 29), k = R.weighted(b.kind === 'shack' ? [['zinc', 3], ['block', 2], ['', 3]] : b.kind === 'house' ? [['wall', 4], ['rail', 4.4], ['block', 1.2], ['', .9]] : [['rail', 3.4], ['wall', 2.4], ['', 2]]);
        if (k) {
          const tint = R.pick(PLASTER), c = C(k === 'block' ? '#8f8b82' : tint), S = { k, lay: k === 'zinc' ? 11 : k === 'block' ? 10 : R.pick([4, 5]), seed: R.next(), h: k === 'rail' ? R.range(1.45, 1.7) : k === 'zinc' ? 1.85 : R.range(1.5, 1.95), low: k === 'rail' ? R.range(.45, .8) : 0, tint: k === 'zinc' ? '#a9b0b2' : k === 'block' ? '#a8a398' : tint, cap: c.map(v => v * .78), pier: c.map(v => v * .86), steel: R.pick(STEEL), tip: R.chance(.35) };
          /* the way in: wide enough for a car where there is room, now and then left open */ const wide = len > 9.5, gw = wide ? 3 : 1, at = Math.min(j - gw - 1, Math.max(i + 1, Math.round(i + (j - i) * R.pick([.25, .7])))), a = Q[at], z = Q[at + gw]; line(Q, i, at, S); line(Q, at + gw, j, S);
          { const w = hyp(z.x - a.x, z.z - a.z), ux = (z.x - a.x) / w, uz = (z.z - a.z) / w, yaw = Math.atan2(-uz, ux), /* officers are called to some of these homes: their gates stand open */ call = doors.some(p => hyp(p.x - b.cx, p.z - b.cz) < 24), shut = R.chance(.55) && !call, off = shut ? 0 : w - .1, room = shut || at + gw * 2 < j, X = (a.x + z.x) / 2 + ux * off - a.ox * 0, Z = (a.z + z.z) / 2 + uz * off; const bx = a.ox * (shut ? 0 : .2), bz = a.oz * (shut ? 0 : .2); if (k !== 'zinc' && room) { city.prop('slide', X + bx, Z + bz, yaw, { w: w - (shut ? .26 : .1), y1: Math.min(S.h, 1.7), c: S.steel }); if (shut) city.solid({ box: 1, x: X, z: Z, yaw: Math.atan2(ux, uz), hw: .08, hl: w / 2, h: 1.6, yard: 1 }); }
            const f = Math.atan2(-a.ox, -a.oz); if (k !== 'zinc') city.prop('plate', a.x - a.ox * .12, a.z - a.oz * .12, f, { seed: b.id }); }
          /* side walls run back between the plots */ for (const [q, on] of [[Q[i], i === 0 || Q[i - 1].own !== b], [Q[j], 1]]) { if (!on) continue; let d = 0; while (d < 11 && open(q.x + q.ox * (d + 1), q.z + q.oz * (d + 1), .35)) d++; if (d > 2) piece([q.x + q.ox * .1, q.z + q.oz * .1], [q.x + q.ox * d, q.z + q.oz * d], { ...S, low: 0, h: S.low ? 1.5 : S.h, lay: S.low ? 10 : S.lay, tint: S.low ? '#a8a398' : S.tint }); }
          /* what grows behind */ const bloom = R.chance(.34), lush = R.range(.25, .9); for (let m = i + 1; m < j; m++) { const q = Q[m], big = R.range(1.25, 2.05), d = S.low ? Math.max(.85, big * .72) : big * .9 + .12, x = q.x + q.ox * d, w = q.z + q.oz * d; if (Math.abs(m - at - gw / 2) < gw / 2 + 1) continue; if (R.chance(lush) && !city.at(x, w)) city.trees.push({ p: bloom && R.chance(.8) ? 'bloom' : R.chance(.2) ? 'croton' : 'bush', x, z: w, y: CURB - .06, yaw: R.range(0, 6), s: big }); if (R.chance(.15)) { const t = R.range(1.9, 3.4), tx = q.x + q.ox * t, tz = q.z + q.oz * t; if (open(tx, tz, 1.2)) { const k = plant(R, 'yard', city.zone), sc = R.range(.55, .9); city.trees.push({ p: k, x: tx, z: tz, y: CURB - .05, yaw: R.range(0, 6), s: sc }); city.solid({ x: tx, z: tz, r: TRUNK[k] * sc, h: 6 }); mark(tx, tz, 2.5); } } }
        }
        i = j + 1;
      }
    }
  }
  city.yard = made; return made;
}
