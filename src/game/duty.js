// What this watch is about: the assignment picked at roll call, three goals, duty points that open up new work, and conduct points
import { G, on } from '../core/ctx.js'; import { rnd, clamp } from '../core/util.js'; import { hud } from '../ui/hud.js'; import { pick } from '../ui/dialog.js'; import { audio } from '../core/audio.js'; import { career, TRACKS } from './career.js';
/** duty points needed for level 1, 2, 3 … */
export const NEED = [0, 150, 400, 800, 1400, 2200, 3200, 4500, 6000, 8000];
/** what each level opens: [key, level, words] */
export const OPEN = [['clamp', 2, 'ล็อกล้อรถที่จอดผิดกฎหมาย'], ['foot', 2, 'งานเน้น: เดินเท้าย่านการค้า'], ['tpbox', 2, 'งานจราจร: คุมไฟจากตู้สัญญาณ และตั้งจุดตรวจวัดแอลกอฮอล์'], ['tow', 3, 'เรียกรถยกเคลื่อนย้ายรถที่กีดขวาง'], ['crime', 3, 'งานเน้น: ปราบปรามอาชญากรรม'], ['tpesc', 3, 'งานจราจร: นำทางรถพยาบาลฉุกเฉิน'], ['case1', 3, 'คดีสืบสวน: แก๊งงัดรถย่านตลาด'], ['crash', 4, 'งานเน้น: อุบัติเหตุจราจร'], ['case2', 5, 'คดีสืบสวน: รถสวมทะเบียน'], ['case3', 7, 'คดีสืบสวน: เครือข่ายหน้าโรงเรียน'], ['g4', 8, 'เป้าหมายประจำวันเพิ่มเป็น 4 ข้อ'], ['bonus', 10, 'เงินรางวัลเป้าหมายเพิ่มเป็น 2 เท่า']];
/** goals: words, how many, level needed */
const GOAL = { ticket: ['ออกใบสั่งรถจอดผิดกฎหมายให้ถูกข้อหา', 4], photo: ['ใบสั่งที่มีภาพถ่ายประกอบ', 3], clear: ['ล็อกล้อหรือยกรถที่จอดผิดกฎหมาย', 2, 2], stop: ['หยุดรถตรวจและปิดงานโดยไม่ผิดขั้นตอน', 2], cite: ['ออกใบสั่งผู้ขับขี่ที่ทำผิดกฎจราจร', 2], calls: ['ปิดเหตุที่ศูนย์วิทยุมอบหมาย', 2], clean: ['ปิดเหตุโดยไม่มีข้อผิดพลาด', 1], street: ['จัดการความผิดบนทางเท้า', 2], talk: ['พูดคุยกับประชาชนอย่างสุภาพ', 3], visit: ['ตรวจพื้นที่เสี่ยงที่ผู้กองมอบหมาย', 2], crash: ['ปิดเหตุรถชนพร้อมหลักฐาน', 1], evid: ['ถ่ายภาพหลักฐานในที่เกิดเหตุ', 3], arrest: ['จับกุมโดยมีหลักฐานครบ', 1], report: ['ส่งรายงานที่จ่าอนุมัติ', 1], tp: ['ทำภารกิจงานจราจรให้ผ่านเกณฑ์', 1] };
/** assignments. calls: weight of single calls, rest: weight of all others, gap: time between calls, street: time between pavement offences, ev: street events */
export const FOCUS = {
  general: { th: 'สายตรวจทั่วไป', d: 'รับเหตุจากวิทยุและตรวจพื้นที่ตามปกติ', lv: 1, calls: {}, rest: 1, gap: 1, street: 1, goals: ['calls', 'clean', 'talk', 'street', 'visit', 'stop', 'report'] },
  traffic: { th: 'งานจราจร', d: 'โบกรถ ตั้งด่าน ตรวจความเร็ว ดูแลหน้าโรงเรียน วิทยุเรียกน้อยลง', lv: 1, calls: { collision: 2, hazard: 2, dui: 3, stolen: 2, hitrun: 1.6 }, rest: .4, gap: 1.8, street: 1.4, ev: { racer: 2.4, crash: 1.6, jaywalk: 1.4 }, goals: ['tp', 'cite', 'stop', 'ticket', 'calls'] },
  parking: { th: 'กวดขันรถจอดผิดกฎหมาย', d: 'เดินตรวจรถริมทาง ออกใบสั่ง ล็อกล้อ เรียกรถยก', lv: 1, calls: { hitrun: 2, vehburg: 1.6, hazard: 1.4 }, rest: .5, gap: 2.2, street: 1.3, goals: ['ticket', 'photo', 'clear', 'talk'] },
  foot: { th: 'เดินเท้าย่านการค้า', d: 'ดูแลทางเท้า พบปะประชาชน เหตุเล็กน้อยมีบ่อย', lv: 2, calls: { shoplift: 2.2, trespass: 2, suspicious: 2.2, drunk: 2, vandal: 1.6, lostchild: 1.6, package: 1.4 }, rest: .5, gap: 1.6, street: .5, ev: { jaywalk: 2 }, extra: 4, goals: ['street', 'talk', 'visit', 'street', 'arrest'] },
  invest: { th: 'งานสืบสวน', d: 'ลักทรัพย์ งัดรถ ของหาย และคนน่าสงสัย ตามจนได้ตัว', lv: 3, calls: { vehburg: 2.6, shoplift: 2.4, package: 2.4, stolen: 2.2, suspicious: 1.8, robbery: 1.8, heist: 1.6 }, rest: .4, gap: 1.2, street: 1.5, goals: ['calls', 'report', 'clean', 'talk'] },
  crime: { th: 'ปราบปรามอาชญากรรม', d: 'เหตุร้ายแรงมีมากขึ้นและห่างกันน้อยลง', lv: 3, calls: { robbery: 2.4, weapon: 2.2, domestic: 1.8, alarm: 2, fight: 2, stolen: 2, suspicious: 1.6 }, rest: .5, gap: .75, street: 1, goals: ['calls', 'arrest', 'clean', 'report'] },
  crash: { th: 'งานอุบัติเหตุจราจร', d: 'รับเหตุรถชน เก็บหลักฐาน และเปิดการจราจร', lv: 4, calls: { collision: 7, hitrun: 3, hazard: 2.4, dui: 1.6 }, rest: .35, gap: .95, street: 1.6, ev: { crash: 3 }, goals: ['crash', 'evid', 'calls', 'report'] },
};
const FREE = { ticket: 4, street: 10, stop: 12 }; // duty points for the everyday things
export const duty = {
  up: [],
  /** saves from before duty points existed get credit for the work already done */
  get dp() { const D = career.d; return D.dp ??= Math.min(2000, (D.stats.calls || 0) * 25 + (D.stats.shifts || 0) * 60); },
  get lv() { let n = 1; while (n < NEED.length && this.dp >= NEED[n]) n++; return n; },
  has(k) { const o = OPEN.find(o => o[0] === k); return !o || this.lv >= o[1]; }, at: k => OPEN.find(o => o[0] === k)?.[1] || 1,
  /** the assignments of the line of work the officer sat the exam for */
  get mine() { return TRACKS[career.d.track]?.own || []; },
  get now() { return career.sh?.duty || null; }, get focus() { return FOCUS[this.now?.focus] || FOCUS.general; },
  get cp() { return this.now ? Math.round(this.now.cp) : 100; },
  // ------------------------------------------------------------- the start of a watch
  /** roll call: which kind of work today */
  async choose() { const own = this.mine, open = ([k, f]) => f.lv <= this.lv || own.includes(k), L = Object.entries(FOCUS).filter(open).sort((a, b) => own.includes(b[0]) - own.includes(a[0])), next = Object.entries(FOCUS).filter(e => !open(e)).map(e => e[1]).sort((a, b) => a.lv - b.lv)[0]; const id = await pick('เลือกงานเน้นของกะนี้', L.map(([k, f]) => ({ id: k, t: f.th, s: own.includes(k) ? `ตรงสายของคุณ · แต้มงาน +25% · ${f.d}` : f.d })), { noCancel: 1, lead: `ระดับงานสายตรวจ ${this.lv}${next ? ` · ระดับ ${next.lv} จะเลือก "${next.th}" ได้` : ''}` }); this.begin(id); return FOCUS[id] || FOCUS.general; },
  begin(id = 'general') { const sh = career.sh; if (!sh) return; const F = FOCUS[id] || FOCUS.general, n = this.has('g4') ? 4 : 3, L = [], add = k => { const g = GOAL[k]; if (L.length < n && g && !L.some(x => x.id === k) && this.lv >= (g[2] || 1)) L.push({ id: k, t: g[0], n: g[1] + (this.lv >= 6 && g[1] > 1 ? 1 : 0), k: 0 }); }; /* two goals from the assignment, the rest from everyday work */ const own = [...new Set(F.goals)]; for (const k of own.slice(0, 2)) add(k); for (const k of rnd.shuffle([...own.slice(2), 'calls', 'talk', 'street'])) add(k); sh.duty = { focus: FOCUS[id] ? id : 'general', goals: L, cp: 100, dp: 0, low: 0 }; career.d.focus = sh.duty.focus; },
  // ------------------------------------------------------------- how it bends the game
  weight(d) { const F = this.focus; return F.calls[d.id] ?? F.rest; }, get gap() { return this.focus.gap; }, get street() { return this.focus.street; }, event(k) { return this.focus.ev?.[k] ?? 1; },
  // ------------------------------------------------------------- points
  earn(n) { const s = this.now, a = this.lv; void this.dp; if (s && this.mine.includes(s.focus)) n = Math.round(n * 1.25); career.d.dp += n; if (s) s.dp += n; const b = this.lv; if (b > a) this.up.push(b); return n; },
  /** one step towards a goal */
  did(k, by = 1) { const s = this.now, g = s?.goals.find(g => g.id === k); if (!g || g.k >= g.n) return; g.k = Math.min(g.n, g.k + by); if (g.k >= g.n) { const m = this.has('bonus') ? 2 : 1; this.earn(40); career.reward(400 * m, 'เป้าหมายประจำวัน: ' + g.t); audio.ui('ok'); hud.toast(`เป้าหมายสำเร็จ: ${g.t} · +40 แต้มงาน`, 'good', 5); if (s.goals.every(g => g.k >= g.n)) { this.earn(60); career.reward(800 * m, 'ทำเป้าหมายประจำวันครบทุกข้อ'); hud.toast('ทำเป้าหมายประจำวันครบทุกข้อ · +60 แต้มงาน', 'good', 6); } } if (!G.cad?.active && !G.cad?.offered) G.shift?.patrolObj?.(); },
  /** lines for the task list */
  lines() { const s = this.now; return s ? s.goals.map(g => [`${g.t}${g.n > 1 ? ` ${g.k}/${g.n}` : ''}`, g.k >= g.n]) : []; },
  /** conduct: a hundred at the start of the watch; mistakes take it down, good work brings a little back */
  conduct(cat, pts, why) { const s = this.now; if (!s || !['safety', 'law', 'community', 'driving'].includes(cat)) return; const a = s.cp; s.cp = clamp(a + (pts < 0 ? pts * 2.5 : pts * .5), 0, 100); for (const [at, n, t] of [[50, 1, 'ความประพฤติเหลือครึ่งเดียว ถ้าหมดจะถูกเรียกกลับสถานี'], [25, 2, 'ความประพฤติต่ำมาก ผู้กองกำลังจับตาดู']]) if (s.cp <= at && s.low < n) { s.low = n; hud.toast(t, 'warn', 6); } if (s.cp <= 0 && !s.out) { s.out = why; } },
  update() {
    const s = this.now; if (!s || G.busy || G.place !== 'world') return; const free = !G.cad.active && !G.cad.offered && !G.pur && !G.prisoner;
    if (s.out && !s.sent && free && !G.input.ui) { s.sent = 1; career.offend(2, 'ความประพฤติหมดระหว่างกะ: ' + s.out); G.shift.recall(); }
    if (this.up.length && free && !G.input.ui && !(G.t < (this.upT || 0))) { const n = this.up.pop(); this.up.length = 0; this.upT = G.t + 9; const L = OPEN.filter(o => o[1] === n); audio.ui('up'); hud.big(`ระดับงานสายตรวจ ${n}`, 'ผลงานของคุณปลดล็อกงานใหม่', L.length ? `<ul>${L.map(o => `<li class="g">${o[2]}</li>`).join('')}</ul>` : '', 'good', 8); }
  },
  /** end of watch: what the captain writes down about it */
  close() { const s = this.now; if (!s) return null; const all = s.goals.length && s.goals.every(g => g.k >= g.n); let bonus = 0; if (s.cp >= 95) { bonus = 600; career.pay(bonus, 'โบนัสความประพฤติดีเยี่ยม', true); this.earn(25); } return { focus: this.focus.th, goals: s.goals.map(g => [`${g.t}${g.n > 1 ? ` ${g.k}/${g.n}` : ''}`, g.k >= g.n]), all, cp: this.cp, dp: s.dp, bonus, lv: this.lv, tot: this.dp, next: NEED[this.lv] || null }; },
};
G.duty = duty;
// ------------------------------------------------------------- what counts
on('mark', (cat, pts, why) => duty.conduct(cat, pts, why));
on('ticket', o => { if (!o.ok) return; duty.earn(FREE.ticket); duty.did('ticket'); if (o.photo) duty.did('photo'); }); on('clamped', p => { if (p?.tk?.ok !== false) duty.did('clear'); }); on('towed', (p, ok) => ok && duty.did('clear'));
on('contact', (a, pts) => { if (pts > 0) { duty.earn(3); duty.did('talk'); } }); on('visit', () => { duty.earn(8); duty.did('visit'); }); on('evidence', () => { duty.earn(2); duty.did('evid'); }); on('report', ok => { if (ok) { duty.earn(12); duty.did('report'); } });
on('callDone', (S, rec) => {
  const id = S.def.id, neg = rec.marks.filter(m => m.pts < 0), sum = rec.marks.reduce((a, m) => a + m.pts, 0), good = S.arrests.some(a => a.ok !== false); if (id === 'step') return; if (id === 'stop') { if (sum > 0 && !neg.some(m => m.pts <= -4)) duty.did('stop'); if (S.cites.length) duty.did('cite'); rec.dp = duty.earn(sum > 0 ? FREE.stop : 4); }
  else if (id === 'street') { if (sum > 0) duty.did('street'); rec.dp = duty.earn(sum > 0 ? FREE.street : 3); } else { duty.did('calls'); if (!neg.length) duty.did('clean'); if (id === 'collision' && (S.v.shots || S.has('skid', 'dmg'))) duty.did('crash'); rec.dp = duty.earn(Math.round((S.def.pri === 1 ? 34 : S.def.pri === 2 ? 26 : 18) * clamp(.5 + sum * .04, .3, 1.4))); }
  if (good && !S.arrests.some(a => a.ok === false)) duty.did('arrest');
});
