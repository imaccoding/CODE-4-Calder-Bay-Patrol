// Test helper: plays the game in real time and measures every sound bus. Not part of the build.
import { G } from '../core/ctx.js'; import { audio } from '../core/audio.js';
const zz = ms => new Promise(r => setTimeout(r, ms)), dB = x => +(10 * Math.log10(x + 1e-12)).toFixed(1); let A = null;
export const meter = {
  init() { if (A) return; audio.keep = true; A = {}; for (const [k, n] of Object.entries({ ...audio.bus, out: audio.out })) { if (!n?.connect) continue; const a = audio.ac.createAnalyser(); a.fftSize = 8192; n.connect(a); A[k] = { a, b: new Float32Array(8192) }; } },
  /** step the game at real speed for some seconds; returns mean, loud part and peak level (dBFS) per bus */
  async run(sec, f) { this.init(); const S = window.S; S.stop = true; const R = {}, t0 = performance.now(); let last = t0, q = 0; while (performance.now() - t0 < sec * 1000) { const n = performance.now(), dt = Math.min(.05, (n - last) / 1000); last = n; f?.((n - t0) / 1000, dt); G.step(dt); if (n - q > 150) { q = n; for (const k in A) { const { a, b } = A[k]; a.getFloatTimeDomainData(b); let e = 0, p = 0; for (const v of b) { e += v * v; const m = Math.abs(v); if (m > p) p = m; } (R[k] ||= { e: [], p: 0 }).e.push(e / b.length); R[k].p = Math.max(R[k].p, p); } } await zz(12); } S.stop = false; const out = {}; for (const k in R) { const e = R[k].e.sort((a, b) => a - b); const m = e.reduce((a, b) => a + b, 0) / e.length; if (m > 1e-10) out[k] = `${dB(m)} / ${dB(e[Math.floor(e.length * .95)])} pk ${dB(R[k].p ** 2)}`; } return out; },
};
window.meter = meter;
