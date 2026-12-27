/** One shared game context; every system reads and writes through it. */
import { Emitter } from './util.js';
export const G = { t: 0, sim: 0, dt: 0, min: 7 * 60, day: 1, place: 'boot', busy: 0, paused: false, timeScale: 1, bus: new Emitter(), set: { vol: .8, radioVol: .9, musicVol: .6, sfxVol: 1, voiceVol: 1, tts: true, vo: true, sens: 1, invert: false, q: 'auto', auto: true, bodycam: false, shiftLen: 25, assist: true, drive: 'easy', lane: true, fov: 62, subs: true, beacon: .6, calm: false, traffic: 'normal' } };
/** the side the steering wheel is on: in Thailand the right (-x of a vehicle that faces +z) */
export const DRV = -1;
export const on = (e, f) => G.bus.on(e, f); export const emit = (e, ...a) => G.bus.emit(e, ...a);
