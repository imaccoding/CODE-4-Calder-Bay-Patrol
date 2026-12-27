// Test helper: loads any GLB, scales it to a common size and draws sheets of views to judge a model before it goes into the game. Not part of the build.
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const W = 640, H = 400, r = new THREE.WebGPURenderer({ antialias: true }); r.setSize(W, H, false); document.body.append(r.domElement); await r.init(); r.toneMapping = THREE.ACESFilmicToneMapping;
const s = new THREE.Scene(); s.background = new THREE.Color(0x9aa4ad); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; s.environmentIntensity = .7;
const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(4, 8, 5); s.add(sun); const cam = new THREE.PerspectiveCamera(30, W / H, .01, 200), loader = new GLTFLoader();
window.THREE = THREE;
/** what is inside: triangles, materials, meshes and the size as it comes */
window.inspectGLB = async url => { const g = await loader.loadAsync(url), o = g.scene; o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), z = b.getSize(new THREE.Vector3()), L = []; let tris = 0; o.traverse(m => { if (!m.isMesh) return; const n = (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; tris += n; L.push([m.name, m.material.name, Math.round(n)]); }); return { o, b, size: z.toArray().map(v => +v.toFixed(2)), tris: Math.round(tris), meshes: L }; };
/** a row of views on one canvas: az and el in degrees. Returns a JPEG blob and the facts */
window.sheet = async (url, views = [[35, 14], [215, 14], [90, 6]]) => {
  const { o, b, size, tris, meshes } = await window.inspectGLB(url), c = b.getCenter(new THREE.Vector3()), R = b.getBoundingSphere(new THREE.Sphere()).radius || 1; const g = new THREE.Group(); o.position.sub(c); g.add(o); g.scale.setScalar(1 / R); s.add(g);
  const cv = new OffscreenCanvas(W * views.length, H), x = cv.getContext('2d'); for (const [i, [az, el]] of views.entries()) { const a = az * Math.PI / 180, e = el * Math.PI / 180, d = 3.7; cam.position.set(d * Math.cos(e) * Math.sin(a), d * Math.sin(e), d * Math.cos(e) * Math.cos(a)); cam.lookAt(0, 0, 0); for (let k = 0; k < 2; k++) await r.renderAsync(s, cam); x.drawImage(r.domElement, i * W, 0, W, H); }
  g.removeFromParent(); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); for (const q of [m.material].flat()) { for (const k in q) q[k]?.isTexture && q[k].dispose(); q.dispose(); } } }); return { blob: await cv.convertToBlob({ type: 'image/jpeg', quality: .88 }), size, tris, meshes };
};
window.ready = 1;
/** every mesh in a colour of its own with a legend, to find out what is what in a model without materials. only: mesh names to keep */
window.sheetIds = async (url, views, only) => {
  const g = await loader.loadAsync(url), o = g.scene, L = []; let i = 0; o.traverse(m => { if (!m.isMesh) return; if (only && !only.includes(m.name)) { m.visible = false; return; } const c = new THREE.Color().setHSL((i * .381966) % 1, .85, i % 3 === 0 ? .35 : i % 3 === 1 ? .5 : .65); m.material = new THREE.MeshStandardMaterial({ color: c, roughness: .6, side: THREE.DoubleSide }); L.push([m.name, '#' + c.getHexString()]); i++; });
  const u = URL.createObjectURL(new Blob([])); URL.revokeObjectURL(u); o.updateMatrixWorld(true); const b = new THREE.Box3(); o.traverse(m => { if (m.isMesh && m.visible) b.expandByObject(m); }); const c = b.getCenter(new THREE.Vector3()), R = b.getBoundingSphere(new THREE.Sphere()).radius, G = new THREE.Group(); o.position.sub(c); G.add(o); G.scale.setScalar(1 / R); s.add(G); const cv = new OffscreenCanvas(W * views.length, H + 14 * Math.ceil(L.length / 6) + 8), x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
  for (const [k, [az, el, dd = 3.4]] of views.entries()) { const a = az * Math.PI / 180, e = el * Math.PI / 180; cam.position.set(dd * Math.cos(e) * Math.sin(a), dd * Math.sin(e), dd * Math.cos(e) * Math.cos(a)); cam.lookAt(0, 0, 0); for (let q = 0; q < 2; q++) await r.renderAsync(s, cam); x.drawImage(r.domElement, k * W, 0, W, H); }
  x.font = '12px Arial'; L.forEach(([n, c], k) => { const X = k % 6 * cv.width / 6 + 4, Y = H + 12 + 14 * (k / 6 | 0); x.fillStyle = c; x.fillRect(X, Y - 9, 14, 11); x.fillStyle = '#000'; x.fillText(n.slice(0, 34), X + 18, Y); }); G.removeFromParent(); return cv.convertToBlob({ type: 'image/jpeg', quality: .9 });
};
