// The Windows program round the game: version, full screen, leaving, updates. In a plain browser `desk` is null and nothing of this shows
import { G, emit } from './ctx.js';
export const desk = window.code4 || null;
/** how far the update is. phase: off, idle, checking, none, found, loading, ready, error */
export const upd = { phase: 'off', version: '', notes: '', pct: 0, mb: 0, why: '' };
if (desk) {
  const take = s => { if (s) { Object.assign(upd, s); emit('update', upd); } }; desk.update.on(take); desk.update.state().then(take);
  desk.onFull(v => { G.set.full = v; emit('full', v); });
}
