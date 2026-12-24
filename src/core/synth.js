// Loops made in code: music leaking out of bars, cicadas. Each returns { b: AudioBuffer, sec, r: loudness in dB RMS }
const RATE = 22050, TAU = Math.PI * 2;
function loop(ac, sec, make) { const n = Math.round(sec * RATE), b = ac.createBuffer(1, n, RATE), d = b.getChannelData(0); make(d, n); let s = 0, p = 0; for (let i = 0; i < n; i++) { s += d[i] * d[i]; p = Math.max(p, Math.abs(d[i])); } const k = .8 / (p || 1); for (let i = 0; i < n; i++) d[i] *= k; return { b, sec, r: 20 * Math.log10(Math.sqrt(s / n) * k) }; }
/** add a voice at t seconds, wrapping round the end so the loop has no seam */
const put = (d, n, t, sec, f) => { const a = Math.round(t * RATE), m = Math.round(sec * RATE); for (let i = 0; i < m; i++) d[(a + i) % n] += f(i / RATE, i / m); };
const hz = m => 440 * Math.pow(2, (m - 69) / 12), saw = p => 2 * (p % 1) - 1;
const kick = (d, n, t, v = 1) => { let p = 0; put(d, n, t, .3, (s, k) => { p += (44 + 110 * Math.exp(-s * 34)) / RATE; return Math.sin(TAU * p) * Math.exp(-s * 11) * (1 - k) * v; }); };
const hiss = (d, n, t, sec, v, dec) => { let q = 0; put(d, n, t, sec, (s, k) => { const w = Math.random() * 2 - 1, h = w - q; q = w; return h * Math.exp(-s * dec) * (1 - k) * v; }); };
/** soft saw through a one-pole low pass: bass and chords as heard from the street */
const syn = (d, n, t, sec, m, v, cut, dec = 3) => { const f = hz(m), a = 1 - Math.exp(-TAU * cut / RATE); let y = 0; put(d, n, t, sec, (s, k) => { y += (saw(f * s) + saw(f * 1.006 * s + .3) - y * 2) * a * .5; return y * Math.min(1, s * 90) * Math.exp(-s * dec) * Math.min(1, (1 - k) * 12) * v; }); };
const CH = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]];
/** four on the floor, 124 bpm */
const club = ac => { const B = 60 / 124; return loop(ac, B * 32, (d, n) => { for (let i = 0; i < 32; i++) { const c = CH[i >> 3], t = i * B; kick(d, n, t, 1); hiss(d, n, t + B / 2, .07, .12, 50); if (i % 2) hiss(d, n, t, .14, .2, 24); for (const o of [.5, .75]) syn(d, n, t + B * o, B * .3, c[0] - 24 + (i % 8 === 7 ? 3 : 0), .55, 420, 5); if (i % 4 === 0 || i % 4 === 3 || i % 8 === 6) for (const m of c) syn(d, n, t + (i % 4 === 3 ? B / 2 : 0), B * .5, m + 12, .11, 1500, 6); } }); };
/** easy live band, 92 bpm, chords on the off beat */
const band = ac => { const B = 60 / 92; return loop(ac, B * 32, (d, n) => { const W = [0, 7, 5, 0, 3, 7, 10, 7]; for (let i = 0; i < 32; i++) { const c = CH[[0, 3, 1, 2][i >> 3]], t = i * B; if (i % 4 === 0 || i % 4 === 2) kick(d, n, t, .8); if (i % 4 === 2) hiss(d, n, t, .16, .26, 20); for (const o of [0, .5]) hiss(d, n, t + B * o, .05, .06, 60); for (const m of c) syn(d, n, t + B / 2, B * .22, m + 12, .16, 2100, 9); syn(d, n, t, B * .8, c[0] - 24 + (i % 4 === 3 ? 7 : 0), .6, 360, 2.2); if (i % 8 > 1) syn(d, n, t + (i % 3 ? 0 : B / 2), B * .55, c[0] + 12 + W[(i * 5 + (i >> 3)) % 8], .12, 1700, 3); } }); };
/** cicadas in the midday heat */
const cicada = ac => loop(ac, 8, (d, n) => { for (const [f, r, v, w] of [[4300, 82, .5, 1], [5150, 97, .35, 2], [6100, 121, .22, 3]]) { let a = 0; const F = Math.round(f * 8) / 8; for (let i = 0; i < n; i++) { const s = i / RATE; a = a * .9 + (Math.random() - .5) * .25; d[i] += Math.sin(TAU * F * s + a * 2) * (.35 + .65 * Math.pow(.5 + .5 * Math.sin(TAU * r * s), 2)) * (.55 + .45 * Math.sin(TAU * w * s / 8 + w)) * v; } } });
export const SYNTH = { club, band, cicada };
