export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const MPH = 2.23694;
/** let the browser draw and answer, then carry on at once. setTimeout would do, but each one in a row is held for 4 ms: a seventh of the time a city takes to build */
export const breathe = () => new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });
export class RNG {
  constructor(seed = 1) { this.s = seed >>> 0; }
  next() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
  weighted(list) { // [[value, weight], ...]
    let t = 0; for (const [, w] of list) t += w; let r = this.next() * t;
    for (const [v, w] of list) { r -= w; if (r <= 0) return v; } return list[list.length - 1][0];
  }
  shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = this.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
export const rnd = new RNG((Date.now() ^ (Math.random() * 1e9)) >>> 0);
export class Emitter {
  constructor() { this.h = {}; }
  on(e, f) { (this.h[e] ??= []).push(f); return () => { this.h[e] = this.h[e].filter(x => x !== f); }; }
  emit(e, ...a) { for (const f of this.h[e] || []) f(...a); }
}
export const bus = new Emitter();
export const fmtTime = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); };
export const baht = n => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('en-US') + ' ฿';
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
/** place names as the maps give them: English -> Thai, plus the status words of the records system. The radio is spoken in English, the screen is Thai. */
export const TH = new Map(Object.entries({ VALID: 'ใช้ได้', SUSPENDED: 'ถูกพักใช้', EXPIRED: 'หมดอายุ', UNLICENSED: 'ไม่มีใบขับขี่', NONE: 'ไม่มี', STOLEN: 'รถหาย' }));
/** what else is done to a text on its way to the screen: keys.js puts the player's own keys in */
export const say = { keys: s => s };
/** text for the screen: every known place name in it turned into Thai */
export const thp = s => { s = say.keys(s); if (!s || !/[A-Za-z]{3}/.test(s)) return s; return String(s).replace(/[A-Z][\w.'’()-]*(?: (?:\/ )?[\w.'’()-]+)*/g, run => { const W = run.split(' '), out = []; for (let i = 0; i < W.length;) { let j = W.length, h; for (; j > i; j--) if ((h = TH.get(W.slice(i, j).join(' ')))) break; if (h) { out.push(h); i = j; } else out.push(W[i++]); } return out.join(' '); }); };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** tell the renderer an object is gone for good: shared materials otherwise keep every mesh ever drawn, with its geometry, alive */
export const release = root => root?.traverse?.(o => { if (o.material) o.dispatchEvent({ type: 'dispose' }); });
