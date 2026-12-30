// What tells the shops of a row apart when their names cannot be read, and what gives the floors above them some depth. All of it is built with the other details of a
// street, only near the player. The frame of g stands at the middle of a unit on the pavement, x along the wall, z out of it
import { TV } from './thaimat.js';

/** a shop that is shut: a steel box for the roll and a rail down each side of it (the slats themselves are drawn on the wall) */
export function shutter(g, w, gh, signed) {
  const x = w / 2 - .17, top = gh - (signed ? 1.3 : 1.05); // the box of the roll sits under the shop's sign
  for (const s of [-1, 1]) g.box('metal', s * x - .04, .1, 0, s * x + .04, top, .11, '#45494d', 'sewt');
  g.box('metal', -x - .06, top, 0, x + .06, top + .14, .2, '#62676b', 'tsewb'); g.box('metal', -x + .04, .1, 0, x - .04, .19, .06, '#54585c', 'tsew');
  for (const s of [-1, 1]) g.box('metal', s * .28 - .09, .24, .02, s * .28 + .09, .28, .07, '#2c2f32', 'tsewb'); // handles
}
/** a cash machine in a bay of its own at one end of a bank's front: cheeks and a hood in the bank's colour, the back of the bay unlit */
export function atmBay(g, w, side, color) {
  const c = side * (w / 2 - .84), h = .6;
  g.box('solid', c - h, .1, .01, c + h, 2.3, .03, '#19161f', 's'); // the back wall
  for (const s of [-1, 1]) g.box('solid', c + s * h - .07, 0, 0, c + s * h + .07, 2.3, .46, color, 'sewt');
  g.box('solid', c - h - .07, 2.3, 0, c + h + .07, 2.56, .54, color, 'tsewb'); g.box('solid', c - h, 0, 0, c + h, .1, .5, '#8f897c', 'ts');
  g.box('lampGlow', c - .3, 2.27, .3, c + .3, 2.3, .4, [.16, .17, .19], 'sewb'); // the light under the hood
  g.box('metal', c - .34, .1, .03, c + .34, 1.66, .25, '#c9ccd0', 'tsew'); g.box('solid', c - .34, 1.5, .25, c + .34, 1.66, .27, color, 'tsewb');
  g.box('solid', c - .25, 1.08, .25, c + .25, 1.44, .262, '#10141c', 's'); g.box('lampGlow', c - .21, 1.11, .262, c + .21, 1.41, .266, [.012, .05, .085], 's');
  g.box('metal', c - .24, .9, .25, c + .06, .98, .34, '#7d8287', 'tsewb'); for (let i = 0; i < 3; i++) g.box('solid', c - .2 + i * .08, .98, .27, c - .15 + i * .08, .985, .32, '#2b2e33', 't');
  g.box('solid', c + .13, .9, .25, c + .26, 1, .262, '#22252a', 's'); g.box('solid', c - .2, .7, .25, c + .2, .745, .262, '#15171a', 's');
  if (TV.atm) g.sign(c, 1.58, .276, .4, .145, TV.atm, { em: .9, mat: 'thsign' }); // on the machine: an awning hides the hood from the street
}
/** a chemist's: a lit green cross that stands in the window */
export function cross(g, w, side) {
  const x = side * (w / 2 - .62), y = 1.72, z = .05;
  g.box('solid', x - .25, y - .25, z - .03, x + .25, y + .25, z, '#dfe6e1', 'tsewb');
  const green = [.008, .2, .055]; g.box('lampGlow', x - .065, y - .19, z, x + .065, y + .19, z + .012, green, 's'); g.box('lampGlow', x - .19, y - .065, z, x - .065, y + .065, z + .012, green, 's'); g.box('lampGlow', x + .065, y - .065, z, x + .19, y + .065, z + .012, green, 's');
}
/** frames round the windows of one floor, set out as the wall draws its panes (bays of the wall's own width: materials.js) */
export function frames(g, L, w, y, fh, trim) {
  if (L.kind === 'balcony') return; /* what is behind a balcony is hardly seen */ const nb = Math.max(Math.floor(w / (L.wt === 1 ? 3.1 : L.wt === 3 ? 5.2 : 3.4)), 1), bw = w / nb;
  const ww = L.wt === 1 ? Math.min(bw - 1.05, 1.7) : L.wt === 3 ? bw - .22 : Math.min(bw - .7, 2.6), wh = L.wt === 5 ? 2.2 : fh * (L.wt === 1 ? .55 : .52), y0 = y + (L.wt === 5 ? .04 : fh * .3), y1 = y0 + wh; if (ww < .5) return;
  for (let i = 0; i < nb; i++) { const c = -w / 2 + (i + .5) * bw, x = ww / 2;
    for (const s of [-1, 1]) g.box('solid', c + s * x - (s < 0 ? .07 : 0), y0, 0, c + s * x + (s > 0 ? .07 : 0), y1, .11, trim, 'sew');
    g.box('solid', c - x - .09, y1, 0, c + x + .09, y1 + .08, .15, trim, 'tsewb'); g.box('solid', c - x - .09, y0 - .08, 0, c + x + .09, y0, .17, trim, 'tsewb'); }
}
/** a compressor's vent slats, the angle brackets under it and the pipe that goes back into the wall; x, y, z as given to condenser */
export function ventAndBrackets(g, x, y, z) {
  for (let i = 0; i < 5; i++) g.box('metal', x - .34, y + .09 + i * .085, z + .37, x + .12, y + .11 + i * .085, z + .386, '#b4b8b6', 'tsb');
  for (const e of [-.3, .3]) { const a = x + e - .018, b = x + e + .018; g.quad('metal', [a, y - .32, z + .01], [b, y - .32, z + .01], [b, y - .04, z + .34], [a, y - .04, z + .34], { color: [.16, .17, .18] }); g.box('metal', a, y - .34, z, b, y - .02, z + .025, '#70767a', 'sew'); }
  g.box('solid', x + .4, y - .55, z + .02, x + .435, y + .2, z + .055, '#cfd0ca', 'sew'); g.box('solid', x + .4, y + .17, z + .02, x + .47, y + .205, z + .09, '#cfd0ca', 'tsewb');
}
/** a rain pipe down the face of a party wall, clipped to it, with the green-brown streak below each clip where the joint has leaked */
export function downpipe(g, x, z, top) {
  g.cyl('solid', x, z + .06, .1, top, .045, .045, '#a9aca6', 8, false);
  for (let y = .9; y < top; y += 1.55) { g.box('metal', x - .07, y, z, x + .07, y + .035, z + .115, '#6c7276', 'tsewb'); g.box('solid', x + .048, y - .5, z + .002, x + .085, y, z + .006, '#77705f', 's'); }
}
