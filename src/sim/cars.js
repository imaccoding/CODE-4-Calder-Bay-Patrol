// What makes one car different from the next: engine, gearbox, driven wheels, steering, tyres and springs. vehicle.js drives with it, engine.worklet.js sounds like it
import { clamp, damp, lerp, smooth } from '../core/util.js';
/* m mass, kW at the wheels, F pull N, mu grip, vmax m/s, steer lock, h centre of mass, drag, off grip off the road
   en   engine: see ENGINES
   box  [gears, speed at the red line in first (m/s), seconds a change takes, how much pull is left meanwhile]; 0 gears: a belt (CVT)
   fd   share of the drive on the front wheels: 1 front, 0 rear
   hd   [steering speed, turn-in (tyre stiffness), front grip, rear grip, understeer with speed, stability control]: 1 = an ordinary saloon
   su   [ride Hz, damping (1 = no swing at all), roll in degrees at 1 g, dive in degrees at 1 g] */
const D = (m, kW, F, mu, vmax, steer, h, drag, off, en, box, fd, hd, su) => ({ m, kW, F, mu, vmax, steer, h, k: 1, drag, off, en, box, fd, hd, su });
export const SPEC = {
  //                 m     kW   F      mu    vmax steer h    drag off  engine      box                  fd    hd                               su
  police:         D(2180, 232, 12600, 1.0,  62, .6,  .66, .72, .8,  'v6',       [10, 13, .16, .82], .4,  [1.02, 1.05, 1, 1.03, .95, 1.1],  [1.55, .72, 3.6, 1.7]),
  police_pickup:  D(2180, 186, 13200, .97,  54, .6,  .74, .85, .86, 'd4tt',     [10, 10, .2, .78],  .35, [.88, .82, .98, 1.02, 1.25, 1.1], [1.6, .68, 4.6, 2.1]),
  police_suv:     D(2300, 228, 13900, .98,  59, .6,  .74, .85, .84, 'v8',       [8, 13, .2, .78],   .4,  [.92, .88, .98, 1.03, 1.15, 1.1], [1.5, .7, 4.4, 2]),
  police_highway: D(1690, 238, 11400, 1.04, 68, .6,  .54, .52, .7,  'i6hwy',    [8, 15, .13, .86],  .3,  [1.1, 1.15, 1.02, 1.03, .85, .95], [1.8, .75, 2.8, 1.35]),
  police_tour:    D(2050, 160, 11000, .95,  50, .62, .74, .8,  .72, 'd4van',    [6, 9.5, .26, .7],  1,   [.84, .78, .96, 1.05, 1.3, 1.15],  [1.35, .66, 5, 2.2]),
  police_sport:   D(1540, 335, 13400, 1.12, 80, .6,  .46, .44, .6,  'v8flat',   [7, 19, .07, .93],  .3,  [1.28, 1.4, 1.04, 1.02, .66, .75], [2.15, .82, 1.9, 1]),
  compact:        D(1040, 64,  5600,  .94,  43, .66, .52, .5,  .68, 'i3',       [0, 9, 0, 1],       1,   [1.12, .95, .97, 1.06, 1.05, 1.05], [1.5, .62, 4.4, 1.9]),
  hatch:          D(1220, 92,  7000,  .96,  50, .63, .52, .5,  .68, 'i3t',      [6, 12, .15, .82],  1,   [1.16, 1.12, 1, 1.03, .9, .92],    [1.7, .68, 3.4, 1.6]),
  sedan:          D(1480, 128, 8600,  .97,  56, .6,  .54, .52, .68, 'i4',       [8, 12.5, .19, .8], 1,   [1, 1, .99, 1.05, 1, 1],           [1.35, .64, 3.9, 1.7]),
  saloon:         D(1390, 112, 7900,  .96,  53, .61, .54, .52, .68, 'i4',       [6, 12, .2, .78],   1,   [1.04, 1, .98, 1.05, 1, 1],        [1.4, .64, 3.9, 1.7]),
  wagon:          D(1590, 135, 9000,  .96,  55, .6,  .56, .54, .7,  'i5',       [6, 13, .22, .76],  1,   [.96, .95, .98, 1.06, 1.08, 1.02], [1.4, .66, 4, 1.7]),
  coupe:          D(1500, 205, 10300, 1.04, 64, .6,  .5,  .48, .64, 'i6t',      [8, 14.5, .11, .88], 0,  [1.18, 1.25, 1.05, 1, .78, .72],   [1.85, .74, 2.6, 1.3]),
  minivan:        D(1980, 125, 9800,  .92,  48, .62, .72, .8,  .7,  'd4mpv',    [8, 10, .24, .74],  1,   [.85, .78, .96, 1.05, 1.28, 1.12], [1.3, .64, 5.2, 2.2]),
  pickup:         D(2050, 134, 11400, .93,  49, .6,  .76, .85, .84, 'd4t',      [6, 9.5, .25, .72], 0,   [.86, .78, .99, .99, 1.3, .95],    [1.6, .6, 5, 2.3]),
  oldpickup:      D(1640, 78,  8800,  .9,   41, .62, .72, .85, .82, 'd4old',    [5, 8.5, .32, .58], 0,   [.86, .74, .98, .99, 1.32, .95],   [1.75, .54, 5.2, 2.4]),
  suv:            D(2160, 172, 12400, .95,  54, .6,  .74, .82, .82, 'd4big',    [8, 11, .22, .76],  .4,  [.88, .82, .97, 1.04, 1.22, 1.08], [1.4, .66, 5, 2.1]),
  offroad:        D(1850, 158, 12600, .94,  45, .64, .8,  .95, .94, 'v6old',    [5, 10.5, .3, .66], .5,  [.8, .7, .97, 1.01, 1.35, .9],     [1.25, .58, 6, 2.6]),
  sport:          D(1410, 292, 12300, 1.12, 76, .6,  .45, .42, .58, 'v10',      [7, 20, .06, .94],  .25, [1.32, 1.45, 1.06, 1.02, .62, .68], [2.2, .84, 1.7, .95]),
  songthaew:      D(2100, 112, 10600, .9,   42, .62, .85, .95, .76, 'd4old',    [5, 8.5, .34, .55], 0,   [.78, .7, .98, 1, 1.4, .9],        [1.7, .55, 5.6, 2.4]),
  tuktuk:         D(520,  24,  3000,  .9,   24, .72, .5,  .6,  .62, 'two',      [4, 5.6, .24, .66], 0,   [1.25, .85, .94, 1.02, 1.1, .8],   [1.75, .8, 4.6, 1.5]),
  taxi:           D(1720, 122, 9000,  .95,  50, .62, .56, .58, .68, 'i4lpg',    [4, 14, .28, .68],  1,   [.94, .88, .98, 1.05, 1.12, .98],  [1.2, .5, 5, 2.2]),
  wave:           D(185,  8,   980,   .95,  31, .74, .5,  .34, .72, 'one',      [4, 6, .2, .55],    0,   [1.35, 1, 1, 1.05, .95, .9],       [1.9, .7, 3, 2.2]),
  scooter:        D(195,  9,   1020,  .95,  29, .74, .5,  .34, .62, 'one',      [0, 5, 0, 1],       0,   [1.35, 1, 1, 1.05, .95, .9],       [1.9, .7, 3, 2.2]),
  sportbike:      D(265,  92,  2250,  1.14, 78, .5,  .56, .26, .52, 'b4',       [6, 25, .06, .94],  0,   [1.4, 1.35, 1.04, 1.04, .7, .85],  [2.3, .8, 2, 2]),
  naked:          D(270,  66,  2100,  1.08, 62, .56, .56, .34, .6,  'twin',     [6, 20, .08, .9],   0,   [1.4, 1.25, 1.02, 1.04, .8, .85],  [2.1, .75, 2.4, 2]),
  cruiser:        D(360,  52,  2350,  .98,  50, .5,  .5,  .42, .58, 'vtwin',    [5, 15, .22, .7],   0,   [1, .9, .97, 1.05, 1.2, 1],        [1.5, .62, 3, 2.4]),
  adventure:      D(310,  62,  2300,  1.02, 57, .58, .62, .42, .92, 'twin',     [6, 17, .1, .88],   0,   [1.25, 1.1, 1, 1.04, .9, .9],      [1.5, .66, 3.4, 2.8]),
  van:            D(2550, 112, 11200, .9,   45, .62, .95, 1.05, .7, 'd4van',    [6, 9, .28, .68],   0,   [.78, .7, .97, 1.04, 1.4, 1.1],    [1.4, .6, 5.8, 2.6]),
  kei:            D(1080, 44,  5200,  .9,   34, .7,  .72, .72, .72, 'i3',       [5, 8, .26, .7],    0,   [1.05, .86, .96, 1.05, 1.15, .95], [1.75, .6, 5, 2.2]),
  cage:           D(2350, 128, 11600, .91,  44, .6,  .9,  .98, .8,  'd4t',      [6, 9, .28, .7],    0,   [.82, .72, .98, 1, 1.35, .95],     [1.6, .58, 5.6, 2.4]),
  postvan:        D(2250, 118, 10400, .9,   43, .62, .85, 1,   .72, 'd4post',   [6, 8.8, .28, .66], 0,   [.78, .72, .97, 1.03, 1.35, 1.05], [1.55, .6, 5.6, 2.4]),
};
const even = (n, b = i => 0) => Array.from({ length: n }, (_, i) => [i / n, b(i)]);
/* fire  when each cylinder fires (share of the cycle) and which exhaust it uses
   two   a two-stroke; idle, red rpm; rev how fast it spins up; tq [share of the power at low revs, revs (share of red) where it is all there]; lag seconds until a turbo pulls
   pipe  exhaust length m, open how little the silencer holds back, rasp grit under load, air intake roar, low weight of the lowest notes
   dies  diesel knock, turb turbo whistle, tick valve gear, rough how unlike the cylinders are, pop crackle when the throttle shuts, lv loudness dB, trim what brings every engine to the same level before that (measured) */
const E = o => ({ two: 0, rev: 11, tq: [.62, .62], lag: 0, pipe: 2.6, open: .35, rasp: .3, air: .3, low: 1, dies: 0, turb: 0, tick: .3, rough: .06, pop: 0, lv: 0, trim: 0, ...o });
export const ENGINES = {
  i3: E({ fire: even(3), idle: 820, red: 6200, rev: 10, pipe: 2.1, open: .28, rasp: .3, air: .35, rough: .13, tick: .35, lv: -1.5, trim: -3.4 }),
  i3t: E({ fire: even(3), idle: 850, red: 6500, rev: 13, tq: [.7, .42], lag: .28, pipe: 2.3, open: .46, rasp: .45, air: .5, rough: .1, turb: .3, pop: .25, trim: -4.6 }),
  i4: E({ fire: even(4), idle: 720, red: 6600, pipe: 2.7, open: .3, rasp: .25, air: .32, rough: .05, tick: .28, lv: -1, trim: 2 }),
  i4lpg: E({ fire: even(4), idle: 780, red: 5600, rev: 9, tq: [.6, .58], pipe: 3, open: .5, rasp: .5, air: .2, rough: .2, tick: .9, lv: .5, trim: -1.5 }),
  i5: E({ fire: even(5), idle: 740, red: 6500, pipe: 2.8, open: .42, rasp: .4, air: .4, rough: .09, tick: .3, trim: -2.1 }),
  i6t: E({ fire: even(6), idle: 700, red: 7000, rev: 15, tq: [.74, .4], lag: .22, pipe: 3.1, open: .56, rasp: .4, air: .55, rough: .04, turb: .35, pop: .6, lv: 1, trim: -1.9 }),
  i6hwy: E({ fire: even(6), idle: 660, red: 6500, rev: 12, tq: [.8, .36], lag: .26, pipe: 3.8, open: .42, rasp: .55, air: .7, low: 1.3, rough: .07, turb: .6, pop: .15, lv: .5, trim: -3.2 }),
  v6: E({ fire: even(6, i => i % 2), idle: 680, red: 6600, rev: 13, tq: [.64, .56], pipe: 2.9, open: .5, rasp: .42, air: .5, rough: .07, tick: .25, lv: .5, trim: -2.1 }),
  v6old: E({ fire: [[0, 0], [.125, 1], [.3333, 0], [.4583, 1], [.6667, 0], [.7917, 1]], idle: 700, red: 5400, rev: 8, tq: [.72, .45], pipe: 3.3, open: .6, rasp: .55, air: .45, low: 1.25, rough: .15, tick: .5, lv: 1, trim: -4.6 }),
  v8: E({ fire: even(8, i => [0, 1, 0, 0, 1, 0, 1, 1][i]), idle: 620, red: 6100, rev: 11, tq: [.72, .5], pipe: 3.4, open: .62, rasp: .5, air: .5, low: 1.4, rough: .09, pop: .35, lv: 1.5, trim: -3.8 }),
  v8flat: E({ fire: even(8, i => i % 2), idle: 900, red: 8300, rev: 24, tq: [.52, .74], pipe: 1.9, open: .82, rasp: .7, air: .8, low: .8, rough: .04, pop: 1, lv: 3, trim: -3.1 }),
  v10: E({ fire: [0, .125, .2, .325, .4, .525, .6, .725, .8, .925].map((t, i) => [t, i % 2]), idle: 950, red: 8700, rev: 26, tq: [.5, .76], pipe: 1.7, open: .86, rasp: .75, air: .9, low: .75, rough: .05, pop: .9, lv: 3, trim: -3.4 }),
  d4t: E({ fire: even(4), idle: 760, red: 4400, rev: 7, tq: [.72, .4], lag: .45, pipe: 3.6, open: .42, rasp: .35, air: .25, low: 1.2, dies: .75, turb: .55, tick: .5, rough: .08, lv: .5, trim: -3.6 }),
  d4tt: E({ fire: even(4), idle: 740, red: 4600, rev: 8, tq: [.78, .36], lag: .28, pipe: 3.4, open: .5, rasp: .4, air: .35, low: 1.2, dies: .6, turb: .8, tick: .4, rough: .06, lv: 1, trim: -2.8 }),
  d4big: E({ fire: even(4), idle: 680, red: 4300, rev: 6.5, tq: [.76, .38], lag: .38, pipe: 3.9, open: .4, rasp: .3, air: .3, low: 1.45, dies: .6, turb: .45, tick: .4, rough: .07, lv: .5, trim: -2.9 }),
  d4van: E({ fire: even(4), idle: 780, red: 4500, rev: 7.5, tq: [.74, .4], lag: .4, pipe: 3.2, open: .26, rasp: .25, air: .25, dies: .5, turb: .4, tick: .35, rough: .07, lv: -1, trim: -2.4 }),
  d4mpv: E({ fire: even(4), idle: 700, red: 4700, rev: 8.5, tq: [.76, .38], lag: .32, pipe: 2.5, open: .2, rasp: .15, air: .35, low: .85, dies: .32, turb: .22, tick: .2, rough: .04, lv: -2, trim: 2.6 }),
  d4post: E({ fire: even(4), idle: 800, red: 4300, rev: 7, tq: [.72, .42], lag: .5, pipe: 3, open: .4, rasp: .4, air: .25, low: 1.1, dies: .85, turb: .5, tick: .6, rough: .11, lv: .5, trim: -2.6 }),
  d4old: E({ fire: even(4), idle: 720, red: 4000, rev: 5, tq: [.7, .5], pipe: 2.4, open: .66, rasp: .6, air: .2, low: 1.1, dies: 1.1, tick: .9, rough: .2, lv: 1.5, trim: -0.6 }),
  two: E({ fire: even(2), two: 1, idle: 1150, red: 6200, rev: 12, tq: [.5, .7], pipe: 1.15, open: .8, rasp: .8, air: .5, low: .6, rough: .22, tick: .5, lv: 1, trim: -1.6 }),
  one: E({ fire: even(1), idle: 1500, red: 9000, rev: 12, pipe: .9, open: .55, rasp: .5, air: .3, low: .6, rough: .1, tick: .7, lv: -3, trim: -0.8 }),
  b4: E({ fire: even(4), idle: 1300, red: 13200, rev: 28, tq: [.46, .78], pipe: .85, open: .8, rasp: .6, air: .75, low: .6, rough: .04, pop: .7, tick: .4, lv: 1, trim: -2.6 }),
  twin: E({ fire: [[0, 0], [.375, 0]], idle: 1250, red: 9200, rev: 18, tq: [.62, .6], pipe: 1.1, open: .72, rasp: .6, air: .5, low: .9, rough: .1, pop: .4, tick: .45, lv: .5, trim: -2.2 }),
  vtwin: E({ fire: [[0, 0], [.4375, 1]], idle: 820, red: 5600, rev: 10, tq: [.82, .36], pipe: 1.5, open: .84, rasp: .75, air: .4, low: 1.5, rough: .16, pop: .5, tick: .6, lv: 2, trim: -3 }),
  d6: E({ fire: even(6), idle: 620, red: 2500, rev: 4, tq: [.8, .4], lag: .6, pipe: 4.6, open: .5, rasp: .45, air: .3, low: 1.6, dies: 1, turb: .8, tick: .6, rough: .09, lv: 3, trim: -4.3 }),
  d6bus: E({ fire: even(6), idle: 580, red: 2300, rev: 3.5, tq: [.8, .4], lag: .7, pipe: 5.4, open: .4, rasp: .35, air: .3, low: 1.8, dies: .8, turb: 1, tick: .4, rough: .07, lv: 3, trim: -5.2 }),
};
/** vehicles nobody drives but everybody hears: engine, gearbox, top speed */
const HEARD = { ambulance: ['d4van', [6, 9, .26, .7], 40], citybus: ['d6bus', [6, 5.5, .5, .5], 24], firetruck: ['d6', [6, 5.5, .45, .5], 28], garbage: ['d6', [6, 5, .5, .5], 24], schoolbus: ['d6bus', [6, 5.5, .5, .5], 24], roadservice: ['d4post', [6, 8, .3, .6], 36], towtruck: ['d6', [6, 6, .45, .5], 28], delivery: ['one', [4, 5, .2, .55], 25], sidecar: ['one', [4, 4.6, .25, .5], 17], police_moto: ['twin', [6, 17, .1, .88], 50], truck: ['d6', [6, 6, .4, .55], 25], box: ['d4t', [6, 9, .28, .7], 40] };
const heard = {}; for (const k in HEARD) { const [en, box, vmax] = HEARD[k]; heard[k] = { en, box, vmax }; }
/** what a vehicle sounds like and shifts like, whoever drives it */
export const runs = name => SPEC[name] || heard[name] || SPEC.sedan;
export const engineOf = S => ({ n: S.en, ...ENGINES[S.en] });
/** speed at the red line in every gear: wide steps low down, close ones at the top; the last gear is for cruising */
export const gears = S => { const [n, a] = S.box, z = S.vmax * (n > 7 ? 1.45 : n > 5 ? 1.25 : 1.08); return n ? Array.from({ length: n }, (_, i) => a * Math.pow(z / a, Math.pow(i / (n - 1), .92))) : [a, S.vmax * 1.5]; };
/** gearbox: picks a gear for the speed and the right foot, and turns the engine. o keeps gear, rpm, sg (time in this gear) and shiftT (time left of a change) */
export function turn(o, S, en, V, dt, v, thr, rev = false) {
  const n = S.box[0], red = en.red; o.sg = (o.sg || 0) + dt; const at = k => red * v / V[k - 1], slip = en.idle + thr * red * .3 * smooth(7, 0, v); let t;
  if (rev) { o.gear = 1; t = red * v / (V[0] * .9); }
  else if (!n) { /* a belt finds the revs first and lets the speed follow */ o.gear = 1; t = clamp(lerp(en.idle * 1.45, red * .93, Math.pow(thr, 1.25)), red * v / V[1], red * v / V[0]); }
  else {
    const up = lerp(en.idle * 2.35, red * .97, Math.pow(thr, 1.35)), dn = lerp(en.idle * 1.22, red * .46, Math.pow(thr, 1.6)), g0 = o.gear = Math.min(o.gear || 1, n); let g = g0;
    if (g < n && at(g) > up && at(g + 1) > dn * 1.06 && o.sg > .35) g++; else if (g > 1 && at(g) < dn && at(g - 1) < Math.min(red * .9, up * .96) && o.sg > .3) { g--; while (g > 1 && at(g) < dn * .8 && at(g - 1) < Math.min(red * .84, up * .9)) g--; }
    if (g !== g0) { o.shiftT = S.box[2]; o.sg = 0; o.gear = g; } t = at(g);
  }
  o.rpm = damp(o.rpm || en.idle, clamp(Math.max(t, slip), en.idle, red), !n && !rev ? 2.6 : o.shiftT > 0 ? 3.2 / Math.max(.06, S.box[2]) : en.rev * 1.5, dt);
}
