import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { port: 5180, strictPort: true, hmr: false, fs: { strict: false } },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  optimizeDeps: { include: ['three', 'three/webgpu', 'three/tsl', 'three/addons/loaders/GLTFLoader.js', 'three/addons/csm/CSMShadowNode.js', 'three/addons/utils/BufferGeometryUtils.js', 'three/addons/tsl/display/SSRNode.js', 'three/addons/tsl/display/BloomNode.js', 'three/addons/tsl/display/TRAANode.js', 'three/addons/tsl/display/SharpenNode.js'] },
});
