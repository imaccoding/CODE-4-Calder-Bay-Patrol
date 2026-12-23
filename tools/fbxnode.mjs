import fs from 'fs';
globalThis.self=globalThis; globalThis.window=globalThis;
globalThis.document={createElementNS:(n,t)=>({addEventListener(){},removeEventListener(){},style:{},set src(v){},get src(){return ''}})};
import * as THREE from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
export {THREE};
export function loadFBX(p){const b=fs.readFileSync(p);const w=console.warn;console.warn=()=>{};const l=new FBXLoader();const r=l.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');console.warn=w;return r}
