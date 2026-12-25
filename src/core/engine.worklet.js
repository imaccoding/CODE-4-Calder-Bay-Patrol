// An engine made of its parts: every cylinder lets its exhaust out and draws air in at its own moment of the cycle; pipe, silencer and block colour what is heard.
// Output 0 (left) is the tail pipe, output 1 (right) the engine bay. The description of the engine comes from ENGINES in sim/cars.js by message.
const T = 512, BLOW = new Float32Array(T + 1), HUMP = new Float32Array(T + 1), SUCK = new Float32Array(T + 1);
for (let i = 0; i <= T; i++) { const x = i / T; /* share of the cycle since the exhaust valve opened */ BLOW[i] = x < .2 ? (1 - Math.exp(-x * 260)) * Math.exp(-x * 42) : 0; HUMP[i] = x < .3 ? Math.sin(x / .3 * Math.PI) ** 2 : 0; SUCK[i] = x > .26 && x < .58 ? Math.sin((x - .26) / .32 * Math.PI) ** 2 : 0; }
/** a pipe: what goes in comes back from the open end, upside down and duller */
class Pipe { constructor(n) { this.b = new Float32Array(n); this.i = 0; this.z = 0; }
  tick(x, len, back, soft) { const n = this.b.length, r = this.i - len + n * 2, a = r | 0, f = r - a, y = this.b[a % n] * (1 - f) + this.b[(a + 1) % n] * f; this.z += (y - this.z) * soft; this.b[this.i] = x + this.z * back; this.i = (this.i + 1) % n; return y; } }
/** resonance (two poles), for metal that rings and air that booms */
class Ring { constructor() { this.a = this.b = 0; } set(f, d) { const r = Math.exp(-d / sampleRate); this.k = 2 * r * Math.cos(2 * Math.PI * f / sampleRate); this.r = r * r; this.g = (1 - r) * 2 * Math.sin(2 * Math.PI * f / sampleRate); } tick(x) { const y = x * this.g + this.k * this.a - this.r * this.b; this.b = this.a; this.a = y; return y; } }
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'load', 'vol'].map(name => ({ name, defaultValue: 0, minValue: 0, maxValue: 20000, automationRate: 'k-rate' })); }
  constructor() {
    super(); this.e = null; this.ph = 0; this.rpm = 0; this.load = 0; this.vol = 0; this.sh = 0; this.off = 0; this.wh = 0; this.dc = [0, 0, 0, 0]; this.lp = new Float32Array(12); this.seed = Math.random() * 2 ** 32 | 0; this.wob = 0; this.wt = 0; this.pop = 0; this.kn = 0; this.tk = 0; this.fade = 1;
    this.port.onmessage = ({ data }) => { this.next = data; };
  }
  /** a new car: fade out, change, fade in */
  take(e) {
    this.e = e; const n = e.fire.length, sr = sampleRate; this.n = n; this.o = Float32Array.from(e.fire, f => f[0]); this.bk = Uint8Array.from(e.fire, f => f[1]); this.banks = e.fire.some(f => f[1]) ? 2 : 1; this.x = new Float32Array(n); this.am = new Float32Array(n).fill(1); this.own = Float32Array.from(e.fire, (_, i) => 1 + Math.sin(i * 7.3 + n) * e.rough);
    const m = Math.ceil(sr * e.pipe * 2 / 380) + 8; this.p = [new Pipe(m), new Pipe(m)]; this.m1 = new Pipe(Math.ceil(sr * .012)); this.m2 = new Pipe(Math.ceil(sr * .012)); this.l1 = sr * (.0011 + e.pipe * .00042 + e.rough * .003); this.l2 = sr * (.0019 + e.pipe * .00061); this.in = new Ring(); this.in.set(150 - e.low * 32 + (e.two ? 160 : 0), 260); this.b1 = new Ring(); this.b2 = new Ring(); this.b3 = new Ring(); this.b1.set(e.dies ? 1150 + e.rough * 1500 : 1500, 900); this.b2.set(e.dies ? 2650 - e.low * 300 : 3100, 1300); this.b3.set(4700 - e.low * 500, 1500);
  }
  process(_, outs, P) {
    const A = outs[0][0], B = outs[0][1] || A, N = A.length; if (this.next && (!this.e || this.fade <= .001)) { this.take(this.next); this.next = null; } const e = this.e; if (!e || (P.vol[0] < 1e-4 && this.vol < 1e-4)) { this.fade = this.next ? 0 : this.fade; return true; }
    const sr = sampleRate, n = this.n, lp = this.lp, dc = this.dc; let rpm = this.rpm || P.rpm[0], load = this.load, vol = this.vol; const kr = (P.rpm[0] - rpm) / N, kl = (P.load[0] - load) / N, kv = (P.vol[0] - vol) / N; let s = this.seed;
    /* once a block: slow things */ this.wt -= N / sr; if (this.wt < 0) { this.wt = .06 + Math.random() * .16; this.wg = (Math.random() * 2 - 1) * e.rough; } this.wob += ((this.wg || 0) - this.wob) * .02; const red = e.red, R = Math.min(1.1, P.rpm[0] / red), idle = Math.max(0, 1 - (P.rpm[0] - e.idle) / (e.idle * 1.2)), Ld = P.load[0];
    const want = Ld * Math.min(1, R * 1.8); if (e.turb && this.sh > .45 && Ld < .1 && !(this.off > 0)) this.off = this.sh; this.sh += (want - this.sh) * (want > this.sh ? .008 / (.15 + e.lag) : .02); this.off *= Math.exp(-N / sr * 7);
    const c = 430 + Ld * 70, len = sr * 2 * e.pipe / c, back = -.62 + e.open * .14, soft = .16 + e.open * .3, fc = (260 + 3600 * e.open ** 1.6) * (.55 + Ld * .85) + P.rpm[0] * .22 * (e.open + .25), k1 = 1 - Math.exp(-2 * Math.PI * Math.min(9000, fc) / sr), kb = 1 - Math.exp(-2 * Math.PI * (70 + 30 * e.low) / sr), ka = 1 - Math.exp(-2 * Math.PI * (900 + 2600 * R) / sr), kh = 1 - Math.exp(-2 * Math.PI * 24 / sr);
    const drive = 1 + e.rasp * (1 + Ld * 3.2) * (.5 + R * .7), press = .16 + .84 * Ld ** .8, breath = .10 + .9 * Ld, rough = e.rough, pops = e.pop * (Ld < .08 && R > .42 ? .16 * (R - .3) : 0), knock = e.dies * (.55 + .45 * Ld) * (1 - R * .35), tick = e.tick * (.35 + R * .9), len2 = [len, len * 1.07], wst = (2400 + this.sh * 6800) / sr, wamp = e.turb * this.sh ** 2 * .035, noisy = .05 + e.open * .05;
    for (let i = 0; i < N; i++) {
      rpm += kr; load += kl; vol += kv; const inc = rpm * (1 + this.wob * .035 * (1 + idle * 2)) / (e.two ? 60 : 120) / sr; this.ph += inc; if (this.ph >= 1) this.ph -= 1; s = Math.imul(s ^ s >>> 15, 2246822519) + 374761393 | 0; const w = s / 2147483648; let e0 = 0, e1 = 0, suck = 0;
      for (let q = 0; q < n; q++) {
        let x = this.ph + this.o[q]; if (x >= 1) x -= 1; const px = this.x[q]; this.x[q] = x;
        if (x < px) { /* the valve opens: no two charges burn alike */ this.am[q] = (1 + (Math.random() * 2 - 1) * (.02 + rough * (.35 + idle * 1.9))) * (Math.random() < rough * .12 * idle ? .3 : 1); if (Math.random() < pops) this.pop = .8 + Math.random() * 1.6; this.tk = 1; }
        else if (px < .66 && x >= .66) this.kn = Math.max(this.kn, (.7 + Math.random() * .6) * this.am[q]);
        const u = x * T, a = u | 0, a1 = this.am[q] * this.own[q], p = (BLOW[a] * press * 1.5 + HUMP[a] * (.10 + .2 * press)) * a1; if (this.bk[q]) e1 += p; else e0 += p; suck += SUCK[a];
      }
      if (this.pop > .01) { /* fuel that burns in the pipe: a crack, not a thump */ const k = this.pop * w * 1.7; e0 += k; if (this.banks > 1) e1 += k * .5; this.pop *= .988; }
      /* gas rushing out hisses along with every pulse */ e0 += w * e0 * noisy * 2; let y = this.p[0].tick(e0, len2[0], back, soft); if (this.banks > 1) y += this.p[1].tick(e1 + w * e1 * noisy * 2, len2[1], back, soft); else y *= 1.15;
      /* silencer: two chambers, then the grit of a pipe driven hard */ y = y * .72 + this.m1.tick(y, this.l1, .16, .4) * .22 - this.m2.tick(y, this.l2, -.14, .4) * .24; dc[0] += (y - dc[0]) * kh; y -= dc[0]; y = Math.tanh(y * drive) / (.45 + drive * .55); lp[0] += (y - lp[0]) * k1; lp[1] += (lp[0] - lp[1]) * k1; lp[2] += (y - lp[2]) * kb; const tail = lp[1] + lp[2] * .7 * e.low + (y - lp[0]) * .10 * e.open;
      /* engine bay: air drawn in, valve gear, knock, turbo */ const air = suck * breath * e.air; lp[3] += (w * air - lp[3]) * ka; dc[1] += (air - dc[1]) * kh; const boom = this.in.tick((air - dc[1]) * 1.6); const kk = this.kn * w; this.kn *= .985; const tt = this.tk * w; this.tk *= .962; const block = this.b1.tick(kk * knock * 5) + this.b2.tick(kk * knock * 4.4 + tt * tick * .5) + this.b3.tick(tt * tick * 1.1 + kk * knock * .8);
      this.wh += wst; if (this.wh > 1) this.wh -= 1; const wh = Math.sin(this.wh * 6.2832) * wamp + w * this.off * e.turb * .16; const bay = boom * 1.5 + lp[3] * .42 + block + wh + lp[2] * .3 + lp[1] * .22;
      const g = vol * this.fade; A[i] = tail * g; B[i] = bay * g; if (this.next) this.fade = Math.max(0, this.fade - 40 / sr); else if (this.fade < 1) this.fade = Math.min(1, this.fade + 25 / sr);
    }
    this.seed = s; this.rpm = rpm; this.load = load; this.vol = vol; return true;
  }
}
registerProcessor('engine', Engine);
