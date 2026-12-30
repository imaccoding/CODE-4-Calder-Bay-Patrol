// Unpacks a city's ground raster off the main thread, so that driving into a new city does not stutter
self.onmessage = async ({ data: { url, w, h } }) => {
  try {
    const b = await (await fetch(url)).arrayBuffer(), raw = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), N = w * h, px = new Uint8Array(N * 4);
    for (let k = 0; k < 4; k++) for (let y = 0, i = 0; y < h; y++) { let v = 0; for (let x = 0; x < w; x++, i++) { v = v + raw[k * N + i] & 255; px[i * 4 + k] = v; } }
    // Where two carriageways run side by side, the ground between them can be thinner than this map (1 m a pixel) is able to draw: its kerbs then
    // break into loose stones in the middle of the road. A strip that gets nowhere further than 0.8 m from tarmac becomes tarmac (channel 0 is the
    // distance to the nearest road: 128 at its edge, 28 a metre)
    const EDGE = 128, THIN = EDGE + 22, thin = [];
    for (let y = 2; y < h - 2; y++) for (let x = 2, i = y * w + 2; x < w - 2; x++, i++) {
      const v = px[i * 4]; if (v < EDGE || v >= THIN) continue;
      let wide = false; for (let b = -2; b <= 2 && !wide; b++) for (let a = -2; a <= 2; a++) if (px[(i + b * w + a) * 4] >= THIN) { wide = true; break; }
      if (!wide) thin.push(i);
    }
    for (const i of thin) px[i * 4] = EDGE - 20;
    self.postMessage({ px }, [px.buffer]);
  } catch (e) { self.postMessage({ error: String(e) }); }
};
