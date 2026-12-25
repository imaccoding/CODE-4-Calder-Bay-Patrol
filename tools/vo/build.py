"""Levels and encodes the generated clips: python build.py <gen out dir> <base.json> <game vo dir> [add]  -> <voice>/<id>.ogg, rad_<voice>.ogg, vo.json  (repeatable, only encodes what changed)
add: keep every clip that is there and only put the new ones in; new radio phrases go into a further file, rad_<voice>_1.ogg"""
import sys,os,json,subprocess as S,glob,wave
import numpy as np
from concurrent.futures import ThreadPoolExecutor as T
G,BASE,O=sys.argv[1:4]; B=json.load(open(BASE,encoding='utf8')); os.makedirs(O,exist_ok=True)
def rd(f):
    with wave.open(f) as w: return np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768,w.getframerate()
def level(y,sr,tg=-19.5,pk=.89):
    n=int(sr*.03); k=max(1,len(y)//n); e=np.sqrt(np.mean(y[:k*n].reshape(k,-1)**2,1)) if len(y)>=n else np.array([np.sqrt(np.mean(y*y))]); a=e[e>e.max()*.12]; g=10**(tg/20)/np.sqrt(np.mean(a**2)); y=y*g; t=pk*.7; m=np.abs(y)>t; y=np.where(m,np.sign(y)*(t+(pk-t)*np.tanh((np.abs(y)-t)/(pk-t))),y); return y
def enc(y,sr,fn,br):
    p=S.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af','highpass=f=65','-c:a','libopus','-b:a',br,'-application','audio',fn],input=y.astype(np.float32).tobytes(),capture_output=True); assert p.returncode==0,p.stderr[-300:]
ADD=len(sys.argv)>4; M=dict(pats=B['pats'],vo={},rad={})
if ADD: M=json.load(open(f'{O}/vo.json',encoding='utf8')); M['pats']=B['pats']
def one(f):
    v,k=os.path.basename(os.path.dirname(f)),os.path.basename(f)[:-4]; fn=f'{O}/{v}/{k}.ogg'; y,sr=rd(f)
    if not os.path.exists(fn) or os.path.getmtime(fn)<os.path.getmtime(f): enc(level(y,sr),sr,fn,'40k')
    return v,k,round(len(y)/sr,2)
F=sorted(glob.glob(f'{G}/vo/*/*.wav')); [os.makedirs(f'{O}/{v}',exist_ok=True) for v in {os.path.basename(os.path.dirname(f)) for f in F}]
with T(12) as p:
    for v,k,d in p.map(one,F): M['vo'].setdefault(v,{})[k]=d
miss=0
def spr(v):
    was=M['rad'].get(v,{}) if ADD else {}; n=1+max([r[2] if len(r)>2 else 0 for r in was.values()],default=-1); D={p:r for p,r in B['rad'][v].items() if p not in was}; P=[]; at=0; R={}; m=0; sr=48000; gap=np.zeros(int(sr*.06),np.float32); at=len(gap)/sr; P.append(gap)
    for p,r in D.items():
        f=f'{G}/{r}.wav' if isinstance(r,str) else f'{G}/{r[0]}_{r[1]}.wav'
        if not os.path.exists(f): m+=1; continue
        y,sr=rd(f); y=level(y,sr); R[p]=[round(at,3),round(len(y)/sr,3)]+([n] if n else []); P+=[y,np.zeros(int(sr*.06),np.float32)]; at+=len(y)/sr+int(sr*.06)/sr
    if R: enc(np.concatenate(P),sr,f'{O}/rad_{v}{f"_{n}" if n else ""}.ogg','32k')
    return v,{**was,**R},m,at
with T(6) as p:
    for v,R,m,at in p.map(spr,B['rad']): M['rad'][v]=R; miss+=m; print('radio',v,len(R),'phrases',round(at),'s missing',m)
json.dump(M,open(f'{O}/vo.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':')); keep={f'{v}/{k}.ogg' for v,x in M['vo'].items() for k in x}
for f in glob.glob(f'{O}/*/*.ogg'):
    if '/'.join(f.replace('\\','/').split('/')[-2:]) not in keep: os.remove(f)
print({v:len(x) for v,x in M['vo'].items()},'clips; missing radio',miss,'; MB',round(sum(os.path.getsize(f) for f in glob.glob(f'{O}/**/*.*',recursive=True))/1e6,1))
