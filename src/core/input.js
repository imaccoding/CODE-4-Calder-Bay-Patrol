// Keyboard + mouse with per-frame edges. While a panel is open the world gets no input.
import { G } from './ctx.js';
class Input {
  constructor() { this.k = new Set(); this.h = new Set(); this.dx = 0; this.dy = 0; this.b = [0, 0, 0]; this.bh = [0, 0, 0]; this.wheel = 0; this.locked = false; this.ui = 0; }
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
  end() { this.h.clear(); this.dx = this.dy = 0; this.bh = [0, 0, 0]; this.wheel = 0; }
}
export const input = new Input();
