"""Batched VoxCPM2 decoding: several lines of one voice at once (left padded, own KV cache). Same maths as the library's one-at-a-time loop."""
DEV='cuda' if __import__('torch').cuda.is_available() else 'cpu'
import re,math,torch,torch.nn.functional as F
from voxcpm.modules.minicpm4.model import apply_rotary_pos_emb as rope
class Batch:
    def __init__(s,m):
        s.m=m.tts_model; s.ref={}
        if DEV=='cpu': s.m.base_lm.kv_cache=s.m.residual_lm.kv_cache=None; s.m.to(torch.float32); s.m.config.dtype='float32'  # most processors have no bfloat16
        s.dt=s.m._dtype()
    def _lm(s,lm,x,pos,mask,kv,at):
        """x [B,T,H]; writes keys and values at [at:at+T] and attends to everything up to there"""
        T=x.size(1); pe=None
        if lm.rope_emb is not None: c,q=lm.rope_emb(pos); pe=(c.unsqueeze(1),q.unsqueeze(1))
        for i,l in enumerate(lm.layers):
            a=l.self_attn; h=l.input_layernorm(x); B=h.size(0); q=a.q_proj(h).view(B,T,a.num_heads,a.head_dim).transpose(1,2); k=a.k_proj(h).view(B,T,a.num_key_value_heads,a.head_dim).transpose(1,2); v=a.v_proj(h).view(B,T,a.num_key_value_heads,a.head_dim).transpose(1,2)
            if pe: q,k=rope(q,k,*pe)
            K,V=kv[i]; K[:,:,at:at+T]=k; V[:,:,at:at+T]=v
            o=F.scaled_dot_product_attention(q,K[:,:,:at+T],V[:,:,:at+T],attn_mask=mask,enable_gqa=True).transpose(1,2).reshape(B,T,-1); o=a.o_proj(o); r=l.scale_depth/math.sqrt(l.num_hidden_layers) if l.use_mup else 1.0
            x=x+o*r; x=x+l.mlp(l.post_attention_layernorm(x))*r
        return lm.norm(x)
    def _kv(s,lm,B,L): a=lm.layers[0].self_attn; return [(torch.zeros(B,a.num_key_value_heads,L,a.head_dim,device=DEV,dtype=s.dt),torch.zeros(B,a.num_key_value_heads,L,a.head_dim,device=DEV,dtype=s.dt)) for _ in lm.layers]
    @torch.inference_mode()
    def __call__(s,texts,ref,cfg=2.0,steps=9):
        m=s.m; P,D=m.patch_size,m.audio_vae.latent_dim; R=[]; lim=[]
        if ref and ref not in s.ref: s.ref[ref]=m._encode_wav(ref,padding_mode='right')
        rt,rf,rm,ra=m._make_ref_prefix(s.ref[ref],torch.device('cpu')) if ref else (torch.zeros(0,dtype=torch.int32),torch.zeros(0,P,D),torch.zeros(0,dtype=torch.int32),torch.zeros(0,dtype=torch.int32))
        for t in texts:
            k=torch.LongTensor(m.text_tokenizer(re.sub(r'\s+',' ',t))); lim.append(int(len(k)*6+10)); k=torch.cat([k,torch.tensor([m.audio_start_token])]); n=len(k)
            R.append((torch.cat([rt.long(),k]),torch.cat([rf,torch.zeros(n,P,D)]),torch.cat([rm,torch.ones(n,dtype=torch.int32)]),torch.cat([ra,torch.zeros(n,dtype=torch.int32)])))
        B=len(R); L=max(len(r[0]) for r in R); N=max(lim); pad=torch.tensor([L-len(r[0]) for r in R]); tk=torch.zeros(B,L,dtype=torch.long); ft=torch.zeros(B,L,P,D); tm=torch.zeros(B,L,dtype=torch.int32); am=torch.zeros(B,L,dtype=torch.int32)
        for i,r in enumerate(R): p=int(pad[i]); tk[i,p:]=r[0]; ft[i,p:]=r[1]; tm[i,p:]=r[2]; am[i,p:]=r[3]
        tk,tm,am,pad=(x.to(DEV) for x in (tk,tm,am,pad)); ft=ft.to(DEV).to(s.dt); fe=m.enc_to_lm_proj(m.feat_encoder(ft)); sc=m.config.lm_config.scale_emb if m.config.lm_config.use_mup else 1.0
        x=tm.unsqueeze(-1)*(m.base_lm.embed_tokens(tk)*sc)+am.unsqueeze(-1)*fe; ar=torch.arange(L+N+1,device=DEV); ok=ar[None]>=pad[:,None]; pos=(ar[None,:L]-pad[:,None]).clamp(min=0)
        mask=(torch.tril(torch.ones(L,L,dtype=torch.bool,device=DEV))[None]&ok[:,None,:L])|torch.eye(L,dtype=torch.bool,device=DEV)[None]; mask=mask[:,None]; k1=s._kv(m.base_lm,B,L+N+1); k2=s._kv(m.residual_lm,B,L+N+1)
        h=s._lm(m.base_lm,x.to(s.dt),pos,mask,k1,0); h=m.fsq_layer(h)*am.unsqueeze(-1)+h*tm.unsqueeze(-1); lh=h[:,-1]; rh=s._lm(m.residual_lm,m.fusion_concat_proj(torch.cat((h,am.unsqueeze(-1)*fe),-1)),pos,mask,k2,0)[:,-1]
        cond=ft[:,-1]; out=[]; end=torch.zeros(B,dtype=torch.long,device=DEV); lt=torch.tensor(lim,device=DEV)
        for i in range(N):
            pf=m.feat_decoder(mu=torch.cat((m.lm_to_dit_proj(lh),m.res_to_dit_proj(rh)),-1),patch_size=P,cond=cond.transpose(1,2).contiguous(),n_timesteps=steps,cfg_value=cfg).transpose(1,2)
            out.append(pf); cond=pf; e=m.enc_to_lm_proj(m.feat_encoder(pf.unsqueeze(1))); st=m.stop_head(m.stop_actn(m.stop_proj(lh))).argmax(-1); fin=((st==1)&(i>2))|(i+1>=lt); end=torch.where((end==0)&fin,i+1,end)
            if i%3==2 and bool((end>0).all()): break
            c=L+i; q=ok[:,None,None,:c+1]; po=(c-pad)[:,None]; lh=m.fsq_layer(s._lm(m.base_lm,e,po,q,k1,c))[:,0]; rh=s._lm(m.residual_lm,m.fusion_concat_proj(torch.cat((lh,e[:,0]),-1))[:,None],po,q,k2,c)[:,0]
        z=torch.stack(out,1); W=[]
        for i in range(B):
            n=int(end[i]) or z.size(1); W.append(None if n>=lim[i] else m.audio_vae.decode(z[i:i+1,:n].reshape(1,n*P,D).transpose(1,2).to(torch.float32)).reshape(-1).cpu().numpy())
        return W
