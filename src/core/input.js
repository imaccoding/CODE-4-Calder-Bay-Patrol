// Keyboard + mouse with per-frame edges. While a panel is open the world gets no input.
import { G } from './ctx.js';
const PAD = { 0: 'KeyE', 1: 'KeyH', 2: 'KeyX', 3: 'KeyQ', 4: 'KeyZ', 5: 'KeyC', 8: 'KeyM', 9: 'Escape', 10: 'ShiftLeft', 11: 'KeyV', 12: 'KeyG', 13: 'KeyL', 14: 'KeyF', 15: 'KeyR' };
class Input {
  constructor() { this.k = new Set(); this.h = new Set(); this.dx = 0; this.dy = 0; this.b = [0, 0, 0]; this.bh = [0, 0, 0]; this.wheel = 0; this.locked = false; this.ui = 0; this.pad = { x: 0, y: 0, lt: 0, rt: 0, on: false }; this.pk = new Set(); }
  /** read the first gamepad: left stick steers or walks, triggers are pedals, right stick looks around */
  poll() {
    const g = navigator.getGamepads?.().find?.(q => q?.connected && q.mapping === 'standard'), p = this.pad; p.on = !!g; if (!g) { p.x = p.y = p.lt = p.rt = 0; return; }
    const dz = v => Math.abs(v) < .1 ? 0 : v; p.x = this.ui ? 0 : dz(g.axes[0]); p.y = this.ui ? 0 : dz(g.axes[1]); p.lt = this.ui ? 0 : g.buttons[6].value; p.rt = this.ui ? 0 : g.buttons[7].value; if (!this.ui) { this.dx += dz(g.axes[2]) * 17; this.dy += dz(g.axes[3]) * 12; }
    const car = !!G.player?.car, map = { ...PAD, ...(car ? { 0: 'Space' } : {}), ...(car && G.drive.v < 1 ? { 1: 'KeyE' } : {}) }; for (const i in map) { const c = map[i], d = g.buttons[i]?.pressed; if (d && !this.pk.has(i)) { this.pk.add(i); this.k.add(c); this.h.add(c); if (c === 'Escape') dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); else G.bus.emit('key', c); } else if (!d && this.pk.delete(i)) this.k.delete(c); }
  }
  init(canvas) {
    this.c = canvas;
    addEventListener('keydown', e => { if (e.target.matches?.('input,textarea')) return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'F1', 'F3', 'Slash', 'Quote'].includes(e.code) || (e.altKey && e.code !== 'F4')) e.preventDefault(); if (e.repeat) return; this.k.add(e.code); this.h.add(e.code); G.bus.emit('key', e.code, e); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.b = [0, 0, 0]; });
    addEventListener('mousemove', e => { if (!this.locked) { if (this.b[2] || (this.free && this.b[0])) { this.dx += e.movementX; this.dy += e.movementY; } return; } this.dx += e.movementX; this.dy += e.movementY; });
    canvas.addEventListener('mousedown', e => { this.b[e.button] = 1; this.bh[e.button] = 1; if (!this.ui) this.lock(); }); addEventListener('mouseup', e => { this.b[e.button] = 0; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => { if (!this.ui) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked && !this.ui && !this.wantFree) G.bus.emit('unlock'); this.wantFree = false; });
  }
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
