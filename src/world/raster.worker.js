// Unpacks a city's ground raster off the main thread, so that driving into a new city does not stutter
self.onmessage = async ({ data: { url, w, h } }) => {
  try {
    const b = await (await fetch(url)).arrayBuffer(), raw = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), N = w * h, px = new Uint8Array(N * 4);
    for (let k = 0; k < 4; k++) for (let y = 0, i = 0; y < h; y++) { let v = 0; for (let x = 0; x < w; x++, i++) { v = v + raw[k * N + i] & 255; px[i * 4 + k] = v; } }
    self.postMessage({ px }, [px.buffer]);
  } catch (e) { self.postMessage({ error: String(e) }); }
};
