// Key bindings. Every system asks for the key an action was born with ("KeyE" to use something); this table says which key, mouse button or wheel notch the player wants to press for it
import { G } from './ctx.js'; import { say } from './util.js';
/** [default code, group, what it does]; group: any (on foot and driving), foot, car. The default code is also the name the game knows the action by */
export const ACTIONS = [
  ['KeyW', 'any', 'เดินหน้า / คันเร่ง'], ['KeyS', 'any', 'ถอยหลัง / เบรก'], ['KeyA', 'any', 'ซ้าย / เลี้ยวซ้าย'], ['KeyD', 'any', 'ขวา / เลี้ยวขวา'], ['ShiftLeft', 'any', 'วิ่ง / เร่งเต็มกำลัง'],
  ['KeyE', 'any', 'โต้ตอบ / คุย / ขึ้นลงรถ'], ['KeyX', 'any', 'ออกคำสั่ง / สั่งรถให้จอด'], ['KeyP', 'any', 'โทรศัพท์มือถือ'], ['KeyR', 'any', 'วิทยุสื่อสาร (นอกเวร: เปิดโทรศัพท์)'], ['KeyJ', 'any', 'สั่งคู่ตรวจ'], ['KeyM', 'any', 'MDT / แผนที่'], ['KeyN', 'any', 'สมุดบันทึก'], ['KeyV', 'any', 'สลับมุมมอง'],
  ['Space', 'foot', 'กระโดด / ปีน'], ['Tab', 'foot', 'วงล้ออุปกรณ์ (กดค้าง)'], ['Mouse2', 'foot', 'เล็ง'], ['Mouse0', 'foot', 'ใช้อุปกรณ์ / ยิง'], ['KeyF', 'foot', 'ไฟฉาย'], ['KeyC', 'foot', 'กล้องถ่ายภาพหลักฐาน'],
  ['Digit1', 'foot', 'มือเปล่า'], ['Digit2', 'foot', 'กระบอง'], ['Digit3', 'foot', 'สเปรย์พริกไทย'], ['Digit4', 'foot', 'เทเซอร์'], ['Digit5', 'foot', 'ปืนพก'],
  ['Space', 'car', 'เบรกมือ'], ['KeyQ', 'car', 'ไฟฉุกเฉิน'], ['KeyG', 'car', 'ไซเรน'], ['KeyH', 'car', 'แตร'], ['KeyL', 'car', 'ไฟหน้า'], ['KeyF', 'car', 'สปอตไลต์'], ['KeyT', 'car', 'เรดาร์จับความเร็ว'], ['KeyZ', 'car', 'ไฟเลี้ยวซ้าย'], ['KeyC', 'car', 'ไฟเลี้ยวขวา'], ['KeyI', 'car', 'ติด / ดับเครื่องยนต์'], ['KeyB', 'car', 'มองหลัง'], ['Tab', 'car', 'MDT'], ['Comma', 'car', 'วิทยุเพลง: สถานีก่อนหน้า'], ['Period', 'car', 'วิทยุเพลง: สถานีถัดไป'],
].map(([code, ctx, th]) => ({ id: ctx + ':' + code, code, ctx, th }));
export const GROUPS = [['any', 'ทั่วไป', 'user'], ['foot', 'บนพื้น', 'hand'], ['car', 'ในรถ', 'wheel']];
/** keys the menus are worked with; they always do what they say there, so they cannot be given away */
export const FIXED = new Set(['Escape', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ContextMenu']);
const NAMES = { ShiftLeft: 'Shift', ShiftRight: 'Shift ขวา', ControlLeft: 'Ctrl', ControlRight: 'Ctrl ขวา', AltLeft: 'Alt', AltRight: 'Alt ขวา', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', CapsLock: 'Caps', Backspace: '⌫', Escape: 'Esc', PageUp: 'PgUp', PageDown: 'PgDn', Delete: 'Del', Insert: 'Ins', Mouse0: 'คลิกซ้าย', Mouse1: 'คลิกกลาง', Mouse2: 'คลิกขวา', Mouse3: 'เมาส์ 4', Mouse4: 'เมาส์ 5', NumpadEnter: 'Num ↵' };
/** what is printed on a key */
export const codeName = c => !c ? '—' : NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad(.+)/, (m, k) => 'Num ' + ({ Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.' }[k] || k));
const ctxNow = () => G.player?.car ? 'car' : 'foot'; let maps = null;
/** pressed key -> action, for one situation. A key that lost its action does nothing; a key nobody uses passes through */
function build() { const mk = ctx => { const m = new Map(), L = ACTIONS.filter(a => ctx === 'any' ? a.ctx === 'any' : a.ctx === 'any' || a.ctx === ctx); for (const a of L) m.set(a.code, null); for (const a of L) { const k = bound(a); if (k) m.set(k, a.code); } return m; }; maps = { any: mk('any'), foot: mk('foot'), car: mk('car') }; }
const own = () => G.set.keys ||= {};
export const bound = a => a.id in own() ? own()[a.id] : a.code;
/** the action a key stands for right now; in menus only the general ones move, and only if they are not needed to work the menu */
export const act = (code, ui) => { if (!maps) build(); if (ui) return /^(Arrow|Digit|Enter|Numpad|Tab|Space|Escape|Backspace)/.test(code) ? code : maps.any.get(code) || code; const m = maps[ctxNow()]; return m.has(code) ? m.get(code) : code; };
const find = (code, ctx) => ACTIONS.find(a => a.code === code && (a.ctx === 'any' || a.ctx === ctx)) || ACTIONS.find(a => a.code === code);
/** the letter to print for an action: keyOf('KeyE') -> 'E', or whatever it was moved to */
export const keyOf = (code, ctx = ctxNow()) => { const a = find(code, ctx); return codeName(a ? bound(a) : code); };
/** who already has this key where action a would use it */
export const clash = (a, code) => ACTIONS.filter(b => b !== a && bound(b) === code && (a.ctx === 'any' || b.ctx === 'any' || a.ctx === b.ctx));
/** give an action a key; whoever had it before is left without one and returned */
export function bind(a, code) { const L = code ? clash(a, code) : []; for (const b of L) own()[b.id] = null; if (code === a.code) delete own()[a.id]; else own()[a.id] = code; maps = null; G.bus.emit('keys'); return L; }
export const resetKeys = () => { G.set.keys = {}; maps = null; G.bus.emit('keys'); };
export const moved = () => ACTIONS.filter(a => bound(a) !== a.code).length;
const LET = { Tab: 'Tab', Shift: 'ShiftLeft', Space: 'Space' };
/** sentences name keys by their first letter ("กด R เพื่อ..."): print the key the player really has to press */
export const keyText = s => !s || !G.set.keys || typeof s !== 'string' || !/กด|\([A-Z]\)/.test(s) ? s : s.replace(/(กด(?:ค้าง)? ?)(Tab|Shift|Space|[A-Z])(?![A-Za-z])/g, (m, a, k) => a + keyOf(LET[k] || 'Key' + k)).replace(/\(([A-Z])\)/g, (m, k) => `(${keyOf('Key' + k)})`); say.keys = keyText;
