// comrade1280 vehicle packs -> game vehicle files (x left, y up, +z forward; metres; ground at y=0)
import fs from 'fs'; import * as THREE from 'three';
const S=process.argv[2];
function load(f){const b=fs.readFileSync(f);const n=b.readUInt32LE(12);const j=JSON.parse(b.subarray(20,20+n));const bin=b.subarray(20+n+8);
  const acc=i=>{const a=j.accessors[i],bv=j.bufferViews[a.bufferView];const T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType];const c={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];const st=bv.byteStride||T.BYTES_PER_ELEMENT*c;const out=new T(a.count*c);for(let i=0;i<a.count;i++)for(let k=0;k<c;k++){const o=(bv.byteOffset||0)+(a.byteOffset||0)+i*st+k*T.BYTES_PER_ELEMENT;out[i*c+k]=T===Float32Array?bin.readFloatLE(o):T===Uint16Array?bin.readUInt16LE(o):T===Uint32Array?bin.readUInt32LE(o):bin[o]}return out};
  const nodes=j.nodes.map(n=>{const o=new THREE.Object3D();if(n.matrix){o.matrix.fromArray(n.matrix);o.matrix.decompose(o.position,o.quaternion,o.scale)}else{if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale)}o.name=n.name;return o});
  j.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>nodes[i].add(nodes[c])));const root=new THREE.Object3D();j.scenes[0].nodes.forEach(i=>root.add(nodes[i]));root.updateMatrixWorld(true);
  return {j,nodes,acc,prims:i=>j.nodes[i].mesh==null?[]:j.meshes[j.nodes[i].mesh].primitives.map(p=>({mat:j.materials[p.material].name,pos:acc(p.attributes.POSITION),nor:acc(p.attributes.NORMAL),uv:acc(p.attributes.TEXCOORD_0),ind:p.indices!=null?acc(p.indices):Uint32Array.from({length:acc(p.attributes.POSITION).length/3},(_, i)=>i)}))}}
const conv=(p,axis,flip)=>{const x=p[0],y=p[1],z=p[2];let r=axis==='y'?[x,z,-y]:[y,z,x];if(flip)r=[-r[0],r[1],-r[2]];return r};
class Part{constructor(){this.p=[];this.n=[];this.u=[];this.i=[]}
  add(pos,nor,uv,tris){const m=new Map();for(const v of tris){let k=m.get(v);if(k===undefined){k=this.p.length/3;m.set(v,k);this.p.push(...pos[v]);this.n.push(...nor[v]);this.u.push(uv[v*2],uv[v*2+1])}this.i.push(k)}}}
function write(name,parts,meta){const h={name,...meta,parts:{}};const bufs=[];let off=0;for(const[k,p]of Object.entries(parts)){if(!p.i.length)continue;const nv=p.p.length/3;const a=Buffer.from(new Float32Array(p.p).buffer),n=Buffer.from(new Int8Array(p.n.flatMap((v,i)=>i%3===2?[Math.round(v*127),0]:[Math.round(v*127)])).buffer),u=Buffer.from(new Float32Array(p.u).buffer),ix=Buffer.from(new Uint16Array(p.i.length%2?[...p.i,0]:p.i).buffer);h.parts[k]={nv,ni:p.i.length,off};bufs.push(a,n,u,ix);off+=a.length+n.length+u.length+ix.length}
  let s=JSON.stringify(h);while(s.length%4)s+=' ';const hd=Buffer.alloc(4);hd.writeUInt32LE(s.length);fs.writeFileSync(`public/assets/cars/${name}.car`,Buffer.concat([hd,Buffer.from(s),...bufs]));
  console.log(name,Object.entries(h.parts).map(([k,p])=>k+':'+p.ni/3).join(' '),'wheels',JSON.stringify(meta.wheels.map(w=>w.map(v=>+v.toFixed(2)))),'r',meta.wr.toFixed(3),'size',meta.size.map(v=>v.toFixed(2)).join('x'))}
function finish(name,parts,wheels,wr,extra={}){ // recentre on wheels
  const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];const p=parts.body.p;const gy=Math.min(...wheels.map(w=>w[1]))-wr;const cz=(Math.max(...wheels.map(w=>w[2]))+Math.min(...wheels.map(w=>w[2])))/2;
  for(const[k,pt]of Object.entries(parts)){if(k.startsWith('wheel'))continue;for(let i=0;i<pt.p.length;i+=3){pt.p[i+1]-=gy;pt.p[i+2]-=cz}}
  for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++){b[k]=Math.min(b[k],p[i+k]);b[k+3]=Math.max(b[k+3],p[i+k])}
  wheels=wheels.map(w=>[w[0],w[1]-gy,w[2]-cz]);wheels.sort((a,c)=>c[2]-a[2]||c[0]-a[0]);
  write(name,parts,{wheels,wr,size:[b[3]-b[0],b[4],b[5]-b[2]],zmin:b[2],zmax:b[5],...extra})}
// ---------- service pack: wheels are merged in the body, split them out
{const g=load(S+'/obja/8ff2a13f30914932a70c7950cfa58465.glb');const groups={ambulance:'ambulance',citybus:'citybus',fire_truck:'firetruck',garbage_truck:'garbage',police_sedan:'police',rdservtruck:'roadservice',school_bus:'schoolbus',taxi:'taxi',towtruck:'towtruck',postvan:'postvan'};
 for(const[gn,out]of Object.entries(groups)){const parts={body:new Part(),glass:new Part(),optics:new Part(),decal:new Part(),bar:new Part(),wheelL:new Part(),wheelR:new Part()};let wheels=[],wr=.35;
  g.nodes.forEach((nd,i)=>{if(!nd.name.startsWith(gn+'_'))return;for(const pr of g.prims(i)){const N=pr.pos.length/3;const P=[],Nn=[];for(let v=0;v<N;v++){const q=conv([pr.pos[v*3]/1000,pr.pos[v*3+1]/1000,pr.pos[v*3+2]/1000],'y');P.push(q);Nn.push(conv([pr.nor[v*3],pr.nor[v*3+1],pr.nor[v*3+2]],'y'))}
    const m=pr.mat.toLowerCase();let key='body';if(/decal/.test(m))key='decal';else if(/optics/.test(m))key='optics';else if(/glass/.test(m)){let my=0;for(const q of P)my+=q[1];my/=N;let xs=Math.max(...P.map(q=>q[1]))-Math.min(...P.map(q=>q[1]));key=xs<.25&&my>1.4&&out!=='citybus'?'bar':'glass'}
    if(key!=='body'){parts[key].add(P,Nn,pr.uv,pr.ind);continue}
    // weld + components
    const w=new Map(),id=new Int32Array(N);let c=0;for(let v=0;v<N;v++){const k=P[v].map(x=>x.toFixed(4)).join();let q=w.get(k);if(q===undefined){q=c++;w.set(k,q)}id[v]=q}
    const par=Int32Array.from({length:c},(_, i)=>i);const find=a=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a]}return a};
    for(let t=0;t<pr.ind.length;t+=3){const a=find(id[pr.ind[t]]),b=find(id[pr.ind[t+1]]),d=find(id[pr.ind[t+2]]);par[b]=a;par[find(d)]=a}
    const comps=new Map();for(let t=0;t<pr.ind.length;t+=3){const r=find(id[pr.ind[t]]);let o=comps.get(r);if(!o){o={t:[],b:[1e9,1e9,1e9,-1e9,-1e9,-1e9]};comps.set(r,o)}for(let k=0;k<3;k++){const v=pr.ind[t+k];o.t.push(v);for(let q=0;q<3;q++){o.b[q]=Math.min(o.b[q],P[v][q]);o.b[q+3]=Math.max(o.b[q+3],P[v][q])}}}
    const L=[...comps.values()];const tyres=L.filter(o=>o.b[1]<.06&&o.b[4]-o.b[1]>.5&&o.b[4]-o.b[1]<1.2&&Math.abs((o.b[4]-o.b[1])-(o.b[5]-o.b[2]))<.06&&o.b[3]-o.b[0]<1.05);
    const cl=[];for(const o of tyres){const ce=[(o.b[0]+o.b[3])/2,(o.b[1]+o.b[4])/2,(o.b[2]+o.b[5])/2],r=(o.b[4]-o.b[1])/2;const q=cl.find(e=>Math.sign(e.c[0])===Math.sign(ce[0])&&Math.hypot(e.c[1]-ce[1],e.c[2]-ce[2])<.1);if(!q)cl.push({c:ce,r,o:[]});else if(Math.abs(ce[0])>Math.abs(q.c[0]))q.c=ce}
    const used=new Set();for(const o of L){const ce=[(o.b[0]+o.b[3])/2,(o.b[1]+o.b[4])/2,(o.b[2]+o.b[5])/2];const q=cl.find(e=>Math.sign(e.c[0])===Math.sign(ce[0])&&Math.abs(ce[0]-e.c[0])<.6&&Math.hypot(e.c[1]-ce[1],e.c[2]-ce[2])<e.r*.5&&(o.b[4]-o.b[1])<=e.r*2.05&&(o.b[5]-o.b[2])<=e.r*2.05);if(q){q.o.push(o);used.add(o)}}
    wheels=cl.map(e=>e.c);wr=Math.max(...cl.map(e=>e.r));
    const L0=cl.filter(e=>e.c[0]>0).sort((a,b)=>b.c[2]-a.c[2])[0],R0=cl.filter(e=>e.c[0]<0).sort((a,b)=>b.c[2]-a.c[2])[0];
    for(const[e,k]of[[L0,'wheelL'],[R0,'wheelR']])if(e)for(const o of e.o)parts[k].add(P.map(q=>[q[0]-e.c[0],q[1]-e.c[1],q[2]-e.c[2]]),Nn,pr.uv,o.t);
    for(const o of L)if(!used.has(o))parts.body.add(P,Nn,pr.uv,o.t);
  }});
  finish(out,parts,wheels,wr,{pack:'s'});}}
// ---------- civilian pack
{const g=load(S+'/obja/20f9af9b8a404d5cb022ac6fe87f21f5.glb');const names={Compact:'compact',Coupe:'coupe',Hatchback:'hatch',minivan:'minivan',Offroad:'offroad',Pickup:'pickup',Sedan:'sedan',Sport:'sport',SUV:'suv',Wagon:'wagon'};
 const bodies=[],wh=[];g.nodes.forEach((nd,i)=>{const pr=g.prims(i);if(!pr.length)return;const m=pr[0].mat;const w=nd.matrixWorld;const o={i,nd,pr,m};const c=new THREE.Vector3();const bb=new THREE.Box3();const v=new THREE.Vector3();for(let k=0;k<pr[0].pos.length;k+=3)bb.expandByPoint(v.fromArray(pr[0].pos,k).applyMatrix4(w));bb.getCenter(c);o.c=c;if(/^Whee/.test(nd.name)){if(/^Whee/.test(m))wh.push(o)}else if(/Body/i.test(nd.name))bodies.push(o)});
 for(const[key,out]of Object.entries(names)){const mine=bodies.filter(b=>b.nd.name.toLowerCase().startsWith(key.toLowerCase()));const main=mine.find(b=>/^Body/.test(b.m));const inv=main.nd.matrixWorld.clone().invert();
  const bb=new THREE.Box3().setFromArray(main.pr[0].pos);const s=bb.getSize(new THREE.Vector3());const axis=s.x>s.y?'x':'y';const flip=false;
  const parts={body:new Part(),glass:new Part(),optics:new Part(),wheelL:new Part(),wheelR:new Part()};
  for(const b of mine)for(const pr of b.pr){const k=/^Glass/.test(pr.mat)?'glass':/^Optics/.test(pr.mat)?'optics':'body';const P=[],N=[];for(let v=0;v<pr.pos.length;v+=3){P.push(conv([pr.pos[v]/1000,pr.pos[v+1]/1000,pr.pos[v+2]/1000],axis,flip));N.push(conv([pr.nor[v],pr.nor[v+1],pr.nor[v+2]],axis,flip))}parts[k].add(P,N,pr.uv,pr.ind)}
  const mm=wh.map(w=>({w,d:Math.hypot(w.c.x-main.c.x,w.c.z-main.c.z)})).sort((a,b)=>a.d-b.d).slice(0,4).map(q=>q.w);
  const cs=mm.map(w=>{const mt=inv.clone().multiply(w.nd.matrixWorld);const pr=w.pr[0];const P=[],N=[];const v=new THREE.Vector3(),nm=new THREE.Matrix3().getNormalMatrix(mt);const b3=[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(let k=0;k<pr.pos.length;k+=3){v.fromArray(pr.pos,k).applyMatrix4(mt);const q=conv([v.x/1000,v.y/1000,v.z/1000],axis,flip);P.push(q);for(let z=0;z<3;z++){b3[z]=Math.min(b3[z],q[z]);b3[z+3]=Math.max(b3[z+3],q[z])}v.fromArray(pr.nor,k).applyMatrix3(nm).normalize();N.push(conv([v.x,v.y,v.z],axis,flip))}
    return{c:[(b3[0]+b3[3])/2,(b3[1]+b3[4])/2,(b3[2]+b3[5])/2],r:(b3[4]-b3[1])/2,P,N,pr,mat:pr.mat}});
  if(process.env.DBG)console.log(out,axis,mm.map(w=>w.nd.name+' '+w.c.toArray().map(v=>v.toFixed(2))),main.c.toArray().map(v=>v.toFixed(2)),cs.map(c=>c.c.map(v=>v.toFixed(2))));
  // straighten bodies whose mesh is yawed inside its own node
  {const f=cs.slice().sort((a,b)=>b.c[2]-a.c[2]);const mz=(a,b,k)=>(a.c[k]+b.c[k])/2;const yaw=Math.atan2(mz(f[0],f[1],0)-mz(f[2],f[3],0),mz(f[0],f[1],2)-mz(f[2],f[3],2));if(Math.abs(yaw)>.03){const c=Math.cos(-yaw),s2=Math.sin(-yaw);const R=q=>{const x=q[0]*c+q[2]*s2,z=-q[0]*s2+q[2]*c;q[0]=x;q[2]=z};for(const k of['body','glass','optics'])for(const arr of[parts[k].p,parts[k].n])for(let i=0;i<arr.length;i+=3){const q=[arr[i],arr[i+1],arr[i+2]];R(q);arr[i]=q[0];arr[i+2]=q[2]}
    for(const w of cs){R(w.c);w.P=w.P.map(q=>{q=[...q];R(q);return q});w.N.forEach(R)}console.log(out,'yaw fixed',yaw.toFixed(3))}}
  for(const[sg,k]of[[1,'wheelL'],[-1,'wheelR']]){const e=cs.find(c=>Math.sign(c.c[0])===sg);parts[k].add(e.P.map(q=>[q[0]-e.c[0],q[1]-e.c[1],q[2]-e.c[2]]),e.N,e.pr.uv,e.pr.ind)}
  finish(out,parts,cs.map(c=>c.c),Math.max(...cs.map(c=>c.r)),{pack:'c',bm:main.m,wm:cs[0].mat});}}
