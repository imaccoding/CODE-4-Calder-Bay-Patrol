import {loadFBX,THREE} from './fbxnode.mjs';
for(const f of process.argv.slice(2)){const g=loadFBX(f);console.log('==',f.split('/').pop(),'rot',g.rotation.toArray().slice(0,3),'scale',g.scale.toArray(),'anims',g.animations.map(a=>a.name+' '+a.duration.toFixed(2)+' tr'+a.tracks.length));
g.updateMatrixWorld(true);
g.traverse(o=>{if(o.isMesh){const m=[].concat(o.material);const bb=new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld);console.log(' mesh',o.name,o.type,'v',o.geometry.attributes.position.count,'groups',o.geometry.groups.map(x=>[x.start,x.count,m[x.materialIndex]?.name]).join(' | '),Object.keys(o.geometry.attributes).join(),'bones',o.skeleton?.bones.length,'bb',bb.min.toArray().map(v=>v.toFixed(1)),bb.max.toArray().map(v=>v.toFixed(1)))}});
const bones=[];g.traverse(o=>{if(o.isBone)bones.push(o)});
if(process.env.B){console.log(bones.length,bones.map(b=>{const p=b.getWorldPosition(new THREE.Vector3());return b.name+'<'+(b.parent?.name||'')+'('+p.toArray().map(v=>v.toFixed(0))+')'}).join(' '))}
if(g.animations[0]){console.log(g.animations[0].tracks.slice(0,6).map(t=>t.name+' n'+t.times.length+' '+Array.from(t.values.slice(0,4)).map(v=>v.toFixed(2))+' ... '+Array.from(t.values.slice(-4)).map(v=>v.toFixed(2))).join('\n'))}
}
