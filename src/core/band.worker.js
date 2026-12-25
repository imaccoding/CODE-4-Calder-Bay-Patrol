// Plays the music of one radio station into buffers, a few bars ahead of what is heard
import { Band, song, bar, rate } from './band.js';
let B = null, k = 0, S = null, i = 0, b = 0;
onmessage = e => {
  const m = e.data; if (m.k !== undefined) { B = new Band(); k = m.k; S = m.style; i = m.i; b = m.b; } const L = m.n; for (let j = 0; j < m.more; j++) { const s = song(S, i), at = [i, b]; bar(B, s, b); const [l, r] = B.mix(s.bar); postMessage({ k, i: at[0], b: at[1], l, r, rate }, [l.buffer, r.buffer]); if (++b >= s.bars) { b = 0; i = (i + 1) % L; } }
};
