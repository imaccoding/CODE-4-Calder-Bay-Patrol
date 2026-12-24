// Drivable car: planar rigid body, slip-angle tyres with load transfer, automatic gearbox, sprung body
import { clamp, damp, lerp, smooth, wrapPi } from '../core/util.js'; import { G } from '../core/ctx.js'; import { groundH } from '../world/layout.js'; import { obb } from './collision.js';
export const SPEC = { // m, wheelbase split, half track, cg height, wheel kW, grip, max steer
  police: { m: 2180, kW: 232, F: 12600, mu: 1.0, vmax: 62, steer: .6, h: .66, k: 1, drag: .72 }, sedan: { m: 1560, kW: 140, F: 8200, mu: .95, vmax: 56, steer: .6, h: .54, k: 1, drag: .55 },
};
const RAT = [4.7, 2.99, 2.15, 1.77, 1.52, 1.28, 1, .85, .69, .64], FD = 3.31;
export class Vehicle {
  constructor(mesh, spec = SPEC.police) {
    this.mesh = mesh; this.sp = spec; const h = mesh.h, W = h.wheels; const zf = Math.max(...W.map(w => w[2])), zr = Math.min(...W.map(w => w[2])); this.a = zf; this.b = -zr; this.L = zf - zr; this.tw = Math.abs(W[0][0]); this.wr = h.wr; this.len = h.size[2]; this.hl = this.len / 2; this.hw = Math.min(h.size[0] / 2, 1.02); this.I = spec.m * (this.len * this.len + 4) / 12 * 1.05;
    Object.assign(this, { x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, w: 0, st: 0, spd: 0, v: 0, rpm: 700, gear: 1, load: 0, slip: 0, pitch: 0, pv: 0, roll: 0, rv: 0, ax: 0, ay: 0, engine: false, siren: 0, beacon: 0, horn: 0, head: 0, dmg: 0, odo: 0, shiftT: 0, brake: 0, rev: false, ind: 0, gy: 0, sx: 0, sz: 0, bt: 0, flat: false, player: true });
  }
  place(x, z, yaw) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, w: 0, st: 0, spd: 0, v: 0 }); this.y = this.gy = groundH(x, z); this.sync(0, 0); return this; }
  get c() { return Math.cos(this.yaw); } get s() { return Math.sin(this.yaw); }
  /** direction indicators: 0 off, 1 left, 2 right, 3 hazards */
  signal(k) { this.ind = k; this.turned = 0; this.bk = 0; }
  /** the stalk springs back once the wheel has come round and straightened again */
  cancel(dt) { if (this.ind !== 1 && this.ind !== 2) return; const s = this.ind === 1 ? 1 : -1; this.turned = Math.max(0, (this.turned || 0) + this.w * s * dt); if (this.turned > .55 && this.st * s < .04) this.signal(0); }
  /** keys (-1 | 0 | 1) or a stick (-1..1) -> wheel position: a tap nudges, holding winds on; the wheel is slower to load and firmer at speed */
  steerIn(dt, key, stick = 0) {
    const f = smooth(5, 34, this.v), dead = Math.abs(stick) < .09 ? 0 : (Math.abs(stick) - .09) / .91 * Math.sign(stick); let s = this.sw || 0;
    if (dead) s += clamp(dead - s, -dt * 7, dt * 7); else { const against = key * s < 0, r = !key ? lerp(4.2, 5.4, f) : against ? 6.5 : lerp(3.8, 2.3, f); s += clamp(key - s, -dt * r, dt * r); }
    this.sw = s; return Math.sign(s) * Math.pow(Math.abs(s), dead ? 1.5 : lerp(1.1, 1.22, f));
  }
  /** inp: throttle 0..1, brake 0..1, steer -1..1 (left +), hand */
  drive(dt, inp) { const n = Math.min(8, Math.max(1, Math.ceil(dt / .0085))), h = dt / n; for (let i = 0; i < n; i++) this._step(h, inp); this._body(dt); this._collide(); }
  _step(dt, i) {
    const S = this.sp, s = Math.sin(this.yaw), c = Math.cos(this.yaw); let u = this.vx * s + this.vz * c, v = this.vx * c - this.vz * s, r = this.w; const au = Math.abs(u); const wet = G.sky?.weather.wet || 0; const grass = this.gy > .1 && G.world?.onGrass?.(this.x, this.z); const mu = S.mu * (1 - wet * .3) * (grass ? .62 : 1) * (this.flat ? .5 : 1) * (1 - this.dmg * .15);
    // steering: rate limited, angle shrinks with speed
    const beta = au > 4 ? Math.abs(Math.atan2(v, au)) : 0; /* the lock on offer matches the grip there is (less in the wet), with more to catch a slide */ const maxS = Math.min(S.steer, Math.atan(.9 * mu * 9.81 * this.L * (1 + au * au * .0042) / Math.max(au * au, 1)) + Math.min(beta * 1.1, .4)); const goal = i.steer * maxS + (this.flat ? Math.sin(this.odo) * .03 : 0); this.st += clamp(goal - this.st, -dt * 3, dt * 3); const st = this.st;
    let thr = i.throttle, brk = i.brake; if (!this.engine) thr = 0; const rev = this.rev; const P = S.kW * 1000 * (1 - this.dmg * .5) * (this.flat ? .4 : 1); let Fx = 0; const vlim = rev ? 9 : S.vmax * (1 - this.dmg * .4); if (thr > 0 && au < vlim) Fx = thr * Math.min(S.F, P / Math.max(au, 2.2)) * (rev ? -.5 : 1) * (this.shiftT > 0 ? .35 : 1); this.shiftT -= dt; if (thr < .02 && au > 1 && this.engine) Fx -= Math.sign(u) * (300 + au * 18);
    const g = 9.81, m = S.m; const Fzf = m * g * this.b / this.L - m * this.ax * S.h / this.L, Fzr = m * g * this.a / this.L + m * this.ax * S.h / this.L; let hand = this.hand = i.hand ? 1 : 0; const Fb = brk * m * g * mu * .98 + hand * Fzr * mu * .55; const bdir = au > .25 ? -Math.sign(u) : -clamp(u / .25, -1, 1); const roll = (190 + S.drag * u * u + (grass ? 900 : 0) + (this.flat ? 2600 : 0)) * (au > .1 ? Math.sign(u) : u / .1);
    const FxT = clamp(Fx, -mu * m * g * .92, mu * m * g * .92); const Fxf = FxT * .42 + bdir * Fb * (hand && !brk ? 0 : .6), Fxr = FxT * .58 + bdir * Fb * (hand && !brk ? 1 : .4);
    const um = Math.max(au, 3.2), sg = u < -.5 ? -1 : 1; const af = Math.atan2(v + this.a * r, um) * sg - st * sg * sg * (sg), ar = Math.atan2(v - this.b * r, um) * sg; const tyre = (al, Fz, Fl, k) => { const cap = Math.sqrt(Math.max(.05, 1 - Math.pow(clamp(Fl / (mu * Fz + 1), -1, 1), 2) * .82)); return -mu * k * Fz * cap * Math.sin(1.42 * Math.atan(8.2 * al)) * sg * sg; };
    let Ff = tyre(sg > 0 ? af : -(-Math.atan2(v + this.a * r, um) - 0) - st, Math.max(200, Fzf), Fxf, 1); let Fr = tyre(sg > 0 ? ar : Math.atan2(v - this.b * r, um), Math.max(200, Fzr), Fxr, hand ? .42 : 1.06);
    const ca = Math.cos(st), sa = Math.sin(st); const X = Fxf * ca - Ff * sa + Fxr - roll, Y = Ff * ca + Fxf * sa + Fr; let N = this.a * (Ff * ca + Fxf * sa) - this.b * Fr;
    // stability control keeps an untrained driver on the road unless the handbrake is pulled
    const rRef = clamp(u * Math.tan(st) / (this.L * (1 + au * au * .0042)), -mu * g / Math.max(au, 3), mu * g / Math.max(au, 3)); if (!hand && !this.flat) N += (rRef - r) * this.I * smooth(4, 12, au) * 2.6;
    const ax = X / m, ay = Y / m; this.ax = damp(this.ax, ax, 14, dt); this.ay = damp(this.ay, ay, 12, dt); u += (ax) * dt; v += ay * dt; r += N / this.I * dt; r *= 1 - .6 * dt;
    const kb = 1 - smooth(1.2, 4.6, au); if (kb > 0) { const rk = u * Math.tan(st) / this.L; r += (rk - r) * kb * Math.min(1, dt * 24); v += (rk * this.b - v) * kb * Math.min(1, dt * 24); } if (au < .35 && brk > .1 && thr < .05) { u *= .8; if (Math.abs(u) < .06) u = 0; }
    this.vx = u * s + v * c; this.vz = u * c - v * s; this.w = r; this.x += this.vx * dt; this.z += this.vz * dt; this.yaw = wrapPi(this.yaw + r * dt); this.spd = u; this.v = au; this.odo += Math.abs(u) * dt; this.brake = brk;
    this.slip = Math.max(Math.abs(ar) * 2.6 * smooth(3, 8, au), Math.abs(af) * 1.6 * smooth(5, 10, au), hand * smooth(2, 6, au), brk > .93 ? smooth(9, 20, au) * .55 : 0, thr > .9 && au < 5 ? .38 * smooth(.2, 1, au) : 0);
    // gearbox -> rpm for sound and the tach
    const wrpm = au / this.wr * 9.549; if (this.engine) { let gr = this.gear; const rp = k => wrpm * RAT[k - 1] * FD; const up = 1900 + thr * 3900, dn = 1150 + thr * 1500; if (gr < 10 && rp(gr) > up) { gr++; this.shiftT = .16; } else if (gr > 1 && rp(gr) < dn && rp(gr - 1) < 5900) gr--; this.gear = gr; const tgt = clamp(rev ? wrpm * 11 : rp(gr), 720 + thr * 1500 * (1 - smooth(0, 7, au)), 6300); this.rpm = damp(this.rpm, tgt, 13, dt); } else this.rpm = damp(this.rpm, 0, 5, dt); this.load = damp(this.load, thr, 9, dt);
  }
  _body(dt) {
    const c = this.c, s = this.s; const w = (lx, lz) => groundH(this.x + lx * c + lz * s, this.z - lx * s + lz * c); const fl = w(this.tw, this.a), fr = w(-this.tw, this.a), rl = w(this.tw, -this.b), rr = w(-this.tw, -this.b); const avg = (fl + fr + rl + rr) / 4; this.gy = damp(this.gy, avg, 13, dt); this.y = this.gy; const gp = -(fl + fr - rl - rr) / 2 / this.L, gr = (fl + rl - fr - rr) / 2 / (2 * this.tw); this.gp = damp(this.gp || 0, gp, 12, dt); this.gr = damp(this.gr || 0, gr, 12, dt);
    const n = Math.max(1, Math.ceil(dt / .016)), h = dt / n; for (let k = 0; k < n; k++) { const pt = -clamp(this.ax, -9, 7) * .0062, rt = clamp(this.ay, -9, 9) * .0074; this.pv += ((pt - this.pitch) * 105 - this.pv * 10.5) * h; this.pitch += this.pv * h; this.rv += ((rt - this.roll) * 95 - this.rv * 9.5) * h; this.roll += this.rv * h; }
  }
  _collide() {
    if (!G.world) return; const box = this.box(); const near = G.world.col.near(this.x, this.z, 5, this._n ||= []); let imp = 0, who = null; for (const s of near) { if (s.h < .4 || s.off) continue; if (this.y > s.h) continue; const B = s.box ? s : { x: s.x, z: s.z, hw: s.r, hl: s.r, c: 1, s: 0 }; const h = obb(box, B); if (!h) continue; const j = this._hit(box, h, s.soft ? .3 : 1, 0, 0, Infinity); if (j > imp) { imp = j; who = s; } }
    for (const o of G.traffic?.cars || []) { if (o === this || Math.abs(o.x - this.x) > 7 || Math.abs(o.z - this.z) > 7) continue; const h = obb(box, o.box()); if (!h) continue; const ov = o.vel(); const j = this._hit(box, h, 1, ov[0], ov[1], o.mass); if (j > .4) { o.struck(h, j, this); if (j > imp) { imp = j; who = o; } } }
    if (imp > .8) { this.dmg = clamp(this.dmg + Math.max(0, imp - 2) * .012, 0, 1); G.bus.emit('carHit', imp, who, this); }
  }
  _hit(box, h, k, ox, oz, om) { const m = this.sp.m, I = this.I; const share = om === Infinity ? 1 : om / (om + m); this.x += h.nx * h.d * share; this.z += h.nz * h.d * share; box.x = this.x; box.z = this.z; const rx = h.px - this.x, rz = h.pz - this.z; const px = this.vx + this.w * rz - ox, pz = this.vz - this.w * rx - oz; const vn = px * h.nx + pz * h.nz; if (vn >= 0) return 0; const T = rz * h.nx - rx * h.nz; const im = 1 / m + T * T / I + (om === Infinity ? 0 : 1 / om); const j = -(1 + .12) * vn / im * k; this.vx += j * h.nx / m; this.vz += j * h.nz / m; this.w += j * T / I; const tx = -h.nz, tz = h.nx, vt = px * tx + pz * tz, jt = clamp(-vt * m * .25, -.35 * j, .35 * j); this.vx += jt * tx / m; this.vz += jt * tz / m; this.w = clamp(this.w, -4, 4); this.pv += vn * .02; return -vn; }
  box() { const b = this._b ||= {}; b.x = this.x; b.z = this.z; b.c = this.c; b.s = this.s; b.hw = this.hw; b.hl = this.hl; return b; }
  vel() { return [this.vx, this.vz]; } get mass() { return this.sp.m; } struck() {}
  /** local -> world */
  at(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
  sync(dt, camD) {
    const M = this.mesh, o = M.obj; o.position.set(this.x, this.y, this.z); o.rotation.set((this.gp || 0), this.yaw, (this.gr || 0), 'YXZ'); M.tilt.rotation.set(this.pitch, 0, this.roll); M.tilt.position.y = -Math.abs(this.roll) * .1; M.wheelsUpdate(this.spd * dt, this.st); M.setLod(camD); this.bt += dt; const on = this.engine || this.head; const night = G.sky ? (G.sky.lampsOn > .4 || G.sky.weather.rain > .25) : 0; this.bk = this.ind ? (this.bk || 0) + dt * 1.45 : 0; const blink = this.ind && this.bk % 1 < .52 ? 1 : 0; this.lampOn = blink;
    M.u.lights.set(on && (this.head === 1 || (this.head === 0 && night)) ? 1 : this.head === 2 ? 1.5 : 0, on && night ? 1 : 0, this.brake > .05 ? 1 : 0, this.rev && this.engine ? 1 : 0); M.u.ind.set(this.ind & 1 ? blink : 0, this.ind & 2 ? blink : 0, this.bt, this.beacon ? 1 : 0);
  }
}
