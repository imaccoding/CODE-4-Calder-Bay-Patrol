// A sprung body on four wheels that each find their own ground: springs, dampers, anti-roll bars, links, tyres that give, bump stops.
// How far a car dives and leans at 1 g, how stiff it rides and how fast it settles is set per car in cars.js (su).
// Every height is the distance from where that part rests on flat ground at height 0. Local axes: x left, z forward;
// pitch > 0 is nose down, roll > 0 is left side up. The tyre model in vehicle.js takes its wheel loads from here.
import { clamp, damp } from '../core/util.js'; import { groundH } from '../world/layout.js';
const GR = 9.81, UP = .105, DOWN = .125, MAXA = .2; // travel up and down to the stops, most the body leans away from the ground
/** most of a hard corner or stop reaches the springs, but no more than a road tyre could really do: the easy tyres grip far beyond that */
const felt = a => 10.5 * Math.tanh(a / 10.5);
/** where along a tyre the ground is felt (parts of the radius) and how much higher the tread is there: a round tyre meets a kerb before its hub does */
const FEEL = [-.78, -.5, 0, .5, .78].map(f => [f, 1 - Math.sqrt(1 - f * f)]);
const hash = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
/** gentle unevenness, -1..1 */
const rough = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; };
export class Suspension {
  constructor() { this.b = this.vb = this.p = this.vp = this.r = this.vr = 0; this.W = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, g: 0, g1: 0, w: 0, v: 0, F: 0, F0: 1, soft: 0, y: 0, lock: 0 })); this.air = 0; this.thump = 0; this.rest = 0; }
  /** V: a Vehicle that knows its mass, wheelbase, track and size; wheels in the order front left, front right, rear left, rear right */
  fit(V) {
    const S = V.sp, m = S.m, mw = this.mw = m * .022, ms = this.ms = m - 4 * mw, [f, z, lean, dive] = S.su || [1.35, .64, 4, 1.8], w2 = (f * 6.2832) ** 2;
    this.m = m; this.h = S.h; this.Ip = ms * (.265 * V.len) ** 2; this.Ir = ms * .42 * Math.max(.6, V.tw * V.tw / .64); this.kt = m * 100; this.ct = 2 * .1 * Math.sqrt(this.kt * mw); this.kb = m * 85; this.cb = 2 * .6 * Math.sqrt(this.kb * ms / 4); this.R = V.wr;
    this.W.forEach((q, i) => { const front = i < 2; q.x = i & 1 ? -V.tw : V.tw; q.z = front ? V.a : -V.b; const mc = ms * (front ? V.b : V.a) / V.L / 2; q.S0 = mc * GR; q.F0 = q.S0 + mw * GR; q.k = mc * w2 * (front ? 1 : 1.12); q.c = 2 * z * Math.sqrt(q.k * mc); });
    /* the links carry part of the load straight to the wheels, springs and bars the rest: together they give the lean and the dive this car is known for */
    const W = this.W, sum = g => W.reduce((s, q) => s + g(q), 0), M = m * GR * S.h, need = (deg, own) => clamp(1 - own * deg / 57.3 / M, 0, .8), Kr = sum(q => q.k * q.x * q.x), Kp = sum(q => q.k * q.z * q.z); this.la = .25; const bar = Math.max(0, M * (1 - this.la) * 57.3 / lean - Kr); this.kr = bar / (7.2 * V.tw * V.tw); this.ld = need(dive, Kp);
    /* dampers are valved so that the body comes back once and stays there */ const extra = (K, I, own) => Math.max(0, 2 * Math.max(.62, z) * Math.sqrt(K * I) - own); this.cr = extra(Kr + bar, this.Ir, sum(q => q.c * q.x * q.x)) / (4 * V.tw * V.tw); this.cp = extra(Kp, this.Ip, sum(q => q.c * q.z * q.z)) / sum(q => q.z * q.z);
    this.tip = .78 * GR * V.tw / S.h; this.Nf = this.W[0].F0 * 2; this.Nr = this.W[2].F0 * 2; return this;
  }
  /** height of the ground under each tyre. A drop too deep to drive down (a canal wall) counts as the edge it starts from */
  feel(V, s, c) {
    const r = this.R, ref = groundH(V.x, V.z), low = ref - 1.1;
    for (const q of this.W) { const x = V.x + q.x * c + q.z * s, z = V.z - q.x * s + q.z * c; let g = -1e9; if (V.wild) { /* open ground is drawn in flat pieces 8 m wide: a wheel rolls over the folds between them */ const h = k => Math.max(low, groundH(x + s * k, z + c * k)); g = (h(-1.3) + h(1.3)) * .25 + h(0) * .5; } else for (const [f, d] of FEEL) { const h = groundH(x + s * f * r, z + c * f * r); if (h > low) g = Math.max(g, h - d * r); } if (g < low) g = ref - .1; q.g1 = q.g; q.g = g + (q.soft > .5 ? .02 * rough(x * .9, z * .9) : .003 * rough(x * .45, z * .45)); }
  }
  /** at rest on whatever is below */
  settle(V) { this.feel(V, V.s, V.c); const W = this.W, P = this.plane(V); this.b = P[0]; this.p = P[1]; this.r = P[2]; this.vb = this.vp = this.vr = this.air = this.thump = 0; for (const q of W) { q.g1 = q.g; q.w = P[0] - q.z * P[1] + q.x * P[2]; q.v = q.y = q.lock = 0; q.F = q.F0; } this.Nf = W[0].F0 * 2; this.Nr = W[2].F0 * 2; }
  /** height below the centre of mass, pitch and roll of the plane through the four hubs (or, k = 'g', the ground) */
  plane(V, k = 'g') { const [a, b, c, d] = this.W, f = (a[k] + b[k]) / 2, r = (c[k] + d[k]) / 2; return [(f * V.b + r * V.a) / V.L, (r - f) / V.L, (a[k] + c[k] - b[k] - d[k]) / (4 * V.tw)]; }
  /** share of the car's weight that is on the road: 0 in the air */
  get grip() { return clamp((this.Nf + this.Nr) / (this.m * GR), 0, 1); }
  step(dt, V, s, c) {
    this.feel(V, s, c); if (dt <= 0) return; const W = this.W, n = 2, h = dt / n, mw = this.mw, Mp = -this.m * felt(V.ax) * this.h, Mr = this.m * clamp(felt(V.ay), -this.tip, this.tip) * this.h, lp = this.ld * Mp / V.L / 2, lr = this.la * Mr / V.tw / 4; /* a tall car leans hard but keeps its wheels down: nobody rolls over in this game */
    for (let k = 0; k < n; k++) {
      let F = -this.ms * GR, P = Mp, R = Mr; const e = i => W[i].w - (this.b - W[i].z * this.p + W[i].x * this.r), sway = v => (W[0].v - W[1].v + W[2].v - W[3].v) / 2 - 2 * W[0].x * v, bar = [(e(0) - e(1)) * this.kr, (e(2) - e(3)) * this.kr * .8], dr = this.cr * clamp(sway(this.vr), -1.2, 1.2) * .5, nod = -this.vp - ((W[0].v + W[1].v) - (W[2].v + W[3].v)) / 2 / V.L;
      for (let i = 0; i < 4; i++) {
        const q = W[i], d = e(i), vd = q.v - (this.vb - q.z * this.vp + q.x * this.vr); let fs = Math.max(0, q.S0 + q.k * d + q.c * vd / (1 + Math.abs(vd) * .9) + (i & 1 ? -1 : 1) * (bar[i >> 1] + dr - lr) + (i < 2 ? lp : -lp) - this.cp * q.z * clamp(nod, -1, 1)); if (d > UP) fs = Math.max(0, fs + this.kb * (d - UP) + this.cb * vd); /* the stops soak a landing up instead of throwing the car back */ else if (d < -DOWN) fs += this.kb * (d + DOWN);
        const vg = clamp((q.g - q.g1) / dt, -6, 6); q.F = Math.max(0, q.F0 + this.kt * (q.g - q.w) + this.ct * (vg - q.v)); q.v += (q.F - fs - mw * GR) / mw * h; q.w += q.v * h; F += fs; P -= q.z * fs; R += q.x * fs;
      }
      this.vb += F / this.ms * h; this.vp += P / this.Ip * h; this.vr += R / this.Ir * h; this.b += this.vb * h; this.p += this.vp * h; this.r += this.vr * h;
    }
    // the body never turns over: past this lean it has met its stops
    const G = this.plane(V); for (const [a, v, g] of [['p', 'vp', G[1]], ['r', 'vr', G[2]]]) { const d = this[a] - g; if (Math.abs(d) > MAXA) { this[a] = g + Math.sign(d) * MAXA; if (this[v] * d > 0) this[v] = 0; } } if (this.b < G[0] - .22) { this.b = G[0] - .22; this.vb = Math.max(0, this.vb); }
    const f = W[0].F + W[1].F, r = W[2].F + W[3].F; this.Nf = damp(this.Nf, Math.min(f, W[0].F0 * 3.6), 45, dt); this.Nr = damp(this.Nr, Math.min(r, W[2].F0 * 3.6), 45, dt); this.rest -= dt;
    if (f + r < this.m * GR * .04) this.air += dt; else { let pk = 0; for (const q of W) pk = Math.max(pk, q.F / q.F0); if (pk > 2.1 && this.rest <= 0) { this.thump = Math.max(this.thump, clamp((pk - 2.1) / 4 + Math.min(this.air, .6), .05, 1)); this.rest = .16; } this.air = 0; }
  }
  /** a knock from another body: change of speed along the car, across it, and straight up */
  kick(u, v, up) { this.vp = clamp(this.vp - u * .055, -1.6, 1.6); this.vr = clamp(this.vr + v * .07, -1.6, 1.6); this.vb += Math.min(1.3, up); }
  /** the last hard bump, once */
  bump() { const k = this.thump; this.thump = 0; return k; }
}
