// The officer's life: rank, scores, money, discipline, body and mind, home; one JSON-able object
import { G, on, emit } from '../core/ctx.js'; import { clamp, fmtTime, baht } from '../core/util.js'; import { save } from '../core/save.js'; import { fmtDate, dateOf } from './person.js';
export const CATS = { safety: 'ความปลอดภัยของเจ้าหน้าที่', law: 'กฎหมายและระเบียบปฏิบัติ', community: 'ความไว้วางใจของประชาชน', response: 'การตอบสนองเหตุ', reports: 'รายงานและการสืบสวน', driving: 'การขับขี่', ready: 'ความพร้อมปฏิบัติหน้าที่' };
/** pay: baht an hour; avg, n: mean score and watches the promotion board asks for in one round; exam: a passed exam is needed as well */
export const RANKS = [
  { id: 'ส.ต.ต.', th: 'สิบตำรวจตรี', pay: 130 }, { id: 'ส.ต.ท.', th: 'สิบตำรวจโท', pay: 150, avg: 4.1, n: 3 }, { id: 'ส.ต.อ.', th: 'สิบตำรวจเอก', pay: 175, avg: 4.2, n: 3 }, { id: 'จ.ส.ต.', th: 'จ่าสิบตำรวจ', pay: 205, avg: 4.3, n: 3 }, { id: 'ด.ต.', th: 'ดาบตำรวจ', pay: 240, avg: 4.4, n: 3 },
  { id: 'ร.ต.ต.', th: 'ร้อยตำรวจตรี', pay: 300, avg: 4.5, n: 3, exam: 1 }, { id: 'ร.ต.ท.', th: 'ร้อยตำรวจโท', pay: 350, avg: 4.5, n: 3 }, { id: 'ร.ต.อ.', th: 'ร้อยตำรวจเอก', pay: 410, avg: 4.6, n: 3 }, { id: 'พ.ต.ต.', th: 'พันตำรวจตรี', pay: 490, avg: 4.7, n: 4, exam: 1 }, { id: 'พ.ต.ท.', th: 'พันตำรวจโท', pay: 590, avg: 4.8, n: 4 }, { id: 'พ.ต.อ.', th: 'พันตำรวจเอก', pay: 720, avg: 4.9, n: 4, exam: 1 }];
/** grade of one watch: lowest score, letter, words, reward in baht */
export const GRADES = [[5.8, 'A+', 'ดีเด่น', 1500], [5, 'A', 'ดีมาก', 900], [4.5, 'B', 'ดี', 400], [4, 'C', 'ผ่านมาตรฐาน', 0], [3, 'D', 'ต้องปรับปรุง', 0], [0, 'F', 'ไม่ผ่าน', 0]]; export const gradeOf = v => GRADES.find(g => v >= g[0]);
/** discipline: points on file and what they lead to */
export const ACTS = [{ at: 5, k: 'probation', th: 'ภาคทัณฑ์', d: 'ไม่ได้รับการพิจารณาเลื่อนยศจนกว่าคะแนนความผิดจะลดลงต่ำกว่า 5' }, { at: 9, k: 'cut', th: 'ตัดเงินเดือน 20%', d: 'มีผลกับค่าแรง 4 กะถัดไป' }, { at: 14, k: 'suspend', th: 'พักราชการ 3 วัน', d: 'ไม่ได้รับค่าแรงระหว่างพักราชการ' }, { at: 20, k: 'demote', th: 'ลดยศ 1 ขั้น', d: 'ต้องเริ่มสะสมผลงานใหม่ในยศที่ต่ำกว่า' }, { at: 28, k: 'fire', th: 'ให้ออกจากราชการ', d: 'ความผิดสะสมร้ายแรงเกินกว่าจะรับราชการต่อ' }];
/** the lines of work a candidate sits the exam for. focus: the assignment of the first watch; own: the assignments that belong to the line */
export const TRACKS = {
  suppress: { th: 'สายป้องกันปราบปราม', d: 'รับเหตุ ระงับเหตุ และจับกุมคนร้าย', focus: 'crime', own: ['crime'] },
  traffic: { th: 'สายจราจร', d: 'โบกรถ ตั้งด่าน กวดขันวินัยจราจร และดูแลอุบัติเหตุ', focus: 'traffic', own: ['traffic', 'parking', 'crash'] },
  invest: { th: 'สายสืบสวน', d: 'ติดตามคดีลักทรัพย์ รถหาย และแก๊งคนร้าย', focus: 'invest', own: ['invest'] },
  community: { th: 'สายชุมชนสัมพันธ์', d: 'เดินตรวจย่านชุมชน พบปะประชาชน และป้องกันเหตุ', focus: 'foot', own: ['foot'] },
};
const WEEK = 7, BOARD0 = 5; // the board sits every seventh day, after the four working days of the week
const blank = () => ({ v: 2, name: 'ใจดี', first: 'สมชาย', look: 'm0', post: 'bangkok', day: 1, min: 5 * 60 + 40, rank: 0, money: 25000, exam: 0, study: 0, board: BOARD0, promo: [], disc: { pts: 0, act: 0, log: [] }, cut: 0, led: [], cars: null, car: null, bays: 2, patrol: 'police', life: { fatigue: .12, stress: .1, health: 1, fit: .3, rel: .7, hunger: .2 }, stats: { calls: 0, arrests: 0, cites: 0, warns: 0, stops: 0, saves: 0, reports: 0, force: 0, commend: 0, complaints: 0, km: 0, shifts: 0, earned: 0 }, dor: [], pend: [], bills: 0, seen: {}, watch: 'day', off: null, /* civ: not yet a police officer, and how far the application has got */ civ: null, track: null });
/** saves from before the move to Thailand: dollars, miles and four American ranks */
const upgrade = s => { if (s.v >= 2) return s; s.v = 2; s.money = Math.round((s.money || 0) * 13 / 10) * 10 + 1000; s.bills = Math.round((s.bills || 0) * 7); s.rank = [0, 2, 4, 5][s.rank || 0] ?? 0; s.board = Math.floor(((s.day || 1) - BOARD0) / WEEK + 1) * WEEK + BOARD0; if (s.stats) { s.stats.km = (s.stats.miles || 0) * 1.609; delete s.stats.miles; } s.post = 'bangkok'; s.court = []; s.pend = []; return s; };
export const career = {
  d: blank(), sh: null,
  fresh(o) { this.d = { ...blank(), ...o }; this.sync(); }, load(slot = 0) { let s = save.read(slot); if (!s) return false; s = upgrade(s); const b = blank(); this.d = { ...b, ...s, disc: { ...b.disc, ...s.disc }, life: { ...b.life, ...s.life }, stats: { ...b.stats, ...s.stats } }; this.sync(); return true; }, save(slot = 0) { this.d.min = G.min; this.d.day = G.day; emit('saving', this.d); return save.write(this.d, slot); },
  sync() { G.career = this; G.life = this.d.life; G.day = this.d.day; G.min = this.d.min; G.unit = 'สายตรวจ 14 · รถ 0214'; }, rankTh() { return this.d.civ ? `คุณ${this.d.name}` : `${RANKS[this.d.rank].id} ${this.d.name}`; }, get rank() { return RANKS[this.d.rank]; },
  // ------------------------------------------------------------- money
  /** every baht in and out goes through here and lands in the bank book */
  pay(n, why, quiet) { n = Math.round(n); if (!n) return 0; const D = this.d; D.money += n; if (n > 0) D.stats.earned = (D.stats.earned || 0) + n; D.led.unshift({ day: G.day, date: fmtDate(), at: fmtTime(G.min), n, why, bal: D.money }); if (D.led.length > 60) D.led.length = 60; emit('money', n, why, quiet); return n; },
  /** false when there is not enough; must: fines and bills are taken all the same */
  spend(n, why, must) { n = Math.round(n); if (!must && this.d.money < n) { G.ui?.hud.toast(`เงินไม่พอ ต้องใช้ ${baht(n)} แต่มี ${baht(this.d.money)}`, 'warn', 4.5); return false; } this.pay(-n, why); return true; },
  /** money earned by work done during the watch, shown separately on the pay slip */
  reward(n, why) { if (this.sh) this.sh.earn += n; return this.pay(n, why); },
  // ------------------------------------------------------------- a watch
  begin(end) { this.sh = { start: G.min, end, marks: [], inc: [], cat: Object.fromEntries(Object.keys(CATS).map(k => [k, 0])), km: 0, force: 0, t0: G.t, earn: 0, off: [] }; },
  mark(cat, pts, why) { if (!pts) return; const s = this.sh; if (!s) return; s.marks.push({ cat, pts, why, at: fmtTime(G.min), inc: G.cad?.active?.inc }); s.cat[cat] = (s.cat[cat] || 0) + pts; emit('mark', cat, pts, why); if (pts <= -6) { this.d.life.stress = clamp(this.d.life.stress + .04, 0, 1); } if (cat === 'community' && pts <= -8) { this.d.stats.complaints++; G.ui?.hud.toast('ประชาชนยื่นเรื่องร้องเรียน 1 เรื่อง', 'bad', 5); } if (cat === 'community' && pts >= 8) { this.d.stats.commend++; } /* grave mistakes go on the disciplinary file too */ if (pts <= -8 && ['law', 'community', 'driving'].includes(cat)) this.offend(pts <= -20 ? 9 : pts <= -13 ? 5 : pts <= -10 ? 3 : 2, why); },
  /** Daily Observation Report: 7-point scale used in field training, 4 = meets standard */
  dorNow() { const s = this.sh, K = { safety: 7, law: 7, community: 6.5, response: 6, reports: 6, driving: 4, ready: 3 }; const r = {}; for (const k in CATS) r[k] = clamp(Math.round((4 + s.cat[k] / K[k]) * 2) / 2, 1, 7); const avg = Object.values(r).reduce((a, b) => a + b, 0) / 7; return { r, avg: +avg.toFixed(2) }; },
  finish(ot) {
    const s = this.sh, D = this.d, R = this.dorNow(), hrs = Math.max(1, (G.min - s.start) / 60), g = gradeOf(R.avg); const cut = D.cut > 0 ? .8 : 1; if (D.cut > 0) D.cut--; const pay = Math.round(hrs * this.rank.pay * (ot ? 1.5 : 1) * cut / 10) * 10; this.pay(pay, `ค่าแรง ${hrs.toFixed(1)} ชม.${ot ? ' (OT)' : ''}${cut < 1 ? ' หัก 20%' : ''}`, true); if (g[3]) this.pay(g[3], `โบนัสผลงานประจำวัน เกรด ${g[1]}`, true); if (R.avg < 3) this.offend(2, `ผลงานประจำวันไม่ผ่านเกณฑ์ (${R.avg.toFixed(1)} / 7)`);
    D.stats.shifts++; D.stats.km += s.km || 0; D.dor.push({ day: G.day, date: fmtDate(), avg: R.avg, g: g[1], r: R.r, calls: s.inc.length, earn: s.earn + pay + g[3] }); if (D.dor.length > 40) D.dor.shift(); D.life.fatigue = clamp(D.life.fatigue + .42, 0, 1); D.life.hunger = clamp(D.life.hunger + .35, 0, 1);
    if (!s.off.length && R.avg >= 4 && D.disc.pts) { D.disc.pts = Math.max(0, +(D.disc.pts - 1.5).toFixed(1)); D.disc.act = Math.min(D.disc.act, ACTS.filter(a => D.disc.pts >= a.at).length); } const act = this.judge(), duty = G.duty?.close(); this.sh = null; return { ...R, duty, g, pay, cut, ot, bonus: g[3], earn: s.earn, hrs, tp: s.tp || [], km: s.km || 0, marks: s.marks, inc: s.inc, off: s.off, act };
  },
  // ------------------------------------------------------------- discipline
  /** a breach of discipline or of the law; fine: taken from the account at once */
  offend(pts, why, fine = 0) { const K = this.d.disc; K.pts = +(K.pts + pts).toFixed(1); K.log.unshift({ day: G.day, date: fmtDate(), why, pts, fine }); if (K.log.length > 24) K.log.length = 24; this.sh?.off.push({ why, pts, fine }); if (fine) this.spend(fine, 'ค่าปรับ: ' + why, true); G.ui?.hud.toast(`${this.d.civ ? 'โดนใบสั่ง' : `บันทึกความผิดวินัย +${pts}`} — ${why}${fine ? ` · ปรับ ${baht(fine)}` : ''}`, 'bad', 6); },
  /** the heaviest punishment newly earned, carried out on the spot */
  judge() {
    const D = this.d, K = D.disc, n = ACTS.filter(a => K.pts >= a.at).length; if (n <= K.act) return null; K.act = n; let a = ACTS[n - 1]; if (a.k === 'demote' && !D.rank) a = { ...ACTS[2], th: 'พักราชการ 5 วัน', days: 5 }; if (a.k === 'cut') D.cut = (D.cut || 0) + 4; if (a.k === 'suspend') { D.leave = Math.max(D.leave || 0, a.days || 3); D.cut = Math.max(D.cut || 0, 2); } if (a.k === 'demote') D.rank--; D.promo.unshift({ day: G.day, date: fmtDate(), k: a.k, th: a.th, rank: D.rank }); K.log.unshift({ day: G.day, date: fmtDate(), why: 'คำสั่งลงโทษ: ' + a.th, pts: 0, act: 1 }); return a;
  },
  // ------------------------------------------------------------- promotion rounds
  /** the watches the next board will look at, and what still stands in the way */
  round() { const D = this.d, L = D.dor.filter(x => x.day >= D.board - WEEK && x.day <= G.day), W = L.filter(x => !x.awol), nx = RANKS[D.rank + 1], avg = W.length ? W.reduce((a, b) => a + b.avg, 0) / W.length : 0, awol = L.length - W.length; const no = []; if (nx) { if (W.length < nx.n) no.push(`ทำงานครบ ${nx.n} กะในรอบนี้ (ตอนนี้ ${W.length})`); if (avg < nx.avg) no.push(`คะแนนเฉลี่ยอย่างน้อย ${nx.avg.toFixed(1)} (ตอนนี้ ${avg ? avg.toFixed(1) : '–'})`); if (nx.exam && !D.exam) no.push('สอบเลื่อนชั้นผ่าน (อ่านหนังสือที่โน้ตบุ๊กที่บ้าน)'); if (D.disc.pts >= ACTS[0].at) no.push(`คะแนนความผิดวินัยต่ำกว่า ${ACTS[0].at} (ตอนนี้ ${D.disc.pts})`); if (awol) no.push(`ไม่ขาดราชการ (ขาด ${awol} ครั้ง)`); } return { n: W.length, avg, nx, no, awol, day: D.board }; },
  /** sits once a week; null while it is not due */
  sitting() {
    const D = this.d; if (G.day < D.board) return null; const Q = this.round(), from = D.rank; while (D.board <= G.day) D.board += WEEK; const res = { ...Q, from, k: 'hold', money: 0 }; if (Q.nx && !Q.no.length) { D.rank++; if (Q.nx.exam) D.exam = Math.max(0, D.exam - 1); res.k = 'up'; if (Q.avg >= 5.4) { res.money = 5000 + 1500 * D.rank; } } else if (D.rank && (Q.n >= 3 && Q.avg < 2.8 || Q.awol >= 2)) { D.rank--; res.k = 'down'; } else if (Q.n >= 3 && Q.avg >= 5) res.money = 2500; if (res.money) this.pay(res.money, 'เงินรางวัลผลงานดีเด่นประจำรอบ', true); D.promo.unshift({ day: G.day, date: fmtDate(), k: res.k, rank: D.rank, avg: +Q.avg.toFixed(2), n: Q.n }); if (D.promo.length > 20) D.promo.length = 20; return res;
  },
};
G.career = career;
/** reward for a finished call: how urgent it was, how well it was handled, a little more with rank */
const BASE = { 1: 2400, 2: 1500, 3: 900 };
on('callDone', (S, rec) => {
  const s = career.sh; if (!s || S.def.id === 'step') return; const stop = ['stop', 'street'].includes(S.def.id), sum = rec.marks.reduce((a, m) => a + m.pts, 0), arr = S.arrests.filter(a => a.ok !== false).length; const base = stop ? 250 + (S.cites.length ? 150 : 0) : BASE[S.def.pri] || 900; const q = clamp(.65 + sum * .035, .1, 1.5); const n = Math.round((base * q * (rec.dispo === 'UTL' ? .4 : 1) + arr * (stop ? 700 : 450) * Math.min(1, q)) * (1 + career.d.rank * .06) / 10) * 10; rec.pay = n; rec.q = q; career.reward(n, `เงินรางวัลปิดเหตุ ${rec.title}`);
});
