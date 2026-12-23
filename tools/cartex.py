import sys,glob,os,re
from PIL import Image
import numpy as np
from concurrent.futures import ProcessPoolExecutor
S,O=sys.argv[1],sys.argv[2]
civ={'compact':('Body_4','Body_5','Wheel_2'),'coupe':('Body_0_7','Body_0_8','Wheel_0_9'),'hatch':('Body_1_11','Body_1_12','Wheek_13'),'minivan':('Body_2_17','Body_2_18','Wheel_1_15'),'offroad':('Body_3_21','Body_3_22','Wheel_2_19'),'pickup':('Body_4_25','Body_4_26','Wheel_3_23'),'sedan':('Body_5_27','Body_5_28','Wheel_4_29'),'sport':('Body_6_33','Body_6_34','Wheel_5_31'),'suv':('Body_7_35','Body_7_36','Wheel_6_23'),'wagon':('Body_8_37','Body_8_38','Wheel_7_29')}
srv={'ambulance':('ambulance_0','ambulance_1','decals_tex_3'),'citybus':('citybus_5','citybus_6','CityBus_decals_9'),'firetruck':('firetruck_10','firetruck_11','firetruck_decals_15'),'garbage':('garbagetruck_tex_16','garbagetruck_tex_17',None),'police':('police_sedan_20','police_sedan_21','police_decal_25'),'roadservice':('cervicetruck_tex_26','cervicetruck_tex_27','decals_tex_0_30'),'schoolbus':('schoolbus_tex_31','schoolbus_tex_32','decals_tex_1_35'),'taxi':('taxi_36','taxi_37','taxi_decal_40'),'towtruck':('towtruck_41','towtruck_42',None),'postvan':('postvan_46','postvan_47','postvan_decal_49')}
def L(n):return np.asarray(Image.open(glob.glob(f'{S}/cartex/{n}.*')[0]).convert('RGB')).astype(float)/255
def mr(n,s=512): # g rough b metal
    Image.open(glob.glob(f'{S}/cartex/{n}.*')[0]).convert('RGB').resize((s,s),Image.LANCZOS).save(f'{O}/{sys.argv[3] if 0 else ""}tmp') if 0 else None
def doc(k):
    a,b,w=civ[k];c=L('c_'+a);m=L('c_'+b)
    mask=(m[...,1]<.35)&((m[...,2]<.35) if k!='sport' else True)
    sat=c.max(-1);lum=c.max(-1) # paint is a pure hue*shade
    ref=np.percentile(lum[mask],92);g=np.clip(lum/ref,0,1.4)/1.4
    if k=='suv':ref=np.percentile(c.mean(-1)[mask],92);g=np.clip(c.mean(-1)/ref,0,1.4)/1.4
    mf=mask.astype(float)
    if k!='suv': # only recolour saturated pixels
        s=(c.max(-1)-c.min(-1))/(c.max(-1)+1e-4);mf*=np.clip((s-.15)*4,0,1)
    out=np.where(mf[...,None]>.02,g[...,None]*mf[...,None]+c*(1-mf[...,None]),c)
    im=np.dstack([out,mf*.75+.25])
    Image.fromarray((im*255).clip(0,255).astype('uint8'),'RGBA').save(f'{O}/{k}_d.webp',quality=88,exact=True)
    Image.open(glob.glob(f'{S}/cartex/c_{b}.*')[0]).convert('RGB').resize((512,512)).save(f'{O}/{k}_m.webp',quality=90)
    Image.open(glob.glob(f'{S}/cartex/c_{w}.*')[0]).convert('RGB').resize((512,512),Image.LANCZOS).save(f'{O}/{k}_w.webp',quality=88)
    return k,round(float(mask.mean()),2)
def dos(k):
    a,b,d=srv[k];Image.open(glob.glob(f'{S}/cartex/s_{a}.*')[0]).convert('RGB').save(f'{O}/{k}_d.webp',quality=90)
    Image.open(glob.glob(f'{S}/cartex/s_{b}.*')[0]).convert('RGB').resize((512,512)).save(f'{O}/{k}_m.webp',quality=90)
    if d and k!='police':Image.open(glob.glob(f'{S}/cartex/s_{d}.*')[0]).convert('RGBA').save(f'{O}/{k}_dc.webp',quality=92)
    return k
if __name__=='__main__':
    for n,f in(('optics_c','c_Optics_6.jpeg'),('optics_s','s_optics_tex_4.jpeg')):
        g=glob.glob(f'{S}/cartex/{f}');Image.open(g[0]).convert('RGB').resize((1024,1024)).save(f'{O}/{n}.webp',quality=90)
    with ProcessPoolExecutor(8) as ex:print(list(ex.map(doc,civ)),list(ex.map(dos,srv)))
