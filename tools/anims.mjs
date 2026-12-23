// Rocketbox animation FBX -> packed clips
import fs from 'fs'; import path from 'path';
import {loadFBX,THREE} from './fbxnode.mjs';
const out=process.argv[2];const files=process.argv.slice(3);const heads=[],bins=[];let off=0;
for(const f of files){const name=path.basename(f,'.fbx');const g=loadFBX(f);const c=g.animations[0];
  const loco=/walk|run/.test(name);const fps=loco?30:15;const n=Math.max(2,Math.round(c.duration*fps)+1);
  const tr={};for(const t of c.tracks){const[m,,b,p]=t.name.match(/^(Bip0\d)_?(.*)\.(\w+)$/)||[];if(!m||/Footsteps/.test(b))continue;(tr[b||'Root']??={})[p]=t}
  const H={name,dur:c.duration,n,bones:[],k:[],off};const q=new THREE.Quaternion(),q2=new THREE.Quaternion();
  const samp=(t,time,size)=>{const T=t.times,V=t.values;let i=0;while(i<T.length-1&&T[i+1]<time)i++;const j=Math.min(i+1,T.length-1);const a=T[j]>T[i]?Math.min(1,Math.max(0,(time-T[i])/(T[j]-T[i]))):0;
    if(size===4){q.fromArray(V,i*4);q2.fromArray(V,j*4);if(q.dot(q2)<0)q2.set(-q2.x,-q2.y,-q2.z,-q2.w);q.slerp(q2,a);return q.toArray()}
    return [0,1,2].map(k=>V[i*3+k]*(1-a)+V[j*3+k]*a)};
  const root=tr.Root.position;const rp=[];for(let i=0;i<n;i++)rp.push(samp(root,c.duration*i/(n-1),3));
  const a=rp[0],b=rp[n-1];const dist=Math.hypot(b[0]-a[0],b[2]-a[2])*.01;H.speed=loco?+(dist/c.duration).toFixed(3):0;
  const pos=new Int16Array(n*4);rp.forEach((p,i)=>{let x=p[0],y=p[1],z=p[2];if(loco){const t=i/(n-1);x-=a[0]+(b[0]-a[0])*t;z-=a[2]+(b[2]-a[2])*t}pos.set([x*100|0,y*100|0,z*100|0,0],i*4)});// 0.01cm
  const chunks=[Buffer.from(pos.buffer)];
  for(const[bn,t]of Object.entries(tr)){if(!t.quaternion)continue;const arr=new Int16Array(n*4);let prev=null,vary=0;const first=samp(t.quaternion,0,4);
    for(let i=0;i<n;i++){let s=samp(t.quaternion,c.duration*i/(n-1),4);if(prev){let d=0;for(let k=0;k<4;k++)d+=s[k]*prev[k];if(d<0)s=s.map(v=>-v)}prev=s;let dd=0;for(let k=0;k<4;k++)dd+=s[k]*first[k];vary=Math.max(vary,1-Math.abs(dd));for(let k=0;k<4;k++)arr[i*4+k]=Math.round(s[k]*32767)}
    const isStatic=vary<2e-6;H.bones.push(bn);H.k.push(isStatic?1:n);chunks.push(Buffer.from((isStatic?arr.slice(0,4):arr).buffer))}
  const B=Buffer.concat(chunks);H.len=B.length;off+=B.length;heads.push(H);bins.push(B);}
let h=JSON.stringify(heads);while(h.length%4)h+=' ';const hd=Buffer.alloc(4);hd.writeUInt32LE(h.length);
fs.writeFileSync(out,Buffer.concat([hd,Buffer.from(h),...bins]));console.log(out,heads.map(h=>h.name+' '+h.dur.toFixed(1)+'s v'+h.speed).join(', '),(off/1e6).toFixed(1)+'MB');
