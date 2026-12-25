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
const MIN = .62, STEP = .1, FULL = .8, ROOM = 14;
/** once a second: k is the share of the full resolution that should be drawn */
export class AutoRes {
  constructor() { this.k = 1; this.slow = this.easy = 0; this.wait = 0; this.hold = 20; this.f0 = 0; this.t = 0; this.up = -1e9; }
  /** fps, and the card's time a picture in ms (null = not known); true when k has changed */
  tick(fps, gpu) {
    this.t++; const ms = 1000 / fps, k0 = this.k; if (gpu == null) { this.blind(fps); return this.k !== k0; } this.wait--;
    const tied = fps < 45 && gpu > ms * FULL; this.slow = tied ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow >= 4 && this.k > MIN) { this.k = Math.max(MIN, this.k - STEP); this.slow = this.easy = 0; if (this.t - this.up < 40) this.hold = Math.min(240, this.hold * 2); this.wait = this.hold; return true; }
    /* room again (a quieter street, or the processor was the slow one all along): give the pixels back, one step at a time */ const n = Math.min(1, this.k + STEP), next = gpu * (n / this.k) ** 2; this.easy = this.k < 1 && next < Math.max(ROOM, ms * .6) ? this.easy + 1 : 0;
    if (this.easy >= 6 && this.wait <= 0) { this.k = n > .985 ? 1 : n; this.easy = 0; this.wait = 6; this.up = this.t; return true; } return false;
  }
  /** no clock on this card: try fewer pixels, and take it back for good if they do not help */
  blind(fps) { if (this.f0 < 0) return; this.slow = fps < 45 ? this.slow + 1 : Math.max(0, this.slow - 1); if (this.slow < 4 || this.k <= MIN) return; if (this.k > .99) this.f0 = fps; if (this.k < .85 && fps < this.f0 * 1.06) { this.k = 1; this.f0 = -1; } else this.k = Math.max(MIN, this.k - STEP); this.slow = 0; }
}
