// Rocketbox FBX -> compact .chr (json header + binary). usage: node chars.mjs outDir file...
import fs from 'fs'; import path from 'path';
import {loadFBX,THREE} from './fbxnode.mjs';
const out=process.argv[2];
for(const f of process.argv.slice(3)){
  const name=path.basename(f,'.fbx');const g=loadFBX(f);g.updateMatrixWorld(true);
  let mesh;g.traverse(o=>{if(o.isSkinnedMesh&&(!mesh||o.geometry.attributes.position.count>mesh.geometry.attributes.position.count))mesh=o});
  const sk=mesh.skeleton,geo=mesh.geometry,mats=[].concat(mesh.material);
  // bones including root
  const list=[];(function rec(o,p){if(o.isBone||/^Bip0\d$/.test(o.name)){if(/Footsteps/.test(o.name))return;const i=list.length;list.push({o,p});o.children.forEach(c=>rec(c,i))}else o.children.forEach(c=>rec(c,p))})(g,-1);
  const clean=n=>n.replace(/^Bip0\d_?/,'')||'Root';
  const idx=new Map(list.map((b,i)=>[b.o,i]));
  const skinMap=sk.bones.map(b=>idx.has(b)?idx.get(b):0);
  const bones=list.map(({o,p})=>({n:clean(o.name),p,t:o.position.toArray().map(v=>+(v*0.01).toFixed(6)),q:o.quaternion.toArray().map(v=>+v.toFixed(6))}));
  // rebuild inverse binds in metre space
  const inv=new Array(list.length).fill(null);
  sk.bones.forEach((b,i)=>{const k=skinMap[i];const m=sk.boneInverses[i].clone().multiply(mesh.bindMatrix);
    // scale: metres
    const s=new THREE.Matrix4().makeScale(.01,.01,.01),si=new THREE.Matrix4().makeScale(100,100,100);
    inv[k]=s.clone().multiply(m).multiply(si).toArray().map(v=>+v.toFixed(6))});
  for(let i=0;i<list.length;i++)if(!inv[i])inv[i]=new THREE.Matrix4().copy(list[i].o.matrixWorld).invert().toArray();
  const P=geo.attributes.position,N=geo.attributes.normal,U=geo.attributes.uv,SI=geo.attributes.skinIndex,SW=geo.attributes.skinWeight;
  const wm=mesh.matrixWorld;const v=new THREE.Vector3();
  const by={};for(const gr of geo.groups){const m=mats[gr.materialIndex].name.replace(/^[a-z]+\d+_/,'');(by[m]??=[]).push([gr.start,gr.count])}
  const map=new Map(),pos=[],nor=[],uv=[],si=[],sw=[],ind=[],groups=[];
  for(const [m,rs] of Object.entries(by)){const st=ind.length;for(const[s,c]of rs)for(let i=s;i<s+c;i++){
      const key=[P.getX(i).toFixed(3),P.getY(i).toFixed(3),P.getZ(i).toFixed(3),N.getX(i).toFixed(2),N.getY(i).toFixed(2),N.getZ(i).toFixed(2),U.getX(i).toFixed(5),U.getY(i).toFixed(5),m].join();
      let k=map.get(key);if(k===undefined){k=pos.length/3;map.set(key,k);
        v.fromBufferAttribute(P,i);pos.push(v.x*.01,v.y*.01,v.z*.01);v.fromBufferAttribute(N,i).normalize();nor.push(v.x*127|0,v.y*127|0,v.z*127|0,0);uv.push(U.getX(i),U.getY(i));
        const w=[SW.getX(i),SW.getY(i),SW.getZ(i),SW.getW(i)];const sum=w[0]+w[1]+w[2]+w[3]||1;
        const wi=w.map(x=>Math.round(x/sum*255));wi[0]+=255-(wi[0]+wi[1]+wi[2]+wi[3]);sw.push(...wi);si.push(skinMap[SI.getX(i)]||0,skinMap[SI.getY(i)]||0,skinMap[SI.getZ(i)]||0,skinMap[SI.getW(i)]||0)}
      ind.push(k)}
    groups.push({m,s:st,c:ind.length-st})}
  const nv=pos.length/3;const parts=[Buffer.from(new Float32Array(pos).buffer),Buffer.from(new Int8Array(nor).buffer),Buffer.from(new Float32Array(uv).buffer),Buffer.from(new Uint8Array(si)),Buffer.from(new Uint8Array(sw)),Buffer.from(new Uint16Array(ind).buffer)];
  let h=JSON.stringify({name,nv,ni:ind.length,groups,bones,inv});while(h.length%4)h+=' ';
  const hd=Buffer.alloc(4);hd.writeUInt32LE(h.length);fs.writeFileSync(path.join(out,name+'.chr'),Buffer.concat([hd,Buffer.from(h),...parts]));
  console.log(name,'v',nv,'tri',ind.length/3,'bones',bones.length,groups.map(x=>x.m).join());
}
