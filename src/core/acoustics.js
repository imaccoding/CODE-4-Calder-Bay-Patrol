// What a place does to sound: probes the walls around the listener and turns them into reverb, muffling and vocal effort
import { G } from './ctx.js'; import { clamp, smooth, damp } from './util.js';
/** impulse responses. sec: length, lo/hi: decay rate of the low and high end (1/s), pre: gap before the tail, er: [time, level] first reflections, e: energy of the whole response */
export const SPACE = {
  room: { sec: .5, lo: 13, hi: 24, pre: .004, e: .20, er: [[.006, .5], [.011, .42], [.017, .33], [.026, .22]] }, // furnished flat, office with ceiling tiles
  hall: { sec: 1.15, lo: 5.6, hi: 10, pre: .012, e: .26, er: [[.014, .45], [.023, .4], [.037, .3], [.052, .25], [.071, .18]] }, // lobby, garage, long corridor
  cell: { sec: .95, lo: 7, hi: 8.5, pre: .003, e: .36, er: [[.005, .6], [.0085, .55], [.0125, .5], [.0172, .45], [.0216, .4], [.031, .3]] }, // bare concrete and steel
  street: { sec: 1.5, lo: 4, hi: 7.5, pre: .035, e: .10, er: [[.058, .36], [.094, .27], [.149, .2], [.233, .13], [.33, .09]] }, // slaps off the facades
  alley: { sec: 1.05, lo: 6, hi: 9, pre: .008, e: .22, er: [[.013, .5], [.027, .42], [.041, .34], [.055, .27], [.07, .21], [.084, .16]] }, // flutter between two close walls
  car: { sec: .13, lo: 48, hi: 85, pre: .001, e: .10, er: [[.0028, .5], [.0046, .4], [.0067, .3]] },
};
export function impulse(ac, kind) {
  const S = SPACE[kind], sr = ac.sampleRate, n = Math.floor(sr * S.sec), b = ac.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = Math.random() * 2 - 1; lp += (w - lp) * .16; const on = smooth(S.pre, S.pre * 2.6 + .004, t); d[i] = (lp * 2.1 * Math.exp(-t * S.lo) + (w - lp) * .55 * Math.exp(-t * S.hi)) * on; }
    for (const [t, a] of S.er) { const i = Math.floor((t * (1 + c * .045) + c * .0004) * sr); for (let k = 0; k < 30 && i + k < n; k++) d[i + k] += a * 2.4 * (c && k % 2 ? -1 : 1) * Math.exp(-k / 5) * (k % 3 ? .4 : 1); }
    let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; const k = Math.sqrt(S.e / e) * Math.sqrt(sr / 48000); for (let i = 0; i < n; i++) d[i] *= k; }
  return b;
}
const RAYS = Array.from({ length: 12 }, (_, i) => [Math.sin(i / 12 * 6.2832 + .13), Math.cos(i / 12 * 6.2832 + .13)]);
export const env = {
  w: { room: 0, hall: 0, cell: 0, street: 0, alley: 0, car: 0 }, near: 40, encl: 0, noise: 0, name: 'open', t: 0,
  /** look around every third of a second */
  probe(dt) {
    if ((this.t -= dt) > 0) return this; this.t = .33; const c = G.cam?.position, col = G.world?.col; if (!c || !col) return this; const p = G.player, car = p?.car, T = { room: 0, hall: 0, cell: 0, street: 0, alley: 0, car: 0 }; const ind = G.sky?.indoor; const x = car ? c.x : p.x, z = car ? c.z : p.z; const D = [], R = ind ? 14 : 45;
    for (const [s, k] of RAYS) { const h = col.ray(x, z, x + s * R, z + k * R, ind ? 2 : 3.2); D.push(h ? h.t * R : R); } const encl = D.filter(d => d < R * .99).length / 12, mean = D.reduce((a, b) => a + b, 0) / 12, two = Math.min(...[0, 1, 2, 3, 4, 5].map(i => D[i] + D[i + 6])); this.near = Math.min(...D); this.encl = encl; this.two = two;
    if (ind) { const hard = G.floor === 'tile' || G.floor === 'walk', big = smooth(3.4, 7.5, mean), tight = 1 - smooth(2.2, 3.4, mean); if (G.place === 'station') { T.cell = hard ? tight * .85 : 0; T.hall = big * (hard ? .9 : .55); T.room = clamp(1 - T.cell - T.hall, 0, 1); } else { T.room = .9; T.hall = big * .15; } this.name = T.cell > .5 ? 'cell' : T.hall > .5 ? 'hall' : 'room'; }
    else if (car) { T.car = p.carView ? 1 : .35; T.street = p.carView ? 0 : encl * .25; this.name = 'car'; }
    else { const narrow = (1 - smooth(8, 15, two)) * smooth(.3, .6, encl); T.alley = narrow; T.street = (1 - narrow) * smooth(.15, .75, encl); this.name = narrow > .5 ? 'alley' : T.street > .35 ? 'street' : 'open'; }
    this.goal = T; return this;
  },
  update(dt) { this.probe(dt); if (this.goal) for (const k in this.w) this.w[k] = damp(this.w[k], this.goal[k], 4, dt); return this; },
  /** how much of the direct sound from (x,z) is lost on the way: 0 clear .. 1 behind a building */
  block(x, z) { const p = G.player, col = G.world?.col; if (!p || !col) return 0; const c = G.cam.position, ax = p.car ? c.x : p.x, az = p.car ? c.z : p.z, d = Math.hypot(x - ax, z - az); if (d < 1.2) return 0; const k = 1 - .5 / d, h = col.ray(ax, az, ax + (x - ax) * k, az + (z - az) * k, 1.9, s => !s.car && !(s.r < .5)); return h ? 1 : 0; },
};
/** surface under a foot, finer than "road or pavement" */
export const wetness = () => G.sky?.indoor ? 0 : G.sky?.weather.wet || 0;
