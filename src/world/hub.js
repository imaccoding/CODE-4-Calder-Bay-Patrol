// Places the game refers to: points of interest, and the police lots of the city the player is posted to
import { regions, nearRegion } from './region.js'; import { nearestSeg } from './layout.js'; import { G } from '../core/ctx.js';
/** where calls can happen; { type, x, z, yaw, name, addr, rg }. A city adds its own when it is built and takes them away again */
export const pois = [];
export const STATION = {}, HOME = {}, HOSPITAL = {}, DEALER = {}, hub = { r: null };
/** where the player is on the map. Rooms are built far away from their building, so indoors it is the building that counts */
export const here = () => { const p = G.player; if (G.place === 'world') return p; const o = G.place === 'home' ? HOME : STATION; return { x: o.x, z: o.z, cy: p.cy, car: null }; };
const LAY = {
  station: q => { const P = p(q), st = []; for (let i = 0; i < 12; i++) st.push(P(-19.4 + i * 2.95, -23.2, 0)); for (let i = 0; i < 8; i++) st.push(P(-20.4 + i * 2.95, -9.3, Math.PI)); return { door: P(0, -26.6, 0), back: P(0, -26.9, 0), stalls: st, exit: P(14.2, 1, 0), gate: P(14.2, -6, 0), lot: P(0, -16, 0) }; },
  home: q => { const P = p(q); return { door: P(-3.6, -11.2, 0), bays: [P(4.4, -13.6, 0), P(7.7, -13.6, 0), P(4.4, -7.2, 0), P(7.7, -7.2, 0)], exit: P(6, 1, 0), lot: P(0, -8, 0) }; },
  dealer: q => { const P = p(q), show = []; for (let i = 0; i < 6; i++) show.push(P(-16.4 + i * 4.5, -11.4, .5)); for (let i = 0; i < 4; i++) show.push(P(-14 + i * 5.4, -20.6, .35)); return { door: P(4, -14.4, 0), show, pick: P(15.4, -6, 0), exit: P(15.4, 1, 0), lot: P(0, -8, 0) }; },
};
function p(q) { return (x, z, yaw = 0) => ({ x: q.x + x * q.c + z * q.s, z: q.z - x * q.s + z * q.c, yaw: q.yaw + yaw }); }
/** places inside one of a city's lots, worked out from the map alone, so they are known before the city is built */
export const place = (r, k) => (r['$' + k] ||= r.sites[k] ? { ...LAY[k](r.sites[k]), x: r.sites[k].x, z: r.sites[k].z, site: r.sites[k], r } : null);
export const hospitalOf = r => { const h = drops().find(q => q.k === 'hospital' && q.r === r); return { x: h.x, z: h.z, th: h.th }; };
/** the player is posted to this city from now on */
export function setHub(r) { r ||= regions[0]; hub.r = r; for (const [o, k] of [[STATION, 'station'], [HOME, 'home'], [DEALER, 'dealer']]) { for (const q in o) delete o[q]; Object.assign(o, place(r, k)); } Object.assign(HOSPITAL, hospitalOf(r)); return r; }
/** where prisoners and patients are handed over, worked out from the map: every police station and hospital of every city */
let dr = null; export const drops = () => dr ||= regions.flatMap(r => { const L = []; const st = place(r, 'station'); if (st) L.push({ r, k: 'police', x: st.gate.x, z: st.gate.z, main: 1 }); for (const p of r.places) { if (p.k !== 'police' && p.k !== 'hospital') continue; const o = nearestSeg(p.x, p.z); if (!o || L.some(q => q.k === p.k && Math.hypot(q.x - o.x, q.z - o.z) < 140)) continue; L.push({ r, k: p.k, x: o.x, z: o.z, n: p.n }); } if (!L.some(q => q.k === 'hospital')) { const o = nearestSeg(r.cx, r.cz); L.push({ r, k: 'hospital', x: o.x, z: o.z }); } for (const q of L) q.th = q.main ? 'สถานีตำรวจ' + r.th : q.n && /[ก-๙]/.test(q.n) ? q.n : (q.k === 'police' ? 'ป้อมตำรวจ' : 'โรงพยาบาล') + r.th; return L; });
export const dropAt = (k, x, z) => { let b = null, bd = 1e9; for (const q of drops()) if (q.k === k) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b; };
export const dealers = () => regions.map(r => place(r, 'dealer')).filter(Boolean);
export const nearDealer = (x, z) => { let b = null, bd = 1e9; for (const d of dealers()) { const e = Math.hypot(d.x - x, d.z - z); if (e < bd) { bd = e; b = d; } } return b && { ...b, d: bd }; };
/** the nearest police station counts for handing over prisoners */
export const nearStation = (x, z) => place(nearRegion(x, z), 'station');
