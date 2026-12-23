// Sidewalk crowd: walks the kerb ring of each block, obeys walk signals, reacts to sirens and danger
import { Actor } from './actor.js'; import { G } from '../core/ctx.js'; import { rnd, dist2, clamp } from '../core/util.js'; import { blocks, node, nodes, walkSignal, ART, STR, AVE } from '../world/layout.js';
const M = n => ({ body: 'Male_Adult_' + n }), F = n => ({ body: 'Female_Adult_' + n });
export const CIVS = { m: ['04', '05', '07', '10', '12', '14', '16', '17', '18'].map(M).concat([{ body: 'Business_Male_04' }, { body: 'Delivery_Male_01' }]), f: ['01', '02', '05', '08', '11', '14', '15'].map(F).concat([{ body: 'Business_Female_01' }]), kid: [{ body: 'Male_Child_01' }] };
export const civ = (sex = rnd.pick(['m', 'f'])) => ({ ...rnd.pick(CIVS[sex]) });
/** corner points of the walking ring, clockwise from NW */
const ring = (b, k) => { const i = s => b.walk[s] * k; return [[b.x0 + i('w'), b.z0 + i('n')], [b.x1 - i('e'), b.z0 + i('n')], [b.x1 - i('e'), b.z1 - i('s')], [b.x0 + i('w'), b.z1 - i('s')]]; };
const cornerNode = (b, c) => { const i0 = b.i, i1 = AVE.indexOf(b.streets.e), j0 = b.j, j1 = STR.indexOf(b.streets.s); return node(c === 0 || c === 3 ? i0 : i1, c < 2 ? j0 : j1); };
export class Peds {
  constructor(scene) { this.scene = scene; this.list = []; this.max = 16; this.enabled = true; this.busy = 0; }
  want() { const h = G.min / 60 % 24; return Math.round(this.max * (h < 5.5 ? .12 : h < 7 ? .4 : h < 20 ? 1 : h < 23 ? .6 : .25) * (G.sky.weather.rain > .5 ? .35 : 1)); }
  async spawn(near) { if (this.busy > 1) return; this.busy++; try { const f = G.focus; const B = blocks.filter(b => { const cx = clamp(f.x, b.x0, b.x1), cz = clamp(f.z, b.z0, b.z1); return dist2(cx, cz, f.x, f.z) < 110; }); if (!B.length) return; const wt = B.map(b => [b, { D: 5, C: 4, K: 3, P: 2, H: 3, O: 2, S: 2, M: 1.5, R: 1.3, I: .4 }[b.k] || 1]); for (let q = 0; q < 12; q++) { const b = rnd.weighted(wt), k = rnd.range(.42, .68), R = ring(b, k), s = rnd.int(0, 3), t = rnd.range(.06, .94), A = R[s], C = R[(s + 1) % 4]; const x = A[0] + (C[0] - A[0]) * t, z = A[1] + (C[1] - A[1]) * t; const d = dist2(x, z, f.x, f.z); if (d > 105 || (!near && (d < 42 || (d < 85 && G.traffic.inView(x, z))))) continue; if (G.world.col.circle(x, z, .5, .5)[2]) continue; const a = await Actor.create(civ(), { ped: true }); if (!this.enabled) { a.dispose(); return; } const dir = rnd.chance(.5) ? 1 : -1; Object.assign(a, { b, k, side: s, dir, x, z }); a.place(x, z, Math.atan2(C[0] - A[0], C[1] - A[1]) + (dir < 0 ? Math.PI : 0)); a.speed = rnd.range(1.15, 1.6); if (rnd.chance(.14)) { a.idler = 1; a.base = null; a.setMood(rnd.pick(['bored', 'look', 'calm'])); if (rnd.chance(.45)) { a.setBase(rnd.pick(['cell_phone_textmessage', 'cell_phone_talk_01'])); a.hold('phone'); } a.yaw = rnd.range(0, 6.28); } this.scene.add(a.obj); this.list.push(a); G.bus.emit('pedAdd', a); return a; } } finally { this.busy--; } }
  remove(a) { const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); if (!a.taken) a.dispose(); }
  clear() { for (const a of [...this.list]) this.remove(a); }
  /** hand a pedestrian over to a scene */
  take(a) { a.taken = true; a.halt(); a.road = false; const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); return a; }
  give(a) { a.taken = false; a.leaving = true; this.list.push(a); }
  next(a) { const n = a.dir > 0 ? (a.side + 1) % 4 : a.side; return n; }
  think(a) {
    if (a.fear > 0) { if (!a.goal) { const d = Math.atan2(a.x - a.fx, a.z - a.fz) + rnd.range(-.5, .5); a.go(a.x + Math.sin(d) * 24, a.z + Math.cos(d) * 24, { run: rnd.range(3.6, 5.2), stop: 1 }); } return; } if (a.idler || a.goal || a.watch) return;
    if (!a.b) { let b = null, bd = 1e9; for (const q of blocks) { const d = dist2(clamp(a.x, q.x0, q.x1), clamp(a.z, q.z0, q.z1), a.x, a.z); if (d < bd) { bd = d; b = q; } } a.b = b; a.k = .55; a.side = rnd.int(0, 3); a.dir = 1; a.speed ||= 1.35; } const b = a.b, c = this.next(a), P = ring(b, a.k)[c];
    if (dist2(a.x, a.z, P[0], P[1]) > 1.2) { a.road = false; a.go(P[0], P[1], { stop: .7 }); a.goal.max = 160; return; }
    // at a corner: cross over or turn
    if (!a.waitX && rnd.chance(.55)) { const horiz = rnd.chance(.5); const sx = c === 1 || c === 2 ? 1 : -1, sz = c > 1 ? 1 : -1; const n = cornerNode(b, c); const hw = horiz ? n.hx : n.hz; const T = horiz ? [n.x * 2 - P[0], P[1]] : [P[0], n.z * 2 - P[1]]; const nb = blocks.find(q => q !== b && T[0] > q.x0 && T[0] < q.x1 && T[1] > q.z0 && T[1] < q.z1); if (nb && n.ctl !== 'none') { a.waitX = { n, horiz, T, nb, c }; a.waitT = 0; } }
    if (a.waitX) { const w = a.waitX, sig = w.n.ctl === 'signal'; a.waitT += .4; const ok = sig ? walkSignal(w.n, w.horiz, G.sim) === 'walk' : !G.traffic.cars.some(q => q.v > 1.5 && dist2(q.x, q.z, w.n.x, w.n.z) < 26 + (w.n.a.t === ART || w.n.s.t === ART ? 14 : 0)) || a.waitT > 25; if (ok) { a.road = true; a.go(w.T[0], w.T[1], { stop: .5, cb: () => { a.road = false; a.b = w.nb; const R = ring(w.nb, a.k); let bi = 0, bd = 1e9; R.forEach((r, i) => { const d = dist2(r[0], r[1], a.x, a.z); if (d < bd) { bd = d; bi = i; } }); a.side = a.dir > 0 ? bi : (bi + 3) % 4; } }); a.waitX = null; } else { a.face = { x: w.T[0], z: w.T[1] }; } return; }
    a.side = (a.side + a.dir + 4) % 4; const P2 = ring(b, a.k)[this.next(a)]; a.face = null; a.go(P2[0], P2[1], { stop: .7 }); a.goal.max = 160;
  }
  scare(x, z, r = 40, sec = 9) { for (const a of this.list) if (dist2(a.x, a.z, x, z) < r) { a.halt(); a.fear = sec * rnd.range(.7, 1.3); a.fx = x; a.fz = z; a.idler = 0; a.setBase(null); a.hold(null); } }
  update(dt) {
    const f = G.focus; if (this.enabled) { if (this.list.length < this.want()) this.spawn(); } this.k = (this.k || 0) + dt; const tick = this.k > .4; if (tick) this.k = 0;
    for (const a of [...this.list]) { const d = dist2(a.x, a.z, f.x, f.z); if (d > 135 || (d > 70 && this.list.length > this.want() + 2 && !G.traffic.inView(a.x, a.z))) { this.remove(a); continue; } if (a.fear > 0) a.fear -= dt; if (tick) { this.think(a); const V = G.drive; const near = V && (V.beacon || V.siren) && dist2(V.x, V.z, a.x, a.z) < 32; a.face = near ? { x: V.x, z: V.z, eye: 1.3 } : a.waitX ? a.face : a.chat || null; } if (a.goal && !a.goal.run) a.goal.spd = a.speed;
      // jump clear of a car bearing down
      const V = G.drive; if (V && V.v > 3 && a.camD < 60) { const dx = a.x - V.x, dz = a.z - V.z, s = Math.sin(V.yaw), c = Math.cos(V.yaw), fw = dx * s + dz * c, lt = dx * c - dz * s; if (fw > 0 && fw < V.v * 1.1 + 2 && Math.abs(lt) < 1.7 && !a.dodge) { a.dodge = 1; const sd = lt >= 0 ? 1 : -1; a.halt(); a.go(a.x + c * sd * 3, a.z - s * sd * 3, { run: 4.8, stop: .3, cb: () => { a.dodge = 0; } }); setTimeout(() => { a.dodge = 0; }, 2500); } if (Math.abs(fw) < V.hl + .15 && Math.abs(lt) < V.hw + .1 && V.v > 2.2 && !a.lieGoal) { a.halt(); a.lieGoal = 1; a.hurt = V.v; a.frozen = false; a.setPose('limp'); G.bus.emit('pedHit', a, V.v); } }
      if (!(a.lieGoal && a.lie > .98 && a.camD > 60)) a.update(dt); }
  }
}
