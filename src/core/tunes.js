// The car radio: ten stations that go on whether anybody listens or not. Six are played live by a small band (band.js), four play records
import { G, on, emit } from './ctx.js'; import { audio, BASE } from './audio.js'; import { song } from './band.js'; import { rnd } from './util.js'; import { save } from './save.js';
export const STATIONS = [
  { id: 'pop', f: '95.5', th: 'สยามซิตี้ เอฟเอ็ม', g: 'ซิตี้ป๊อป', c: '#ff5fa2', band: 'pop' }, { id: 'luk', f: '103.0', th: 'ลูกทุ่งมหานคร', g: 'ลูกทุ่ง', c: '#f2b632', band: 'luk' }, { id: 'mor', f: '101.5', th: 'แซ่บอีสาน', g: 'หมอลำซิ่ง', c: '#ff7a2f', band: 'mor' }, { id: 'reggae', f: '92.0', th: 'เกาะชิล เรดิโอ', g: 'เร็กเก้', c: '#4fc46b', band: 'reggae' }, { id: 'house', f: '106.5', th: 'Klub 106', g: 'เฮาส์', c: '#8d6bff', band: 'house' }, { id: 'lofi', f: '98.0', th: 'กะดึก Lo-fi', g: 'โลไฟ', c: '#6fa8dc', band: 'lofi' },
  { id: 'jazz', f: '97.0', th: 'Blue Night', g: 'แจ๊ส', c: '#3d7bd9', rec: [['night_on_the_docks_sax', 'Night on the Docks (Sax)'], ['late_night_radio', 'Late Night Radio'], ['night_on_the_docks_piano', 'Night on the Docks (Piano)'], ['deadly_roulette', 'Deadly Roulette'], ['comfortable_mystery', 'Comfortable Mystery']] },
  { id: 'synth', f: '88.5', th: 'Neon Drive', g: 'ซินธ์เวฟ', c: '#2fd3d8', rec: [['crypto', 'Crypto'], ['i_can_feel_it_coming', 'I Can Feel It Coming'], ['static_motion', 'Static Motion'], ['half_mystery', 'Half Mystery'], ['chase_pulse', 'Chase Pulse']] },
  { id: 'action', f: '104.5', th: 'แอ็กชัน 104.5', g: 'ร็อกและแอ็กชัน', c: '#e5483f', rec: [['exit_the_premises', 'Exit the Premises'], ['chase_pulse_faster', 'Chase Pulse Faster'], ['industrial_cinematic', 'Industrial Cinematic'], ['on_the_ground', 'On the Ground'], ['rising_tide', 'Rising Tide'], ['man_down', 'Man Down']] },
  { id: 'classic', f: '99.5', th: 'คลาสสิก 99.5', g: 'เปียโนและออร์เคสตรา', c: '#d9c9a3', rec: [['impact_prelude', 'Impact Prelude'], ['heartbreaking', 'Heartbreaking'], ['impact_andante', 'Impact Andante'], ['beauty_flow', 'Beauty Flow'], ['dream_culture', 'Dream Culture'], ['impact_moderato', 'Impact Moderato'], ['impact_lento', 'Impact Lento']] }];
const N = 7, epoch = performance.now() / 1000 - rnd.range(2000, 9000), clock = () => performance.now() / 1000 - epoch; let out, hp, lp, live = null, last = 0;
const songs = {}; let worker = null, keys = 0; const list = s => songs[s.id] ||= Array.from({ length: N }, (_, i) => song(s.band, i));
function chain() { if (out) return; out = audio.gain(0); lp = audio.filt('lowpass', 15000, .5, out); hp = audio.filt('highpass', 30, .5, lp); out.connect(audio.bus.tunes); }
/** a player for one station: joins in the middle, as a radio does */
function tuneIn(s) {
  chain(); const g = audio.gain(0, hp), ac = audio.ac, P = { s, g, now: null }; audio.ramp(g.gain, 1, .12);
  if (s.band) {
    const L = list(s), total = L.reduce((a, q) => a + q.len, 0), key = ++keys; let p = (clock() + s.f * 31) % total, i = 0; while (p > L[i].len) { p -= L[i].len; i++; } let b = Math.floor(p / L[i].bar), t = 0, wait = 3, cur = i; const Q = [], W = worker ||= new Worker(new URL('./band.worker.js', import.meta.url), { type: 'module' }); P.name = () => ({ t: L[cur].title, by: L[cur].by });
    W.onmessage = e => { const m = e.data; if (m.k !== key) return; wait--; const B = ac.createBuffer(2, m.l.length, m.rate), n = ac.createBufferSource(); B.copyToChannel(m.l, 0); B.copyToChannel(m.r, 1); n.buffer = B; n.connect(g); if (t < ac.currentTime + .02) t = ac.currentTime + .06; n.start(t); Q.push([t, m.i, m.b]); t += m.l.length / m.rate; }; W.postMessage({ k: key, style: s.band, i, b, n: N, more: wait });
    /* always about three bars in hand */ P.tick = () => { while (Q.length && Q[0][0] <= ac.currentTime) { const q = Q.shift(); if (q[1] !== cur) { cur = q[1]; emit('tune', s, P.name()); } } if (Q.length + wait < 3) { wait++; W.postMessage({ n: N, more: 1 }); } }; P.stop = () => { W.onmessage = null; };
  } else {
    let i = Math.floor(clock() / 170 + s.f * 7) % s.rec.length, el, src; const start = join => { el = new Audio(BASE + `music/${s.rec[i][0]}.ogg`); el.preload = 'auto'; src = ac.createMediaElementSource(el); src.connect(audio.gain(.85, g)); if (join) el.onloadedmetadata = () => { if (el.duration > 40) el.currentTime = clock() % 170 / 170 * (el.duration - 25); }; el.onended = () => { src.disconnect(); i = (i + 1) % s.rec.length; start(); emit('tune', s, P.name()); }; el.play().catch(e => console.warn('radio', e.message)); }; P.name = () => ({ t: s.rec[i][1], by: 'Kevin MacLeod' }); start(true); P.tick = () => {}; P.stop = () => { const e = el, q = src; e.onended = null; setTimeout(() => { e.pause(); q.disconnect(); e.removeAttribute('src'); e.load(); }, 500); };
  }
  return P;
}
const drop = () => { if (!live) return; audio.ramp(live.g.gain, 0, .07); live.stop(); const g = live.g; setTimeout(() => g.disconnect(), 900); live = null; };
export const tunes = {
  STATIONS, foot: false,
  get sel() { return G.set.tune ?? -1; }, get station() { return STATIONS[this.sel] || null; }, get on() { return !!live; }, get now() { return live?.name() || null; },
  /** which station is chosen; -1 is off. Heard in any vehicle, and on foot while the phone plays it */
  pick(i, quiet) { G.set.tune = i; save.settings(G.set); if (i < 0) this.foot = false; else if (!G.player.car) this.foot = true; if (!quiet && audio.ready) { audio.burst?.({ f: 1800, q: .5, d: .16, v: .05 }); } last = 0; this.update(0); emit('tune', this.station, this.now); },
  step(d) { const n = STATIONS.length + 1; this.pick((this.sel + 1 + d + n) % n - 1); },
  want() { if (!G.started || !(G.set.vol > 0) || !((G.set.tuneVol ?? .7) > 0)) return null; const c = G.player.car; return c ? c.engine === false && !c.bike ? null : this.station : this.foot ? this.station : null; },
  update() {
    if (!audio.ready) return; const w = this.want(); if (w !== (live?.s || null)) { drop(); if (w) live = tuneIn(w); } if (!live) return; live.tick(); const t = performance.now(); if (t - last < 120) return; last = t;
    const p = G.player, c = p.car, inside = c && !c.bike && p.carView > 0, lv = (c ? inside ? 1 : .8 : .5) * (audio.talking ? .3 : 1) * (G.paused ? .35 : 1); audio.ramp(out.gain, lv, .16); audio.ramp(hp.frequency, c ? c.bike ? 180 : 30 : 420, .2); audio.ramp(lp.frequency, c ? inside ? 15000 : 9500 : 7000, .2);
  },
};
G.tunes = tunes; on('quit', () => { tunes.foot = false; drop(); });
on('key', k => { if ((k === 'Comma' || k === 'Period') && G.started && !G.input.ui && !G.busy && (G.player.car || tunes.foot)) tunes.step(k === 'Period' ? 1 : -1); });
