// One shader for a whole family of materials. Every texture or colour that is written straight into a shader graph makes a new shader, and building one costs
// several milliseconds; here the graph only says "the material's own dMap" and each car or person brings its own pictures.
import * as THREE from 'three/webgpu';
import { nodeObject } from 'three/tsl';
class OwnNode extends THREE.ReferenceNode {
  static get type() { return 'OwnNode'; }
  /** in the shadow pass the renderer swaps the material; the values are still on the one it stands in for */
  updateReference(s) { const m = s.material, k = this.properties[0]; return this.reference = m && m[k] !== undefined ? m : s.renderer._currentSourceMaterial ?? m; }
}
const made = new Map();
/** a value kept on the material itself under this name; type: 'texture', 'color', 'float', 'vec3' … */
export const own = (name, type = 'float') => { const k = name + type; if (!made.has(k)) made.set(k, nodeObject(new OwnNode(name, type))); return made.get(k); };
const graphs = new Map();
/** build a set of nodes once per key */
export const shared = (key, f) => { if (!graphs.has(key)) graphs.set(key, f()); return graphs.get(key); };
