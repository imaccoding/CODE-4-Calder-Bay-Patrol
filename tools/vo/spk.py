"""Is this the same voice? Speaker embedding with the Resemblyzer (Apache-2.0) weights from PyPI, plus median pitch."""
import os,importlib.util,numpy as np,torch,librosa
from batch import DEV
class Spk(torch.nn.Module):
    def __init__(s):
        super().__init__(); s.lstm=torch.nn.LSTM(40,256,3,batch_first=True); s.linear=torch.nn.Linear(256,256)
        d=os.path.dirname(importlib.util.find_spec('resemblyzer').origin); s.load_state_dict(torch.load(d+'/pretrained.pt',map_location='cpu',weights_only=True)['model_state'],strict=False); s.to(DEV).eval()
    @torch.no_grad()
    def __call__(s,y,sr):
        x=librosa.resample(y.astype(np.float32),orig_sr=sr,target_sr=16000); e=np.sqrt(np.mean(x*x))+1e-9; x=x*(10**(-30/20)/e); 
        while len(x)<25800: x=np.concatenate([x,x])
        M=librosa.feature.melspectrogram(y=x,sr=16000,n_fft=400,hop_length=160,n_mels=40).astype(np.float32).T; n=max(1,int(np.ceil((len(M)-160)/80))+1); W=[M[min(i*80,len(M)-160):][:160] for i in range(n)]
        _,(h,_)=s.lstm(torch.from_numpy(np.stack(W)).to(DEV)); r=torch.relu(s.linear(h[-1])); r=(r/r.norm(dim=1,keepdim=True)).mean(0); return (r/r.norm()).cpu().numpy()
def pitch(y,sr):
    """median voiced pitch from the autocorrelation, fast"""
    x=librosa.resample(y.astype(np.float32),orig_sr=sr,target_sr=8000); n=400; k=max(1,(len(x)-n)//160); F=np.stack([x[i*160:i*160+n] for i in range(k)]) if len(x)>n else x[None,:]; F=F-F.mean(1,keepdims=True); e=(F*F).sum(1); F=F[e>e.max()*.06]; S=np.abs(np.fft.rfft(F*np.hanning(F.shape[1]),1024))**2; a=np.fft.irfft(S)[:,:200]; a/=a[:,:1]+1e-12; w=np.fft.irfft(np.abs(np.fft.rfft(np.hanning(F.shape[1]),1024))**2)[:200]; w/=w[0]; a=a/np.maximum(w,.12); g=a[:,18:146]; b=g.max(1); r=[]
    for q,m in zip(g,b):
        if m<.55: continue
        i=next(i for i in range(1,len(q)-1) if (q[i]>=m*.9 and q[i]>=q[i-1] and q[i]>=q[i+1])) if any(q[i]>=m*.9 and q[i]>=q[i-1] and q[i]>=q[i+1] for i in range(1,len(q)-1)) else int(q.argmax()); r.append(8000/(i+18))
    return float(np.median(r)) if len(r)>3 else 0.
