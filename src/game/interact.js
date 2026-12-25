// Chooses the one sensible thing the E key does right now
import { G, on, emit } from '../core/ctx.js'; import { dist2, clamp } from '../core/util.js'; import { input } from '../core/input.js'; import { hud } from '../ui/hud.js'; import { force } from './force.js'; import { audio } from '../core/audio.js';
export const spots = G.spots = []; // {x,z,r,place,label,fn,when,key}
export const addSpot = s => { s.r ??= 1.8; s.place ??= 'world'; spots.push(s); return s; }; /* the same object goes in the list, so dropSpot can find it */ export const dropSpot = s => { const i = spots.findIndex(q => q === s || q.id === s); if (i >= 0) spots.splice(i, 1); };
const facing = (o, k = .3) => { const p = G.player, d = Math.hypot(o.x - p.x, o.z - p.z); return d < .7 || ((o.x - p.x) * Math.sin(p.cy) + (o.z - p.z) * Math.cos(p.cy)) / d > k; };
export const interact = {
  cur: null,
  update() {
    const p = G.player, P = []; let best = null, bs = 1e9, alt = null; /* alt: something on a key of its own, next to whatever E does */ const put = (s, label, fn) => { if (s < bs) { bs = s; best = { label, fn }; } };
    if (G.lens?.on) { this.cur = null; return; } if (input.ui || G.busy || p.busy) { this.cur = null; hud.prompts([]); return; }
    if (p.car) { const c = p.car; if (c.v < 1) put(1, 'ลงจากรถ', () => p.exit()); if (G.stopHint) P.push(...G.stopHint()); for (const s of spots) if (s.car && s.place === G.place && c.v < 1.2 && dist2(s.x, s.z, p.x, p.z) < s.r && (!s.when || s.when())) put(0, s.label, s.fn); } else {
      for (const a of G.actors) { if (a.gone || a.crew && a.crew.kind !== 'sgt') continue; const d = a.inCar ? Math.max(.2, dist2(a.x, a.z, p.x, p.z) - .75) : a.dist(p); if (a.state === 'down' || a.state === 'surrender') { if (d < 1.9 && !a.cuffed) put(-3 + d, 'ใส่กุญแจมือ', () => force.cuffDown(a)); continue; } if (a.threat === 'flee') { if (d < 2) put(-2, 'รวบตัว!', () => force.tackle(a)); continue; } if (a.threat) { if (a.threat === 'fight' && d < 1.5 && a.res < .5) put(-2, 'จับล็อกลงพื้น', () => force.down(a, 8)); continue; } if (a.follow && G.drive) continue; if (d < (a.S?.def.reach || (a.lieGoal ? 2.6 : 2.4)) && facing(a) && a.S) { const l = a.S.prompt(a); if (l) put(d < 1.9 ? d : d + 1.2, l, () => a.S.talk(a)); } }
      if (G.escort && G.drive) { const V = G.drive, q = V.at(-V.hw - .4, -.9), d = Math.min(dist2(q[0], q[1], p.x, p.z), dist2(...V.at(V.hw + .4, -.9), p.x, p.z)); if (d < 1.9 && G.place === 'world') put(-1, 'นำผู้ต้องหาขึ้นเบาะหลัง', () => emit('loadPrisoner', G.escort)); }
      if (!best || bs > 0) for (const a of G.peds?.list || []) { if (a.lieGoal || a.fear > 0) continue; const d = a.dist(p); if (d < 1.9 && facing(a, .6) && G.onDuty) put(d + 1.2, 'ทักทายประชาชน', () => G.contact(a)); }
      if (G.place === 'world' && !G.escort) for (const V of [G.drive, ...G.standing || []]) { if (!V || V.gone || (G.garage && !G.garage.usable(V))) continue; const dx = p.x - V.x, dz = p.z - V.z, lx = Math.abs(dx * V.c - dz * V.s) - V.hw, lz = Math.abs(dx * V.s + dz * V.c) - V.hl; const d = Math.hypot(Math.max(0, lx), Math.max(0, lz)); if (d < 1.35 && facing(V, .1)) { put(d + 2, V.own ? `ขึ้นรถ ${G.garage.name(V.own)}` : 'ขึ้นรถ', () => { G.garage?.take(V); p.enter(V); }); } }
      for (const s of spots) if (s.place === G.place && !s.car && (!s.when || s.when())) { const d = dist2(s.x, s.z, p.x, p.z); if (d < s.r) { const l = typeof s.label === 'function' ? s.label() : s.label; if (s.key) { alt = { key: s.key, label: l, fn: s.fn }; } else put(d + (s.pr ?? .6), l, s.fn); } }
    }
    this.cur = best; if (alt) P.unshift([alt.key.slice(3), alt.label]); if (best) P.unshift(['E', best.label]); if (force.list.length && !p.car) P.push(['X', 'ออกคำสั่งด้วยเสียง']); hud.prompts(P.slice(0, 4)); if (alt && input.hit(alt.key)) { input.h.delete(alt.key); return alt.fn(); } if (best && input.hit('KeyE')) { input.h.delete('KeyE'); best.fn(); }
  },
};
