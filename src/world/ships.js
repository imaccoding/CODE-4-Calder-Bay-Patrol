// Boats riding at anchor off the shore: hulls on the water by day, their lamps along the horizon by night. Squid boats burn green
import * as THREE from 'three/webgpu';
import { GB } from './geo.js'; import { country } from './country.js'; import { RNG } from '../core/util.js';
/** the sea's surface */
const SEA_Y = -1.05, HULLS = ['#2b3a4a', '#4a3328', '#d8d4c8', '#23403a'];
/** boats riding a few hundred metres off the shore of region r (nearer ones would be in the swimming water, further ones lost in the haze), the same ones every time; a group whose still parts are to be dropped with it, or null inland */
export function buildShips(M, r, seed) {
  /* the coast map's figure is no true distance far out, so land is looked for on rings round the spot */
  const land = (x, z, d) => { for (let k = 0; k < 16; k++) if (country.coast(x + d * Math.cos(k * Math.PI / 8), z + d * Math.sin(k * Math.PI / 8)) > 0) return true; return false; };
  const R = new RNG(seed), at = [];
  for (let n = 0; n < 12000 && at.length < 40; n++) { const x = R.range(r.x0 - 600, r.x1 + 600), z = R.range(r.z0 - 600, r.z1 + 600); if (country.coast(x, z) > -40 || at.some(p => Math.hypot(p[0] - x, p[1] - z) < 110) || land(x, z, 130) || land(x, z, 260) || !(land(x, z, 500) || land(x, z, 800))) continue; at.push([x, z]); }
  if (!at.length) return null;
  const g = new GB((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
  for (const [x, z] of at) {
    const squid = R.chance(.3), L = R.range(7, 13), w = L * .17; g.at(x, z, R.range(0, 6.283), SEA_Y);
    g.box('solid', -w, -.2, -L / 2, w, .9, L / 2, R.pick(HULLS), 'tnsew'); g.box('solid', -w * .7, .9, -L * .32, w * .7, 2.3, -L * .05, '#b9bcb8', 'tnsew'); g.box('metal', -.07, .9, L * .1, .07, 4.4, L * .1 + .14, '#5a5d60', 'tnsew');
    /* lamps a metre and more across: smaller ones would be lost between the pixels a kilometre off */
    if (squid) for (const i of [-1, 0, 1]) g.box('lampGlow', -w - .5, 2.2, i * L * .22 - .5, w + .5, 2.9, i * L * .22 + .5, [.25, 1, .55], 'tbnsew');
    else { g.box('lampGlow', -.55, 4.4, L * .1 - .5, .55, 5.4, L * .1 + .6, [1, .86, .6], 'tbnsew'); g.box('lampGlow', -.45, 2.35, -L * .2, .45, 2.9, -L * .2 + .9, [1, .92, .75], 'tbnsew'); }
  }
  g.at(0, 0, 0); const grp = new THREE.Group(); g.build(M, grp); return grp;
}
