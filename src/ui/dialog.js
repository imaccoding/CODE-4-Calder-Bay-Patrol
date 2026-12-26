// Conversation, radio, phone and choice lists: one menu in the top left corner, worked with the mouse, the arrow keys or the numbers. Everything resolves to promises so scene scripts read top to bottom.
import { G, on } from '../core/ctx.js'; import { el, esc, clamp } from '../core/util.js'; import { input } from '../core/input.js'; import { audio } from '../core/audio.js'; import { hud, root } from './hud.js'; import { voice } from '../core/voice.js';
const TABS = [['talk', 'สนทนา'], ['check', 'ตรวจสอบ'], ['act', 'ปฏิบัติการ']]; const wait = s => new Promise(r => setTimeout(r, G.fast ? 0 : s * 1000)); const kb = (k, t) => `<span><kbd>${k}</kbd>${t}</span>`;
/** the menu itself. rows: { t text, s second line, r right side, n number, c classes }; go(i) is called for the chosen row */
const menu = (id, go) => ({
  el: root.appendChild(Object.assign(el('div', 'mnu'), { id })), at: 0,
  paint({ title, sub = '', head = '', tabs = '', lead = '', list = [], rows, keys }) {
    this.n = rows.length; this.at = clamp(this.at, 0, Math.max(0, this.n - 1)); const y = this.el.querySelector('.ml')?.scrollTop || 0; this.el.innerHTML = `<header><h3>${esc(title)}</h3>${head}</header><div class="mt">${tabs || `<b>${esc(sub)}</b>`}<span class="ct"></span></div>${lead ? `<p class="mp">${esc(lead)}${list.map(([c, t]) => `<span class="cd ${c}">${esc(t)}</span>`).join('')}</p>` : ''}<div class="ml">${rows.map((r, i) => `<button data-i="${i}" class="mi ${r.c || ''}"><span class="n">${r.n ?? ''}</span><span class="t">${esc(r.t)}${r.s ? `<small>${esc(r.s)}</small>` : ''}</span>${r.r ? `<span class="r">${esc(r.r)}</span>` : ''}</button>`).join('')}</div><footer>${keys}</footer>`;
    this.b = [...this.el.querySelectorAll('.mi')]; this.b.forEach((b, i) => { b.onclick = () => { this.at = i; go(i); }; b.onmousemove = () => { if (this.at !== i) this.move(i, 1); }; }); this.el.querySelector('.ml').scrollTop = y; this.el.classList.toggle('tall', this.el.offsetHeight > innerHeight * .5); this.move(this.at, 1);
  },
  move(i, quiet) { if (!this.n) return; this.at = (i + this.n) % this.n; this.b.forEach((b, k) => b.classList.toggle('sel', k === this.at)); this.el.querySelector('.ct').textContent = `${this.at + 1} / ${this.n}`; if (!quiet) { this.b[this.at].scrollIntoView({ block: 'nearest' }); audio.ui('tick'); } },
  key(c) { if (c === 'ArrowDown' || c === 'KeyS') this.move(this.at + 1); else if (c === 'ArrowUp' || c === 'KeyW') this.move(this.at - 1); else if (c === 'Enter' || c === 'NumpadEnter' || c === 'KeyE') go(this.at); else return false; return true; }, off() { this.el.remove(); },
});
export const dlg = {
  el: null, open: false, tab: 'talk', skip: false,
  /** who: {name, sub, tension()} ; get(): option list; onPick(opt) */
  start(who, get, pick, close) { this.who = who; this.get = get; this.pick = pick; this.closeCb = close; this.tab = 'talk'; if (!this.open) input.open(); this.open = true; this.m?.off(); this.m = menu('dlg', i => this.choose(i === this.cur.length ? -1 : i)); this.el = this.m.el; this.busy = false; this.paint(); },
  paint() {
    if (!this.open) return; const L = this.opts = this.get().filter(Boolean); const has = t => L.some(o => (o.g || 'talk') === t); if (!has(this.tab)) this.tab = TABS.map(t => t[0]).find(has) || 'talk'; const cur = this.cur = L.filter(o => (o.g || 'talk') === this.tab); const w = this.who; const tn = clamp(w.tension?.() ?? 0, 0, 100); if (this.pt !== this.tab) { this.pt = this.tab; this.m.at = 0; }
    this.m.paint({ title: w.name(), head: `<span>${esc(w.sub?.() || '')}</span>${w.tension ? `<div class="ten" title="ระดับความตึงเครียด"><em>ความตึงเครียด</em><i><u style="width:${tn}%;background:${tn > 70 ? 'var(--red)' : tn > 40 ? 'var(--amber)' : 'var(--green)'}"></u></i></div>` : ''}`, tabs: TABS.filter(t => has(t[0])).map(t => `<button data-t="${t[0]}" class="${t[0] === this.tab ? 'on' : ''}">${t[1]}</button>`).join(''), rows: [...cur.map((o, i) => ({ n: i < 9 ? i + 1 : '', t: o.th, s: o.sub, c: `${o.warn ? 'warn' : ''} ${o.good ? 'good' : ''} ${o.used ? 'used' : ''}` })), { n: 0, t: 'จบการสนทนา', c: 'end' }], keys: kb('↑↓', 'เลือก') + kb('Enter', 'พูด') + kb('Tab', 'สลับหมวด') + kb('Esc', 'จบ') });
    this.el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.paint(); }); this.el.classList.toggle('busy', !!this.busy);
  },
  async choose(i) { if (this.busy) { this.skip = true; return; } if (i < 0) return this.end(); const o = this.cur[i]; if (!o) return; audio.ui('tick'); this.busy = true; this.el?.classList.add('busy'); try { await this.pick(o); } catch (e) { console.error(e); } this.busy = false; if (this.ending) { this.ending = false; return this.end(); } if (this.open) this.paint(); },
  end() { if (!this.open) return; this.open = false; this.m?.off(); this.m = this.el = null; input.close(); hud.sub(); const c = this.closeCb; this.closeCb = null; c?.(); },
  key(c) { if (!this.open) { if (this.lineOn > 0 && (c === 'Space' || c === 'Enter') && !G.player?.car && !input.ui) { this.skip = true; return true; } return false; } if (this.busy) { if (['Space', 'Enter', 'KeyE'].includes(c)) this.skip = true; return true; } if (c === 'Escape' || c === 'Digit0') this.end(); else if (c === 'Tab') { const T = TABS.map(t => t[0]).filter(t => this.opts.some(o => (o.g || 'talk') === t)); this.tab = T[(T.indexOf(this.tab) + 1) % T.length]; this.paint(); } else if (/^(Digit|Numpad)[1-9]$/.test(c)) this.choose(+c.slice(-1) - 1); else this.m.key(c); return true; },
  /** show one spoken line and wait until it has been read (or skipped) */
  async line(name, text, npc, sec, a) { if (!text) return; const v = voice.line(name, text, a), rd = sec ?? clamp(1.1 + text.length * .052, 1.6, 9), t = v ? Math.max(v + .35, Math.min(rd * .85, v + 2.2)) : rd; if (v && a) a.say?.(v); this.skip = false; this.lineOn = (this.lineOn || 0) + 1; hud.sub(name, text, t + .5, npc); const end = performance.now() + (G.fast ? 0 : t * 1000); while (performance.now() < end && !this.skip) await wait(.05); this.lineOn--; if (this.skip) { voice.stop(); await wait(.08); } },
};
export const radioMenu = {
  open: false, start(title, get) { if (this.open || input.ui) return; this.open = true; input.open(); [this.title, this.sub] = title.split(' · '); this.get = get; this.m = menu('rw', i => this.choose(i)); this.el = this.m.el; this.paint(); },
  paint() { const L = this.L = this.get().filter(Boolean); this.m.paint({ title: this.title, sub: this.sub || 'เลือกรายการ', rows: L.map((o, i) => ({ n: i < 9 ? i + 1 : i === 9 ? 0 : '', t: o.th, r: o.en })), keys: kb('↑↓', 'เลือก') + kb('Enter', 'ตกลง') + kb('Esc', 'ปิด') }); },
  choose(i) { const o = this.L[i]; if (!o) return; audio.ui('tick'); if (o.sub) { this.sub = this.title; this.title = o.th; this.get = o.sub; this.m.at = 0; return this.paint(); } this.end(); o.fn(); }, end() { if (!this.open) return; this.open = false; this.m.off(); input.close(); },
  key(c) { if (!this.open) return false; if (c === 'Escape' || c === 'KeyR') this.end(); else if (/^(Digit|Numpad)[0-9]$/.test(c)) this.choose((+c.slice(-1) + 9) % 10); else this.m.key(c); return true; },
};
on('key', c => { dlg.key(c) || radioMenu.key(c) || (c === 'KeyR' && !input.ui && !G.busy && (G.onDuty ? G.cad.open() : G.phone.toggle())); });
/** modal single- or multi-choice list; resolves to id, array of ids, or null */
export function pick(title, items, o = {}) {
  return new Promise(res => {
    input.open(); const sel = new Set(o.sel || []), N = items.length; const done = v => { removeEventListener('keydown', kd, true); m.off(); input.close(); res(v); };
    const go = i => { if (i >= N) return done(o.multi && i === N ? [...sel] : null); const t = items[i]; audio.ui('tick'); if (!o.multi) return done(t.id); sel.has(t.id) ? sel.delete(t.id) : sel.add(t.id); paint(); };
    const m = menu('pk', go), paint = () => m.paint({ title, sub: o.multi ? `เลือกแล้ว ${sel.size} ข้อ` : 'เลือกหนึ่งข้อ', lead: o.lead, list: o.list, rows: [...items.map((t, i) => ({ n: i < 9 ? i + 1 : '', t: t.t, s: t.s, c: o.multi ? 'ck ' + (sel.has(t.id) ? 'on' : '') : '' })), ...(o.multi ? [{ t: 'ยืนยัน', c: 'end ok' }] : []), ...(o.noCancel ? [] : [{ t: 'ยกเลิก', c: 'end' }])], keys: kb('↑↓', 'เลือก') + kb('Enter', o.multi ? 'ติ๊ก / ยืนยัน' : 'ตกลง') + (o.noCancel ? '' : kb('Esc', 'ยกเลิก')) });
    const kd = k => { const c = k.code, d = /^(Digit|Numpad)([1-9])$/.exec(c); if (c === 'Escape') { if (!o.noCancel) done(null); } else if (d) { if (items[+d[2] - 1]) { m.at = +d[2] - 1; go(m.at); } } else if (!m.key(c)) return; k.stopPropagation(); k.preventDefault(); };
    addEventListener('keydown', kd, true); paint(); G.auto?.(title, items, o, done);
  });
}
