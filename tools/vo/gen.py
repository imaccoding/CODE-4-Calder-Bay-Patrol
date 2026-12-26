"""Speaks every job with VoxCPM2 (Apache-2.0) and checks each clip with Whisper. python gen.py <jobs.json> <out dir> [refs|all]  (resumable)
Without a graphics card it runs on the processor, slowly and with a smaller Whisper. VO_SHARD=2/8 does the third of eight equal parts, so that several machines can share the work."""
import os,sys,json,time,glob,re,difflib,random
W=os.environ.get('VO_MODELS','hf'); os.environ['HF_HOME']=os.path.abspath(W); os.environ['HF_HUB_OFFLINE']='1'
import warnings; warnings.filterwarnings('ignore')
import numpy as np,torch,soundfile as sf,librosa
H=os.path.dirname(os.path.abspath(__file__)); jobs=json.load(open(sys.argv[1],encoding='utf8')); OUT=sys.argv[2]; mode=sys.argv[3] if len(sys.argv)>3 else 'all'
if os.environ.get('VO_SHARD'):
    a,b=map(int,os.environ['VO_SHARD'].split('/')); jobs.sort(key=lambda j:(j['v'],'split' in j,len(j['text']))); T=sum(len(j['text'])+25 for j in jobs); at=0; mine=[]
    for j in jobs:
        if int(at*b/T)==a: mine.append(j)
        at+=len(j['text'])+25
    jobs=mine
sys.path.insert(0,H)
from voxcpm import VoxCPM; from batch import Batch,DEV; from spk import Spk,pitch; from itertools import groupby
m=VoxCPM.from_pretrained(glob.glob(f'{W}/hub/models--openbmb--VoxCPM2/snapshots/*')[0],load_denoiser=False,optimize=False); SR=m.tts_model.sample_rate; G=Batch(m)
from transformers import WhisperProcessor,WhisperForConditionalGeneration
GPU=DEV=='cuda'; WT=torch.float16 if GPU else torch.float32; LANG=dict(language='en',task='transcribe') if GPU else {}
wp=glob.glob(f"{W}/hub/models--openai--whisper-{'large-v3-turbo' if GPU else 'small.en'}/snapshots/*")[0]; P=WhisperProcessor.from_pretrained(wp); A=WhisperForConditionalGeneration.from_pretrained(wp,dtype=WT).to(DEV).eval()
import logging; logging.disable(logging.WARNING)
def hear(Y):
    x=[librosa.resample(y,orig_sr=SR,target_sr=16000) for y in Y]; r=[]
    for i in range(0,len(x),16):
        f=P(x[i:i+16],sampling_rate=16000,return_tensors='pt').input_features.to(DEV,WT)
        with torch.no_grad(): r+=P.batch_decode(A.generate(f,max_new_tokens=160,**LANG),skip_special_tokens=True)
    return r
one='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); tens='x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def num(n): n=int(n); return one[n] if n<20 else tens[n//10]+(one[n%10] if n%10 else '') if n<100 else ''.join(num(d) for d in str(n))
def flat(t): t=re.sub(r'\d+',lambda k:' '+num(k[0])+' ',t.lower().replace('$',' dollars ').replace('%',' percent ')); t=t.replace(' oh ',' zero ').replace('okay','ok').replace('alright','all right'); return re.sub(r'[^a-z]','',t)
def sim(a,b): a,b=flat(a),flat(b); return difflib.SequenceMatcher(None,a,b,autojunk=False).ratio()
def env(y,n=240): return np.sqrt(np.convolve(y*y,np.ones(n)/n,'same')+1e-12)
def trim(y):
    e=env(y); t=max(e.max()*.02,1e-4); k=np.where(e>t)[0]; a=max(0,k[0]-int(.02*SR)); b=min(len(y),k[-1]+int(.07*SR)); y=y[a:b].copy(); n=int(.006*SR); y[:n]*=np.linspace(0,1,n); q=int(.03*SR); y[-q:]*=np.linspace(1,0,q); return y
def cuts(y,N):
    """split a spoken list at its N-1 longest pauses"""
    if N==1: return [trim(y)],9
    e=env(y,480); lo=e<e.max()*.035; r=[]; s=None
    for i in range(0,len(y),48):
        if lo[i] and s is None: s=i
        if not lo[i] and s is not None: r.append((s,i)); s=None
    r=[(a,b) for a,b in r if a>.12*SR]; r.sort(key=lambda t:t[0]-t[1])
    if len(r)<N-1: return None,0
    used=sorted(r[:N-1]); rest=r[N-1][1]-r[N-1][0] if len(r)>N-1 else 1; mg=min(b-a for a,b in used)/max(rest,480); c=[0]+[(a+b)//2 for a,b in used]+[len(y)]
    return [trim(y[c[i]:c[i+1]]) for i in range(N)],mg
def f0(y): x=librosa.resample(y,orig_sr=SR,target_sr=16000); p,v,_=librosa.pyin(x,fmin=55,fmax=480,sr=16000,frame_length=1024); p=p[v]; return float(np.median(p)) if len(p) else 0
os.makedirs(f'{OUT}/refs',exist_ok=True); V={}
for l in open(f'{H}/voices.txt',encoding='utf8'):
    if l.startswith('#') or not l.strip(): continue
    v,r,d,t,sh=l.strip().split('|'); lo,hi=map(int,r.split('-')); V[v]=dict(lo=lo,hi=hi,sh=sh); fn=f'{OUT}/refs/{v}.wav'
    if os.path.exists(fn): continue
    best=None; mid=(lo*hi)**.5; torch.manual_seed(1000+len(v)); Y=[trim(np.asarray(y,np.float32)) for y in G([f'({d}){t}']*8,None,steps=10) if y is not None]
    for y,h in zip(Y,hear(Y)):
        q=sim(h,t); p=f0(y); sc=q-abs(np.log2(max(p,40)/mid))*.35-(0 if lo<=p<=hi else .5)
        if best is None or sc>best[0]: best=(sc,y,p)
    sf.write(fn,best[1],SR); print('REF',v,round(best[0],3),round(best[2]),flush=True)
if mode=='refs': sys.exit()
log=open(f'{OUT}/log.jsonl','a',encoding='utf8'); T=time.time(); n=0; todo=[j for j in jobs if not os.path.exists(f"{OUT}/{j['id']}.wav") and not os.path.exists(f"{OUT}/{j['id']}_0.wav")]; print(len(todo),'to do',flush=True)
for j in jobs: os.makedirs(os.path.dirname(f"{OUT}/{j['id']}"),exist_ok=True)
BS=24 if GPU else 10; S=Spk(); E={v:S(*sf.read(f'{OUT}/refs/{v}.wav')) for v in V}; LOUD=re.compile('shout|yell|scream|cry|sob|panic|excit|laugh|furious|playful|cheer|loud|hyster|shock|begg',re.I)
def same(j,y):
    """penalty when a clip drifts away from its own voice"""
    v=V[j['v']]; p=pitch(y,SR); s=float(S(y,SR)@E[j['v']]); wild=bool(LOUD.search(j['style'])); top=v['hi']*(2 if wild else 1.3); w=0
    if p>top: w+=.08+min(.4,np.log2(p/top))
    if len(y)>SR: w+=max(0,(.66 if wild else .76)-s)*2
    return w,round(p),round(s,2)
def grade(j,y,h):
    N=len(j['split']) if 'split' in j else 0; d=len(y)/SR; q=sim(h,j['text']); pace=len(j['text'])/d; w,j['p0'],j['s0']=same(j,y); q-=w
    if not N: return q-(0 if 6<pace<26 else .25),None
    parts,mg=cuts(y,N); ok=parts is not None and all(.14<len(p)/SR<2.2 for p in parts) and mg>1.15; return q-(0 if ok else .4),parts or []
R='om m1 brooks mercer dawson chen hollis mom kid eld d o m2 of f1 f2 m3 f3'.split(); todo.sort(key=lambda j:(R.index(j['v']),'split' in j))
for (v,_),g in groupby(todo,key=lambda j:(j['v'],'split' in j)):
    g=sorted(g,key=lambda j:len(j['text'])+len(j['style'])*.2)
    for c in range(0,len(g),BS*3):
        best={}; left=g[c:c+BS*3]
        for k in range(5):
            Y=[]
            for i in range(0,len(left),BS):
                b=left[i:i+BS]; torch.manual_seed(7+k*101+i+len(b[0]['text']))
                Y+=[(j,trim(np.asarray(y,np.float32))) for j,y in zip(b,G([f"({V[v]['sh']}, {j['style'] if k<3 else j['style'].split(',')[0]}){j['text']}" for j in b],f"{OUT}/refs/{v}.wav")) if y is not None and len(y)>SR*.15 and np.abs(y).max()>.01]
            for (j,y),h in zip(Y,hear([y for _,y in Y])):
                sc,parts=grade(j,y,h)
                if j['id'] not in best or sc>best[j['id']][0]: best[j['id']]=(sc,y,h,parts,k,j['p0'],j['s0'])
            left=[j for j in left if j['id'] not in best or best[j['id']][0]<=(.86 if 'split' in j else .93)]
            if not left: break
        for j in g[c:c+BS*3]:
            if j['id'] not in best: print('FAIL',j['id'],flush=True); continue
            sc,y,h,parts,k,p0,s0=best[j['id']]; fn=f"{OUT}/{j['id']}"
            if 'split' in j:
                for i,p in enumerate(parts): sf.write(f'{fn}_{i}.wav',p,SR)
            else: sf.write(f'{fn}.wav',y,SR)
            log.write(json.dumps(dict(id=j['id'],sc=round(sc,3),k=k,d=round(len(y)/SR,2),hz=p0,same=s0,want=j['text'],got=h),ensure_ascii=False)+'\n'); n+=1
        log.flush(); e=time.time()-T; print(v,n,'/',len(todo),'retry left',len(left),'eta min',round(e/n*(len(todo)-n)/60,1),flush=True)
print('DONE',n,round((time.time()-T)/60,1),'min',flush=True)
