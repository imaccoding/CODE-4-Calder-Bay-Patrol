// Automatic resolution. Fewer pixels only help when the graphics card is what holds the picture back, so the card is asked how long it really worked
/** how long the card is busy with one picture. Every pass is timed by itself: from the first to the last would also count the time the card waits for the processor */
export class GpuClock {
  constructor(r) {
    this.b = r.backend; this.on = false; this.L = []; this.S = []; this.known = this.b.hasTimestamp !== false;
    for (const k of ['beginRender', 'beginCompute']) { const f = this.b[k].bind(this.b); this.b[k] = (...a) => { if (!this.on) return f(...a); const t = this.b.beginTimer(), o = f(...a); this.L.push(this.b.endTimer(t)); return o; }; }
  }
  /** draw one picture with f; the answer arrives a few pictures later */
  time(f) { if (!this.known) return f(); this.on = true; this.L = []; try { f(); } finally { this.on = false; } Promise.all(this.L).then(A => { if (A.length && A.every(Boolean)) this.S.push(A.reduce((s, q) => s + q.delta, 0)); }); }
  /** the usual time since the last call in ms, or null when the card cannot tell */
  take() { const A = this.S.sort((a, b) => a - b), n = A.length; this.S = []; return n ? A[n >> 1] : null; }
}
const STEP = .08, AIM = 15, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** once a second: k is the share of the full resolution that should be drawn, never below min */
export class AutoRes {
  constructor() { this.k = 1; this.min = .62; this.slow = this.easy = 0; this.wait = 0; this.hold = 20; this.f0 = 0; this.t = 0; this.up = -1e9; }
  /** fps, and the card's time a picture in ms (null = not known); true when k has changed */
  tick(fps, gpu) {
    this.t++; const ms = 1000 / fps, k0 = this.k; if (gpu == null) { this.blind(fps); return this.k !== k0; } this.wait--;
    /* the processor and the card take turns for part of every picture, so the card holds things up well before it is busy all the time */ const tied = fps < 56 && gpu > AIM * 1.1 && gpu > ms * .42; this.slow = tied ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow >= 2 && this.k > this.min) { /* go straight to about the size the card can manage */ this.k = Math.max(this.min, Math.round(this.k * clamp(Math.sqrt(AIM / gpu), .7, .94) * 100) / 100); this.slow = this.easy = 0; if (this.t - this.up < 40) this.hold = Math.min(240, this.hold * 2); this.wait = this.hold; return true; }
    /* room again (a quieter street, or the processor was the slow one all along): give the pixels back, one step at a time */ const n = Math.min(1, this.k + STEP), next = gpu * (n / this.k) ** 2; this.easy = this.k < 1 && next < Math.max(AIM * .85, ms * .4) ? this.easy + 1 : 0;
    if (this.easy >= 6 && this.wait <= 0) { this.k = n > .985 ? 1 : Math.round(n * 100) / 100; this.easy = 0; this.wait = 6; this.up = this.t; return true; } return false;
  }
  /** no clock on this card: try fewer pixels, and take it back for good if they do not help */
  blind(fps) { if (this.f0 < 0) return; this.slow = fps < 50 ? this.slow + 1 : Math.max(0, this.slow - 1); if (this.slow < 3 || this.k <= this.min) return; if (this.k > .99) this.f0 = fps; if (this.k < .85 && fps < this.f0 * 1.06) { this.k = 1; this.f0 = -1; } else this.k = Math.max(this.min, this.k - .12); this.slow = 0; }
}
/* what an unknown player's card can carry, from what the browser says about it */
const levels = ['low', 'medium', 'high'];
export async function fitting() {
  try { const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), i = a.info || {}, v = (i.vendor || '').toLowerCase(), h = (i.architecture || '').toLowerCase(); if (a.isFallbackAdapter || i.isFallbackAdapter) return 'low'; if (v === 'intel') return /hpg/.test(h) ? 'high' : /gen-(7|8|9|11)/.test(h) ? 'low' : 'medium'; if (v === 'amd') return /gcn/.test(h) ? 'medium' : 'high'; if (v === 'nvidia') return /kepler|maxwell/.test(h) ? 'medium' : 'high'; if (v === 'apple') return 'high'; return v ? 'medium' : 'high'; } catch { return 'high'; }
}
/** automatic quality: when the smallest picture is still too slow for half a minute, the next start uses one level less. Called once a second; the new level, or null */
export class Fit { constructor() { this.n = 0; } tick(fps, at, level) { if (this.done) return null; /* said once a run: the new level is for the next start */ this.n = at && fps < 38 ? this.n + 1 : Math.max(0, this.n - 2); if (this.n < 30) return null; this.done = true; const i = levels.indexOf(level); return i > 0 ? levels[i - 1] : null; } }
