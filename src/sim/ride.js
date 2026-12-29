// People on motorcycles and at the wheel: where the saddle, the grips and the pegs of each machine are, and how a skeleton gets there
import * as THREE from 'three/webgpu'; import { DRV } from '../core/ctx.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V(), _d = V();
/** hip: height of the hip joint and its place along the machine; lean: how far the back tips forward; hand, foot: [out, up, forward]; knee: how far the knees point outwards; back: the same for a second person */
export const RIDE = {
  wave: { hip: [.85, -.26], lean: .14, hand: [.31, .96, .25], foot: [.17, .19, .1], knee: .28, back: [.89, -.6] },
  scooter: { hip: [.94, -.24], lean: .12, hand: [.37, .935, .2], foot: [.15, .4, .2], knee: .24, back: [.95, -.56], peg: [.22, .36, -.2] },
  sportbike: { hip: [.9, -.28], lean: .72, hand: [.31, .915, .34], foot: [.21, .32, -.33], knee: .3, back: [1.02, -.64], peg: [.2, .46, -.5] },
  naked: { hip: [.98, -.26], lean: .3, hand: [.335, 1.07, .25], foot: [.25, .35, -.24], knee: .34, back: [1.0, -.58] },
  cruiser: { hip: [.81, -.42], lean: .05, hand: [.35, .965, .24], foot: [.24, .32, .38], knee: .42, back: [.86, -.76] },
  adventure: { hip: [.94, -.24], lean: .2, hand: [.36, 1.1, .26], foot: [.19, .34, -.06], knee: .32, back: [1.0, -.6] },
  tuktuk: { hip: [.8, .16], lean: .16, hand: [.27, 1.05, .7], foot: [.17, .42, .72], knee: .3 },
};
RIDE.delivery = { ...RIDE.wave, back: null }; RIDE.sidecar = { ...RIDE.wave, back: null }; RIDE.police_moto = { ...RIDE.adventure, back: null };
export const ridesOn = n => !!RIDE[n];
const at = (ch, n, o) => { o.set(0, 0, 0); let b = ch.bones[ch.bi[n]]; while (b && b !== ch.obj) { o.applyQuaternion(b.quaternion).add(b.position); b = b.parent; } return o; };
/** two bones to a point; pole: the way the joint in the middle bends */
function reach(ch, a, b, c, to, pole, w) {
  const s = at(ch, a, _a), l1 = ch.bones[ch.bi[b]].position.length(), l2 = ch.bones[ch.bi[c]].position.length(), d = _b.copy(to).sub(s), L = Math.min(d.length(), (l1 + l2) * .995), n = d.normalize(), k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); const p = _c.copy(pole).addScaledVector(n, -pole.dot(n)).normalize(); const u = V().copy(n).multiplyScalar(k).addScaledVector(p, h), e = V().copy(s).add(u); ch.pointBone(a, b, u, w); ch.pointBone(b, c, _d.copy(s).addScaledVector(n, L).sub(e), w);
}
/** R: a row of RIDE; o: { back: sits behind somebody, turn: handlebar turned (rad), look: 0..1 how far the head stays level } */
export function ridePose(ch, R, o = {}, w = 1) {
  const s = 1 / (ch.obj.scale.x || 1), B = o.back ? R.back : null, hip = B || R.hip, wide = B ? .5 : R.knee; let lean = B ? .12 : R.lean; const root = ch.root, sit = () => { ch.bones.forEach((b, i) => { if (b !== root && !ch.isFinger[i]) b.quaternion.copy(ch.base[i]); });
  root.position.set(0, hip[0] * s, hip[1] * s); root.quaternion.copy(ch.base[ch.bi.Root]); ch.worldRot('Root', -.16 + lean * .45, 0, 0); for (const [n, k] of [['Spine', .2], ['Spine1', .25], ['Spine2', .22]]) ch.worldRot(n, .05 + lean * k, 0, 0); ch.worldRot('Neck', -lean * .42, 0, 0); ch.worldRot('Head', -lean * .55 - .02, 0, 0); };
  sit(); if (!B) { /* short arms: the back goes further forward until the hands are on the bars */ const m = ch.arm ||= ch.bones[ch.bi.L_Forearm].position.length() + ch.bones[ch.bi.L_Hand].position.length(); for (let i = 0; i < 8 && at(ch, 'L_UpperArm', _a).distanceTo(_b.set(R.hand[0] * s, (R.hand[1] + .03) * s, (R.hand[2] - .07) * s)) > m * .95; i++) { lean += .07; sit(); } }
  const t = o.turn || 0; for (const [x, k] of [[1, 'L'], [-1, 'R']]) {
    if (B) { /* hands on the hips of whoever is in front */ reach(ch, k + '_UpperArm', k + '_Forearm', k + '_Hand', V(x * .19, (R.hip[0] + .13) * s, (R.hip[1] - .1) * s), V(x, -.5, -.4), w); ch.pointBone(k + '_Hand', k + '_Finger2', V(-x * .25, -.15, 1), w); ch.curl(k, .35); }
    else { const c = Math.cos(t), n = Math.sin(t), px = x * R.hand[0], pz = R.hand[2] - (R.axis ?? .3), gx = px * c + pz * n, gz = pz * c - px * n + (R.axis ?? .3); /* the wrist sits behind and a little above the grip */ reach(ch, k + '_UpperArm', k + '_Forearm', k + '_Hand', V((gx + x * .005) * s, (R.hand[1] + .03) * s, (gz - .07) * s), V(x * .75, -.62, -.25), w); ch.pointBone(k + '_Hand', k + '_Finger2', V(-x * .1, -.3, 1), w); ch.twist(k + '_Hand', x > 0 ? -1 : 1, V(-x, -.05, .1), w); ch.curl(k, 1.05); }
    const f = B ? R.peg || [.21, R.foot[1] + .1, hip[1] + .16] : R.foot, back = f[2] < -.15; reach(ch, k + '_Thigh', k + '_Calf', k + '_Foot', V(x * f[0] * s, (f[1] + .09) * s, (f[2] - .06) * s), V(x * wide, .35, 1), w); ch.pointBone(k + '_Foot', k + '_Toe0', V(x * .12, back ? -.75 : -.5, 1), w);
  }
}
/** at the wheel: hands on the rim, feet towards the pedals */
export function drivePose(ch, a) { const w = 1; for (const [x, k] of [[1, 'L'], [-1, 'R']]) { ch.pointBone(k + '_UpperArm', k + '_Forearm', _b.set(x * .3, -.86, .5), w); const e = at(ch, k + '_Hand', V()), s = at(ch, k + '_UpperArm', V()); void e; reach(ch, k + '_UpperArm', k + '_Forearm', k + '_Hand', V(x * .16, s.y - .2, s.z + .44), V(x * .7, -.8, -.1), w); ch.pointBone(k + '_Hand', k + '_Finger2', V(-x * .35, .25, 1), w); ch.curl(k, .9); } void a; }
/** where the person at the wheel of a car sits: [side, height of the feet, along] */
export function wheelSeat(c) { const h = c.mesh.h, g = h.geo.glass; if (g && !g.boundingBox) g.computeBoundingBox(); const b = g?.boundingBox, top = Math.min(h.size[1], (b?.max.y ?? 9) + .07), zf = Math.max(...h.wheels.map(w => w[2])); return SEATS[c.name] || [.38 * DRV, Math.min(.42, top - 1.6), Math.min((b?.max.z ?? 9) - 1.25, zf - 1.25)]; }
const SEATS = { sport: [.38 * DRV, -.21, -.34], police_sport: [.38 * DRV, -.21, -.34] /* its windscreen starts far back */ };
/** place of the helmet on somebody in this pose */
export function headFrame(ch) { const h = ch.bones[ch.bi.Head], m = new THREE.Matrix4(); m.copy(h.matrixWorld).multiply(lidFrame(ch)); return m; }
/** the bone of the head lies along the neck: turns and moves the shell so that it stands as drawn */
export function lidFrame(ch) { const q = new THREE.Quaternion(); let b = ch.bones[ch.bi.Head]; while (b && b !== ch.obj) { q.premultiply(ch.base[ch.bones.indexOf(b)]); b = b.parent; } q.invert(); return new THREE.Matrix4().compose(V(0, .1, .018).applyQuaternion(q), q, V(1, 1, 1)); }
/** where the picture is taken from on the machine: a little below and behind the real eyes, so that the bars and the hands stay in it */
export const eyeOf = R => [0, R.hand[1] + .42, R.hand[2] - .46];
/** open helmet the size of a head: shell, edge and a raised visor. The face stays free, so that everybody can see who it is */
export function helmetGeo() {
  const P = [], N = [], C = [], I = [], put = (f, nu, nv, c) => { const o = P.length / 3; for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) { const p = f(u / nu, v / nv), e = 1e-3, a = f(Math.min(1, u / nu + e), v / nv), b = f(u / nu, Math.min(1, v / nv + e)), q = V(...a).sub(V(...p)).cross(V(...b).sub(V(...p))); const m = V(p[0], p[1] - .02, p[2]); if (q.lengthSq() < 1e-16) q.copy(m); q.normalize(); if (q.dot(m) < 0) q.negate(); P.push(...p); N.push(q.x, q.y, q.z); C.push(...c); } for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = o + v * (nu + 1) + u, tri = (i, j, k) => { const A = V().fromArray(P, i * 3), B = V().fromArray(P, j * 3).sub(A), D = V().fromArray(P, k * 3).sub(A); B.cross(D).dot(V().fromArray(N, i * 3).add(V().fromArray(N, j * 3)).add(V().fromArray(N, k * 3))) < 0 ? I.push(i, k, j) : I.push(i, j, k); }; tri(a, a + 1, a + nu + 1); tri(a + 1, a + nu + 2, a + nu + 1); } };
  /* angle round the head: 0 in front. The rim runs over the brow, past the ears and down to the neck */ const rim = a => { const f = Math.cos(a); const t = Math.min(1, Math.max(0, (.52 - f) / .34)); return .05 - t * t * (3 - 2 * t) * .15 + (f < -.5 ? (-.5 - f) * .06 : 0); }, shell = (k, g = 0) => (u, v) => { const a = u * 2 * Math.PI, y0 = rim(a), t = v * Math.PI / 2, r = Math.cos(t) ** .72, low = 1 - Math.max(0, -y0) * .75 * (1 - v); return [Math.sin(a) * .121 * k * r * low, y0 + g + (.146 * k - y0) * Math.sin(t) ** .95, Math.cos(a) * .138 * k * r * low]; };
  put(shell(1), 28, 9, [1, 1, 1]); put((u, v) => { const a = u * 2 * Math.PI, q = shell(1)(u, 0), j = v * Math.PI; return [q[0] * (1 + .035 * Math.cos(j)), q[1] - .006 * Math.sin(j), q[2] * (1 + .035 * Math.cos(j))]; }, 28, 2, [.05, .05, .055]); put((u, v) => { const a = (u - .5) * 2.1; return [Math.sin(a) * (.127 - v * .008), .052 + v * .04 + Math.cos(a) * .008, Math.cos(a) * (.147 - v * .012) + .002]; }, 12, 3, [.06, .07, .08]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
