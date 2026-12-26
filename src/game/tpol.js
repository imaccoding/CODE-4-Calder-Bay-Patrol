// Traffic police work: the daily jobs of a Thai traffic section. One job at a time: pick it in the phone (or take one that is offered), drive there, do it by hand, and get a result that counts for the watch
import { G, on, emit } from '../core/ctx.js'; import { clamp, rnd, dist2, el, esc, baht } from '../core/util.js'; import { input } from '../core/input.js'; import { audio } from '../core/audio.js'; import { hud, root } from '../ui/hud.js'; import { pick } from '../ui/dialog.js'; import { addSpot, dropSpot } from './interact.js'; import { career } from './career.js'; import { radio, CALL } from './radio.js'; import { addressTh, lanePos, walkStreet } from '../world/layout.js'; import { dateOf } from './person.js'; import { CODE } from './laws.js'; import { groundH } from '../world/layout.js';
/** id → job. th name, d one line, i icon, lv level needed, min about how long (minutes), pay, dp, hours(h) → 0 not now … 1 the right time, find() → { x, z, addr, … } or null, near(job) builds the place, start(job), update(job, dt), stop(job) */
export const JOBS = {};
export const hourNow = () => G.min / 60 % 24, rush = h => h > 6.4 && h < 9.4 || h > 15.8 && h < 19.6, weekend = () => [0, 6].includes(dateOf().getDay()), dark = () => { const h = hourNow(); return h < 6 || h > 18.4; };
export const wait = s => new Promise(r => setTimeout(r, G.fast ? 0 : s * 1000));
const GR = [[.9, 'ดีเยี่ยม', 'good'], [.7, 'ดี', 'good'], [.5, 'ผ่าน', 'good'], [-9, 'ต้องปรับปรุง', 'bad']]; export const gradeTh = q => GR.find(g => q >= g[0]);
/** a value turned into 0…1: full marks at a, none at b */
export const score = (v, a, b) => clamp((v - b) / (a - b), 0, 1);
export const mmss = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
let box = null; const put = h => { if (!box) { box = el('div', 'hide'); box.id = 'tp'; root.append(box); } if (box._h !== h) { box._h = h; box.innerHTML = h || ''; box.classList.toggle('hide', !h); } };
export const tp = {
  cur: null, offer: null, gap: 150, last: [], n: 0,
  /** the keys belong to the job: nothing else listens to E, Q or the mouse */
  get hold() { return !!this.cur?.hold; },
  // ------------------------------------------------------------- taking a job
  /** why a job cannot be taken now; null when it can */
  why(id) {
    const J = JOBS[id], c = G.cad; if (!G.onDuty || !G.armed || G.shift?.phase !== 'patrol') return 'ใช้ได้ตอนออกตรวจในกะ'; if (this.cur) return 'มีงานจราจรค้างอยู่'; if (c.active || c.offered) return 'ปิดเหตุที่ค้างอยู่ก่อน'; if (G.pur || G.prisoner) return 'ส่งตัวผู้ต้องหาก่อน'; if (G.shift.ending) return 'หมดเวลากะแล้ว กลับสถานีก่อน'; if (G.place !== 'world') return 'ออกไปข้างนอกก่อน';
    if (J.lv > G.duty.lv) return `ปลดล็อกที่ระดับงาน ${J.lv}`; if (!(J.hours?.(hourNow()) ?? 1)) return J.when || 'ยังไม่ถึงเวลา'; return null;
  },
  async begin(id, at) {
    const w = this.why(id), J = JOBS[id]; if (w) { hud.toast(w, 'warn', 4); return null; } this.offer = null; const o = at || await J.find(); if (!o) { hud.toast(`${J.th}: ไม่มีจุดที่เหมาะในระยะใกล้ ลองขับไปถนนที่ใหญ่กว่านี้ก่อน`, 'warn', 5); return null; } if (this.cur || !G.onDuty) return null;
    const e = { kind: 'tp', mine: 1, age: 0, actors: [], cars: [], objs: [], spots: [], zones: [], sol: [], x: o.x, z: o.z }; const j = this.cur = { id, def: J, at: { x: o.x, z: o.z, addr: o.addr || addressTh(o.x, o.z) }, o, stage: 'go', t: 0, e, spots: [], gates: [], marks: [], log: {} }; G.street.list.push(e); G.cad.status('งานจราจร', 'busy'); this.objective(); audio.ui('open');
    radio.me(`${CALL}, show me on traffic duty, ${J.en}.`, `รับงานจราจร: ${J.th}${j.at.addr ? (/^\d/.test(j.at.addr) ? ' ที่ ' : ' ที่') + j.at.addr : ''}`); radio.unit('6-Tom-81', `${CALL}, copy.`, 'จราจร 81 รับทราบ'); emit('tpTake', j); return j;
  },
  objective() { const j = this.cur; if (!j) return; const J = j.def, go = j.stage === 'go'; hud.objective({ t: J.th, d: go ? `ไปที่ ${j.at.addr}` : j.sub || J.d, at: j.target === null ? null : j.target || { x: j.at.x, z: j.at.z, addr: j.at.addr }, list: () => go ? [['เดินทางไปที่จุดปฏิบัติงาน', false], ...(j.todo?.() || (J.brief || []).map(t => [t, false]))] : j.todo?.() || [] }); },
  /** something to do with E for as long as this job lasts */
  spot(j, s) { const q = addSpot({ r: 2.4, pr: -.6, when: () => this.cur === j && !j.hold && !j.busy && G.onDuty && (!s.if || s.if()), ...s }); j.spots.push(q); return q; },
  drop(j, s) { const i = j.spots.indexOf(s); if (i >= 0) j.spots.splice(i, 1); dropSpot(s); },
  /** the officer takes up a post and stays there until the job lets go */
  post(j, x, z, yaw) { const p = G.player; if (p.item !== 'hands') p.setItem('hands'); if (p.light) p.toggleLight(); G.phone?.hand?.(0); p.busy = 'tp'; p.duty = 1; j.hold = 1; if (x != null) { p.a.place(x, z, yaw); p.cy = yaw; p.cp = -.16; } p.a.v = 0; },
  free(j) { const p = G.player; if (!p) return; if (p.busy === 'tp') p.busy = null; p.duty = 0; p.faceTo = null; p.setCam(null); p.pose = null; p.a.sig = null; p.a.setBase(null); if (p.a.item && !['notebook', 'phone'].includes(p.a.item) || p.a.item === 'notebook') p._held(); if (j) j.hold = 0; hud.prK = null; hud.prompts([]); },
  /** a line across lane L that can be shut */
  gate(j, L, s) { const g = L.gate = { L, s, shut: false }; j.gates.push(g); return g; },
  mark(cat, pts, why) { const j = this.cur; if (j) j.marks.push([cat, pts, why]); career.mark(cat, pts, why); },
  panel(h) { put(h); },
  // ------------------------------------------------------------- the end of a job
  /** r: q 0…1.2 how well it went, rows [[text, ok]], sub */
  async finish(r) {
    const j = this.cur; if (!j || j.over) return; j.over = 1; const J = j.def, q = clamp(r.q, 0, 1.2), g = gradeTh(q), ok = q >= .5, D = career.d; this.clean(j); const pay = Math.round(J.pay * clamp(.25 + q * .85, 0, 1.3) * (1 + D.rank * .06) / 10) * 10, dp = Math.max(4, Math.round(J.dp * clamp(q, .2, 1.15)));
    career.mark(J.cat || 'safety', ok ? Math.round(2 + q * 4) : -2, `${J.th}: ${g[1]}`); career.reward(pay, 'เบี้ยงานจราจร: ' + J.th); G.duty.earn(dp); if (ok) G.duty.did('tp'); const S = D.stats.tp ||= {}; S[j.id] = (S[j.id] || 0) + 1; const rec = { id: j.id, th: J.th, addr: j.at.addr, g: g[1], q: +q.toFixed(2), rows: r.rows, pay }; const sh = career.sh; if (sh) (sh.tp ||= []).push(rec); this.last.unshift(j.id); if (this.last.length > 3) this.last.length = 3; this.n++; D.seen['tp_' + j.id] = 1; this.cur = null; this.gap = this.pause(); G.cad.gap = Math.max(G.cad.gap, 16); G.cad.status('ว.4 พร้อมรับเหตุ', '');
    audio.ui(ok ? 'ok' : 'bad'); hud.big(`${J.th} — ${g[1]}`, r.sub || j.at.addr, `<ul>${r.rows.map(([t, k]) => `<li class="${k == null ? '' : k ? 'g' : 'b'}">${esc(t)}</li>`).join('')}</ul><p class="am">+${baht(pay)} · +${dp} แต้มงาน</p>`, g[2], 11); radio.me(`${CALL}, traffic detail complete, back in service.`, `${J.th} เรียบร้อย ว.4 พร้อมรับเหตุ`); emit('tpDone', rec); if (career.sh) G.shift.patrolObj(); return rec;
  },
  /** given up, or something else came first */
  abort(why, quiet) { const j = this.cur; if (!j || j.over) return; j.over = 1; const ran = j.stage === 'run'; this.clean(j); this.cur = null; this.gap = this.pause(); if (quiet) return; G.cad.status('ว.4 พร้อมรับเหตุ', ''); if (ran) career.mark('response', -3, `ทิ้งงานจราจรกลางคัน: ${j.def.th}`); hud.toast(why || `ยกเลิกงาน: ${j.def.th}`, 'warn', 4); G.shift.patrolObj(); emit('tpDrop', j); },
  clean(j) { try { j.def.stop?.(j); } catch (e) { console.error(e); } this.free(j); for (const s of j.spots) dropSpot(s); for (const g of j.gates) if (g.L.gate === g) g.L.gate = null; for (const c of G.traffic.cars) if (c.tpj === j) { c.tpj = c.guest = c.defy = null; if (c.mode === 'held' || c.mode === 'pull') G.traffic.release(c); c.keep = false; c.route = null; } G.street.end(j.e); put(''); G.traffic.density = 1; },
  // ------------------------------------------------------------- what the centre asks for
  pause() { return G.duty?.now?.focus === 'traffic' ? rnd.range(60, 100) : rnd.range(260, 430); },
  /** jobs that suit the hour, the likely ones first */
  list() { const h = hourNow(); return Object.entries(JOBS).map(([id, J]) => ({ id, J, w: J.hours?.(h) ?? 1, no: this.why(id) })); },
  async suggest() { const L = this.list().filter(o => !o.no && o.w > 0 && !o.J.self && !this.last.slice(0, 2).includes(o.id)); if (!L.length) return; const o = rnd.weighted(L.map(q => [q, q.w * (career.d.seen['tp_' + q.id] ? 1 : 1.7)])), at = await o.J.find(); if (!at || this.cur || this.offer || G.cad.active || G.cad.offered) return; this.offer = { id: o.id, at, t: G.t }; const w = o.J.ask?.(at) || o.J.th, ad = at.addr || addressTh(at.x, at.z); radio.dispatch(`${CALL}, traffic detail, ${o.J.en}, when available.`, `ศูนย์ควบคุมจราจร: ${w} ที่${/^\d/.test(ad) ? " " : ""}${ad}`); audio.ui('msg'); hud.toast(`งานจราจร: ${w} · กด R เพื่อรับ หรือเปิดแอป "งานจราจร"`, 'info', 8); },
  nameOf: id => JOBS[id].th,
  /** rows for the radio menu */
  menu() { const o = this.offer, j = this.cur; if (j) return [{ th: `ยกเลิกงาน: ${j.def.th}`, en: 'งานจราจร', fn: () => this.quit() }]; return o && !this.why(o.id) ? [{ th: `รับงานจราจร: ${JOBS[o.id].th}`, en: 'จราจร 81', fn: () => this.begin(o.id, o.at) }] : []; },
  async quit() { const j = this.cur; if (!j) return; if (j.stage === 'run') { const r = await pick(`เลิก${j.def.th}ตอนนี้?`, [{ id: 0, t: 'ทำต่อ' }, { id: 1, t: 'เลิกงานนี้', s: 'จะถูกบันทึกว่าทิ้งงานกลางคัน' }], { noCancel: 1 }); if (!r) return; } this.abort(); },
  // ------------------------------------------------------------- every frame
  update(dt) {
    if (!dt) return; const p = G.player, j = this.cur;
    if (!j) { if (this.offer && (G.t - this.offer.t > 100 || this.why(this.offer.id))) this.offer = null; if (this.offer || !G.onDuty || G.place !== 'world' || G.shift?.phase !== 'patrol' || G.cad.active || G.cad.offered || G.pur || G.prisoner || input.ui || G.busy || G.shift.ending) return; this.gap -= dt; if (this.gap <= 0) { this.gap = this.pause(); this.suggest(); } return; }
    if (!G.onDuty || G.place !== 'world') { if (j.stage === 'run' || !G.onDuty) this.abort('ออกจากพื้นที่ งานจราจรถูกยกเลิก'); return; } if (j.over) return;
    const d = dist2(p.x, p.z, j.at.x, j.at.z); if (j.stage === 'go' && !j.ready && d < (j.def.setAt || 210)) { j.ready = 1; Promise.resolve(j.def.near?.(j)).catch(e => { console.error(e); this.abort('จุดนี้ใช้ไม่ได้ ลองงานอื่น'); }); }
    if (j.stage === 'run') { j.t += dt; if (!j.roam && d > (j.def.leave || 130)) return this.abort('คุณออกจากจุดปฏิบัติงาน งานถูกยกเลิก'); } j.def.update?.(j, dt);
  },
  /** the job proper begins */
  run(j) { if (j.over) return; j.stage = 'run'; j.t = 0; this.objective(); if (!career.d.seen['tp_' + j.id] && j.def.how) hud.toast(j.def.how, 'info', 12); emit('tpRun', j); },
};
// ------------------------------------------------------------- traffic sent on purpose through the place where the work is
/** the way back from the end of lane L, d metres long: the lanes to drive and where to start on the first */
export function upstream(L, d) { const R = [L]; let M = L, need = d; for (let k = 0; k < 6 && need > M.len - 6; k++) { const P = (M.from.in || []).filter(q => q.g !== M.g && !q.zone && !walkStreet(q.g, G.min) && q.out.some(c => c.to === M)); if (!P.length) { need = Math.max(4, M.len - 4); break; } need -= M.len + 12; const S = P.filter(q => q.out.some(c => c.to === M && c.turn === 's')); M = rnd.pick(S.length ? S : P); R.unshift(M); } return { R, s: clamp(M.len - need, 2, Math.max(2, M.len - 3)) }; }
/** a car that will come down lane L; o: { name, d, near, set(c) } */
export async function send(j, L, o = {}) {
  const T = G.traffic, u = upstream(L, o.d || rnd.range(100, 165)), M = u.R[0], [x, z] = lanePos(M, u.s), f = G.cam.position; const free = () => !T.cars.some(c => dist2(c.x, c.z, x, z) < 11) && !(G.drive && dist2(G.drive.x, G.drive.z, x, z) < 12); if (!free() || dist2(x, z, f.x, f.z) < 45 || T.inView(x, z) && dist2(x, z, f.x, f.z) < 135) return null; const name = o.name || T.kind(M), c = await T.make(name); if (tp.cur !== j || j.over || !free()) { c.mesh.dispose?.(); return null; }
  c.put(M, u.s); T.setup(c); const K = L.out.filter(k => !k.uturn && !walkStreet(k.to.g, G.min)), k = K.length ? rnd.weighted(K.map(k => [k, k.turn === 's' ? 5 : 1.4])) : null; c.route = [...u.R, ...(k ? [k.to] : [])]; c.keep = true; c.tpj = j; c.v = M.mph / 2.237 * .7; o.set?.(c); T.add(c); return c;
}
/** lets go of the cars that have been through */
export const letGo = (j, past) => { for (const c of G.traffic.cars) if (c.tpj === j && past(c)) { c.tpj = null; c.keep = false; } };
/** a place on the footway beside lane L that a person can stand on */
export const footAt = (L, s, q = 1.3) => { const b = L.g.hw - L.off; for (const d of [q, q - .5, q + .6, q + 1.2]) { const p = G.street.pt(L, s, b + d); if (!G.world.col.circle(p.x, p.z, .4, .5)[2]) return p; } return null; };
export const ground = (x, z) => groundH(x, z);
/** the ticket for traffic offences: tick what was really wrong. Returns the sections chosen, or null */
export async function ticket(title, list, lead) { const c = await pick(title, list.map(k => ({ id: k, t: CODE[k].th, s: `${k} · ปรับ ${baht(CODE[k].fine || 0)}${CODE[k].pt ? ` · ตัด ${CODE[k].pt} คะแนน` : ''}` })), { multi: 1, lead }); return c && c.length ? c : null; }
on('playerDown', () => tp.abort('คุณได้รับบาดเจ็บ', 1)); on('quit', () => tp.abort('', 1)); on('patrol', () => { tp.gap = rnd.range(50, 110); tp.last = []; }); on('saving', () => {});
G.tp = tp;
