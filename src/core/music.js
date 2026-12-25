// Background score: picks a mood from what is happening, crossfades, and leaves room for the city between tracks
import { G, on } from './ctx.js'; import { audio, BASE } from './audio.js'; import { rnd } from './util.js';
// mood: [tracks, level, fade-in seconds, quiet gap after a track (0 = keep playing)]
const MOOD = {
  title: [['impact_prelude'], 1.5, 2.5, 0], home: [['dream_culture', 'comfortable_mystery', 'clean_soul'], .48, 4, [18, 50]], station: [['stay_the_course', 'beauty_flow'], .3, 4, [20, 60]],
  day: [['on_the_ground', 'deadly_roulette', 'beauty_flow', 'rising_tide', 'stay_the_course'], .34, 6, [50, 150]], night: [['night_on_the_docks_piano', 'night_on_the_docks_sax', 'late_night_radio', 'half_mystery', 'clean_soul'], .34, 6, [50, 150]],
  code3: [['crypto', 'static_motion', 'i_can_feel_it_coming'], .5, 3, 0], tense: [['long_note_three', 'static_motion', 'half_mystery'], .42, 4, 0], pursuit: [['chase_pulse_faster', 'chase_pulse', 'exit_the_premises'], .8, .8, 0], fight: [['industrial_cinematic', 'exit_the_premises'], .85, .8, 0],
  sad: [['heartbreaking', 'man_down', 'impact_lento'], .42, 4, [25, 60]], end: [['impact_moderato', 'impact_andante'], .95, 3, 0],
};
const HEAVY = /^(welfare|overdose|crisis|lostchild)$/; let cur = null, mood = null, wait = 0, tick = 0, hold = null; const last = {};
function start(m) { const [T, lv, fade] = MOOD[m]; const pool = T.length > 1 ? T.filter(t => t !== last[m]) : T, n = last[m] = rnd.pick(pool); const el = new Audio(BASE + `music/${n}.ogg`); el.preload = 'auto'; el.loop = MOOD[m][3] === 0; const g = audio.gain(0, audio.bus.score); const src = audio.ac.createMediaElementSource(el); src.connect(g); const c = { el, g, src, m, n }; el.onended = () => { if (cur === c) { cur = null; const q = MOOD[m][3]; wait = rnd.range(q[0], q[1]); } src.disconnect(); }; el.play().then(() => audio.ramp(g.gain, lv, fade / 3)).catch(e => { console.warn('music', n, e.message); if (cur === c) { cur = null; wait = 20; } }); return c; }
function fadeOut(c, sec) { audio.ramp(c.g.gain, 0, sec / 3); c.el.onended = null; setTimeout(() => { c.el.pause(); c.src.disconnect(); c.g.disconnect(); c.el.removeAttribute('src'); c.el.load(); }, sec * 1000 + 300); }
export const music = {
  get now() { return cur && { track: cur.n, mood: cur.m, level: cur.g.gain.value, t: cur.el.currentTime }; }, get mood() { return mood; },
  /** ask for a mood outright (end of the watch, a bad night); null hands control back */
  force(m, sec) { hold = m ? [m, sec ? G.t + sec : 1e9] : null; tick = 0; },
  want() {
    if (!G.started) return 'title'; if (hold) { if (G.t < hold[1]) return hold[0]; hold = null; } if (G.place === 'home') return (G.life?.stress || 0) > .7 ? 'sad' : 'home'; if (G.place === 'station') return 'station'; if (G.pur) return 'pursuit'; if (G.force?.list.length) return 'fight'; const S = G.cad?.active;
    if (S?.arrived && !S.done) { if (HEAVY.test(S.def.id || '')) return 'sad'; if (S.def.pri === 1 || S.hot) return 'tense'; } else if (S && (S.def.pri === 1 || G.drive?.siren)) return 'code3'; const h = G.min / 60 % 24; return h > 6 && h < 18.8 ? 'day' : 'night';
  },
  update(dt) {
    if (!audio.ready || (tick -= dt) > 0) return; tick = .25; const s = G.set; if (!(s.musicVol > 0) || !(s.vol > 0)) { if (cur) { fadeOut(cur, .5); cur = null; } return; } const m = this.want(); audio.ramp(audio.bus.score.gain, G.tunes?.on ? 0 : audio.talking ? .5 : 1, .18); /* dips a little while somebody talks */
    if (m !== mood) { const soft = MOOD[m][3] !== 0; const same = cur && MOOD[m][0].includes(cur.n) && soft && cur.m !== m; mood = m; if (same) { cur.m = m; audio.ramp(cur.g.gain, MOOD[m][1], 1); return; } if (cur) { fadeOut(cur, m === 'pursuit' || m === 'fight' ? 1.6 : 5); cur = null; } wait = m === 'day' || m === 'night' ? rnd.range(6, 25) : m === 'home' || m === 'station' ? 1.5 : 0; }
    if (!cur) { wait -= .25; if (wait <= 0) cur = start(m); }
  },
  stop() { if (cur) { fadeOut(cur, 1); cur = null; } mood = null; },
};
on('quit', () => { hold = null; }); window.MU = music;
