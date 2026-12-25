// Keyboard + mouse with per-frame edges. While a panel is open the world gets no input. Keys arrive here as pressed and leave as actions (see keys.js)
import { G } from './ctx.js'; import { act } from './keys.js';
const PAD = { 0: 'KeyE', 1: 'KeyH', 2: 'KeyX', 3: 'KeyQ', 4: 'KeyZ', 5: 'KeyC', 8: 'KeyM', 9: 'Escape', 10: 'ShiftLeft', 11: 'KeyV', 12: 'KeyP', 13: 'KeyG', 14: 'KeyF', 15: 'KeyR' };
class Input {
  constructor() { this.k = new Set(); this.h = new Set(); this.dx = 0; this.dy = 0; this.b = [0, 0, 0]; this.bh = [0, 0, 0]; this.wheel = 0; this.locked = false; this.ui = 0; this.pad = { x: 0, y: 0, lt: 0, rt: 0, on: false }; this.pk = new Set(); this.held = new Map(); this.take = null; }
  /** read the first gamepad: left stick steers or walks, triggers are pedals, right stick looks around */
  poll() {
    const g = navigator.getGamepads?.().find?.(q => q?.connected && q.mapping === 'standard'), p = this.pad; p.on = !!g; if (!g) { p.x = p.y = p.lt = p.rt = 0; return; }
    const dz = v => Math.abs(v) < .1 ? 0 : v; p.x = this.ui ? 0 : dz(g.axes[0]); p.y = this.ui ? 0 : dz(g.axes[1]); p.lt = this.ui ? 0 : g.buttons[6].value; p.rt = this.ui ? 0 : g.buttons[7].value; if (!this.ui) { this.dx += dz(g.axes[2]) * 17; this.dy += dz(g.axes[3]) * 12; }
    const car = !!G.player?.car, map = { ...PAD, ...(this.take ? { 0: 'Enter', 1: 'Backspace', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' } : car ? { 0: 'Space' } : { 1: 'Space' }), ...(car && !this.take && G.drive.v < 1 ? { 1: 'KeyE' } : {}) }; for (const i in map) { const c = map[i], d = g.buttons[i]?.pressed; if (d && !this.pk.has(i)) { this.pk.add(i); if (!this.ui && this.take?.(c)) continue; this.k.add(c); this.h.add(c); if (c === 'Escape') dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); else G.bus.emit('key', c); } else if (!d && this.pk.delete(i)) this.k.delete(c); }
  }
  init(canvas) {
    this.c = canvas;
    addEventListener('keydown', e => { if (e.target.matches?.('input,textarea')) return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'F1', 'F3', 'Slash', 'Quote'].includes(e.code) || (e.altKey && e.code !== 'F4')) e.preventDefault(); if (e.repeat && !(this.take && /^Arrow/.test(e.code))) return; this.press(e.code, e); });
    addEventListener('keyup', e => this.release(e.code)); addEventListener('blur', () => { this.k.clear(); this.held.clear(); this.b = [0, 0, 0]; });
    addEventListener('mousemove', e => { if (!this.locked) { if (this.b[2] || (this.free && this.b[0])) { this.dx += e.movementX; this.dy += e.movementY; } return; } this.dx += e.movementX; this.dy += e.movementY; });
    canvas.addEventListener('mousedown', e => { this.press('Mouse' + e.button, e); if (!this.ui) this.lock(); if (e.button > 2) e.preventDefault(); }); addEventListener('mouseup', e => this.release('Mouse' + e.button)); canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => { if (this.ui || this.take?.(e.deltaY > 0 ? 'WheelDown' : 'WheelUp')) return; this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked && !this.ui && !this.wantFree) this.take?.('Escape') || G.bus.emit('unlock'); /* the browser keeps the Escape key to itself while it holds the mouse */ this.wantFree = false; });
  }
  /** a key or button went down. `take` is a small window on top of the running game (the phone): it is asked first and may keep the key for itself */
  press(code, e) {
    if (!this.ui && this.take?.(code)) { this.held.set(code, null); return; } const c = act(code, this.ui > 0); this.held.set(code, c); if (!c) return; const m = /^Mouse([0-2])$/.exec(c);
    if (m) { this.b[m[1]] = 1; this.bh[m[1]] = 1; return; } if (/^Mouse/.test(c)) return; this.k.add(c); this.h.add(c); G.bus.emit('key', c, e);
  }
  release(code) { const c = this.held.has(code) ? this.held.get(code) : code; this.held.delete(code); if (!c) return; for (const v of this.held.values()) if (v === c) return; /* two keys can stand for one thing */ const m = /^Mouse([0-2])$/.exec(c); if (m) { this.b[m[1]] = 0; return; } this.k.delete(c); G.bus.emit('keyup', c); }
  lock() { if (this.locked || this.ui || G.noLock) return; try { this.c.requestPointerLock()?.catch?.(() => {}); } catch { /* unsupported */ } }
  unlock() { if (this.locked) { this.wantFree = true; document.exitPointerLock(); } }
  /** UI panels stack: the world is live only when the stack is empty */
  open() { this.ui++; this.k.clear(); this.unlock(); } close() { this.ui = Math.max(0, this.ui - 1); this.k.clear(); this.h.clear(); if (!this.ui) this.lock(); }
  down(...c) { return !this.ui && c.some(x => this.k.has(x)); } hit(...c) { return !this.ui && c.some(x => this.h.has(x)); }
  axis(a, b) { return (this.down(...b) ? 1 : 0) - (this.down(...a) ? 1 : 0); }
  mouse(b) { return !this.ui && !!this.b[b]; } click(b) { return !this.ui && !!this.bh[b]; }
  end() { this.h.clear(); this.dx = this.dy = 0; this.bh = [0, 0, 0]; this.wheel = 0; this.poll(); }
}
export const input = new Input();
