// Developer's graphics panel (F8). Loaded by the dev server, or in a built game only when the address carries ?gfx. It tunes the picture that is on screen
// and never touches the player's settings or saves: its own presets live under their own key.
import * as THREE from 'three/webgpu'; import { G } from '../core/ctx.js'; import { input } from '../core/input.js'; import { post, QUALITY } from '../core/renderer.js'; import { skyU } from '../world/sky.js';
const KEY = 'code4.gfxpanel.v1';

export function install({ r, sky, pipe, q, auto }) {
  const sun = sky.sun, uni = n => [() => post[n].value, v => post[n].value = v];
  /* the cascades draw with copies of the sun's shadow, so what is set here has to reach every copy */
  const shade = f => { f(sun.shadow, 0); sky.csm?.lights.forEach((l, i) => f(l.shadow, i)); };
  /* values the game leaves alone: the panel writes them, and writes the first value back when it stands aside. Shadows are faded, not removed: removing them would write every shader anew */
  const fixed = { ao: uni('ao'), bloom: [() => pipe.bloom.strength.value, v => pipe.bloom.strength.value = v], bloomAt: uni('bright'), sat: uni('sat'), vivid: uni('vivid'), warm: uni('warm'), vignette: uni('vignette'), grain: uni('grain'), shadows: [() => sun.shadow.intensity, v => shade(s => s.intensity = v)], shadowFar: [() => sky.csm?.maxFar ?? q.shadowFar, v => { if (sky.csm && sky.csm.maxFar !== v) { sky.csm.maxFar = v; if (sky.csm.camera) sky.csm.updateFrustums(); } }], bias: [() => sun.shadow.bias, v => shade((s, i) => s.bias = v * (i + 1))], normalBias: [() => sun.shadow.normalBias, v => shade(s => s.normalBias = v)] };
  const first = Object.fromEntries(Object.entries(fixed).map(([k, [get]]) => [k, get()]));
  /* values the game works out anew every step are only multiplied; 1 = as the game has it */
  const times = { exposure: 1, sun: 1, fill: 1, fog: 1, punch: 1, scale: 1, speed: 1 };
  const V = { ...first, ...times, fov: 0 }; const D = { ...V };
  const rows = [
    ['แสง', [['exposure', 'ความสว่างรับแสง ×', .25, 3, .01], ['sun', 'แดด/แสงจันทร์ ×', 0, 3, .01], ['fill', 'แสงจากท้องฟ้า ×', 0, 3, .01]]],
    ['เงา', [['shadows', 'ความเข้มเงา', 0, 1, .05], ['shadowFar', 'ระยะเงา (ม.)', 40, 320, 5], ['bias', 'bias', -.004, .001, .0001], ['normalBias', 'normal bias', 0, .2, .005]]],
    ['บรรยากาศ', [['fog', 'หมอก ×', 0, 6, .05]]],
    ['หลังประมวลผล', [['ao', 'เงาตามซอก (AO)', 0, 1.5, .01], ['bloom', 'แสงฟุ้ง (bloom)', 0, 1, .01], ['bloomAt', 'เกณฑ์แสงฟุ้ง', .5, 4, .05], ['punch', 'คอนทราสต์ ×', 0, 2, .01], ['sat', 'ความอิ่มสี', 0, 1.6, .01], ['vivid', 'ชุบสีซีด', 0, 1, .01], ['warm', 'โทนอุ่น', 0, 1, .01], ['vignette', 'ขอบภาพมืด', 0, 1, .01], ['grain', 'เกรน', 0, .08, .001]]],
    ['กล้องและแอนิเมชัน', [['fov', 'มุมมองภาพ (0 = ตามตั้งค่า)', 0, 95, 1], ['scale', 'ความละเอียดภาพ ×', .4, 1.5, .01], ['speed', 'ความเร็วเกม ×', 0, 2, .05]]],
  ];
  let off = false, plain = false, bones = null;
  const PLAIN = { ao: 0, bloom: 0, sat: 1, vivid: 0, warm: 0, vignette: 0, grain: 0, punch: 0 };
  const val = k => off ? D[k] : plain && k in PLAIN ? PLAIN[k] : V[k];

  const step = G.step.bind(G);
  G.step = dt => {
    step(dt * val('speed')); for (const [k, [, set]] of Object.entries(fixed)) set(val(k));
    G.fov = val('fov') || undefined;
    post.exposure.value = sky.exposure * val('exposure'); if (sky.punch !== undefined) post.punch.value = sky.punch * val('punch');
    sun.intensity *= val('sun'); sky.sunCol.value.multiplyScalar(val('sun')); sky.scene.environmentIntensity *= val('fill'); skyU.fogD.value *= val('fog');
    const want = Math.min(devicePixelRatio, 1.5) * q.scale * (auto?.k ?? 1) * val('scale'); if (Math.abs(r.getPixelRatio() - want) > .001) { r.setPixelRatio(want); r.setSize(innerWidth, innerHeight, false); }
  };

  // ------------------------------------------------------------------ the panel
  const box = document.createElement('div'); box.id = 'gfxpanel'; box.style.cssText = 'position:fixed;top:8px;right:8px;width:320px;max-height:calc(100vh - 16px);overflow:auto;z-index:9999;background:#0c1118ee;color:#dbe4ee;font:12px/1.5 "Leelawadee UI",Bahnschrift,sans-serif;padding:10px;border-radius:8px;border:1px solid #2b3a4d;display:none;pointer-events:auto;user-select:none';
  const el = (tag, css, text, to = box) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; to.append(e); return e; };
  const btn = (text, to, fn) => { const b = el('button', 'margin:2px;padding:3px 8px;background:#1c2a3c;color:#dbe4ee;border:1px solid #34495f;border-radius:4px;cursor:pointer;font:inherit', text, to); b.type = 'button'; b.onclick = () => { fn(b); b.blur(); }; return b; };
  el('div', 'font-weight:700;font-size:13px', 'แผงกราฟิกนักพัฒนา (F8 ปิด)');
  const stat = el('pre', 'margin:6px 0;font:11px/1.45 Consolas,monospace;color:#9fe3b4;white-space:pre-wrap');
  const show = [], fmt = v => Math.abs(v) < .01 && v ? v.toFixed(4) : +v.toFixed(3) + '';
  const slider = (to, key, label, min, max, stp) => { const w = el('label', 'display:grid;grid-template-columns:1fr 110px 46px;gap:6px;align-items:center', '', to); el('span', '', label, w); const i = el('input', 'width:110px', '', w); Object.assign(i, { type: 'range', min, max, step: stp }); i.dataset.k = key; const n = el('span', 'text-align:right;color:#8fb8e8', '', w); i.oninput = () => { V[key] = +i.value; n.textContent = fmt(V[key]); }; show.push(() => { i.value = V[key]; n.textContent = fmt(V[key]); }); };
  for (const [title, list] of rows) { const d = el('details', 'margin:4px 0'); d.open = title === 'แสง'; el('summary', 'cursor:pointer;font-weight:700', title, d); for (const a of list) slider(d, ...a); if (title === 'บรรยากาศ') { const t = el('label', 'display:grid;grid-template-columns:1fr 110px 46px;gap:6px', '', d); el('span', '', 'เวลา', t); const i = el('input', 'width:110px', '', t); Object.assign(i, { type: 'range', min: 0, max: 1439, step: 5 }); const n = el('span', 'text-align:right;color:#8fb8e8', '', t), clock = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); i.oninput = () => { G.min = +i.value; sky.envT = -1e9; sky.envKey = null; sky.exposure = null; n.textContent = clock(G.min); }; show.push(() => { i.value = G.min % 1440; n.textContent = clock(G.min % 1440); }); for (const [w, name] of [['clear', 'แจ่มใส'], ['cloudy', 'เมฆ'], ['overcast', 'ครึ้ม'], ['fog', 'หมอก'], ['drizzle', 'ปรอย'], ['rain', 'ฝน']]) btn(name, d, () => sky.setWeather(w, true)); } }
  const acts = el('div', 'margin-top:8px;border-top:1px solid #2b3a4d;padding-top:6px'), sync = () => show.forEach(f => f());
  btn('เทียบก่อน/หลัง', acts, b => { off = !off; b.textContent = off ? 'กำลังดู: ค่าเดิม' : 'เทียบก่อน/หลัง'; });
  btn('ปิดเอฟเฟกต์ภาพ', acts, b => { plain = !plain; b.textContent = plain ? 'เปิดเอฟเฟกต์ภาพ' : 'ปิดเอฟเฟกต์ภาพ'; });
  btn('รีเซ็ต', acts, () => { Object.assign(V, D); off = plain = false; sync(); });
  btn('แสดงกระดูก', acts, () => { if (bones) { bones.removeFromParent(); bones.dispose(); bones = null; return; } const o = G.player?.a?.obj; if (!o) return; bones = new THREE.SkeletonHelper(o); bones.material.depthTest = false; bones.material.fog = false; bones.renderOrder = 99; G.scene.add(bones); });
  const note = el('div', 'color:#f2c46d;min-height:16px', ''), text = el('textarea', 'width:100%;height:70px;box-sizing:border-box;background:#070b10;color:#dbe4ee;border:1px solid #2b3a4d;font:11px Consolas,monospace;display:none');
  const take = s => { const o = JSON.parse(s); let n = 0; for (const k in V) if (Number.isFinite(o?.[k])) { V[k] = o[k]; n++; } if (!n) throw new Error('ไม่มีค่าที่รู้จัก'); sync(); return n; };
  const say = m => { note.textContent = m; };
  btn('บันทึกชุดค่า', acts, () => { try { localStorage.setItem(KEY, JSON.stringify(V)); say('บันทึกแล้ว'); } catch { say('บันทึกไม่ได้'); } });
  btn('โหลดชุดค่า', acts, () => { try { const s = localStorage.getItem(KEY); say(s ? `โหลด ${take(s)} ค่า` : 'ยังไม่เคยบันทึก'); } catch (e) { say('โหลดไม่ได้: ' + e.message); } });
  btn('ส่งออก JSON', acts, () => { const s = JSON.stringify(V, null, 1); text.style.display = 'block'; text.value = s; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = 'gfx-preset.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
  btn('นำเข้า JSON', acts, () => { if (text.style.display === 'none' || !text.value.trim()) { text.style.display = 'block'; text.value = ''; text.focus(); return say('วาง JSON ในช่องแล้วกดปุ่มนี้อีกครั้ง'); } try { say(`นำเข้า ${take(text.value)} ค่า`); } catch (e) { say('JSON ไม่ถูกต้อง: ' + e.message); } });
  const pre = el('div', 'margin-top:4px', 'คุณภาพ (โหลดเกมใหม่): '); for (const [k, v] of Object.entries(QUALITY)) btn(v.name, pre, () => { const a = new URL(location.href); a.searchParams.set('q', k); location.href = a; });
  document.body.append(box);

  let shown = false, frames = 0, since = performance.now(), fps = 0;
  const tick = () => { if (!shown) return; frames++; const now = performance.now(); if (now - since > 500) { fps = frames * 1000 / (now - since); frames = 0; since = now; const i = r.info.render, s = r.getDrawingBufferSize(new THREE.Vector2()); stat.textContent = `${fps.toFixed(0)} FPS · ${(1000 / fps).toFixed(1)} ms\ndraw calls ${i.drawCalls} · สามเหลี่ยม ${(i.triangles / 1e6).toFixed(2)} ล้าน\nภาพ ${s.x}×${s.y} · ระดับ ${G.qLevel} · auto ×${(auto?.k ?? 1).toFixed(2)}`; } requestAnimationFrame(tick); };
  const toggle = on => { if (on === shown) return; shown = on; box.style.display = on ? 'block' : 'none'; if (on) { input.open(); sync(); since = performance.now(); frames = 0; requestAnimationFrame(tick); } else input.close(); };
  addEventListener('keydown', e => { if (e.code === 'F8') { e.preventDefault(); toggle(!shown); } });
  return { toggle, V, D };
}
