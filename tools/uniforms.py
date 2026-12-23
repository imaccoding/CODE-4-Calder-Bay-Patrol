import sys,math
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import numpy as np
S,O=sys.argv[1],sys.argv[2]; K=2048/900
F=lambda n,s:ImageFont.truetype(f'C:/Windows/Fonts/{n}.ttf',s)
def ctext(d,x,y,t,f,c,sp=0):
    w=sum(d.textlength(ch,f)+sp for ch in t)-sp
    x-=w/2
    for ch in t:d.text((x,y),ch,font=f,fill=c,anchor='lm');x+=d.textlength(ch,f)+sp
def arc_text(im,cx,cy,r,t,f,c,a0,a1,flip=False):
    for i,ch in enumerate(t):
        a=a0+(a1-a0)*(i/(len(t)-1));l=Image.new('RGBA',(120,120));ImageDraw.Draw(l).text((60,60),ch,font=f,fill=c,anchor='mm')
        l=l.rotate(-a+(180 if flip else 0),resample=Image.BICUBIC);x=cx+r*math.sin(math.radians(a));y=cy-r*math.cos(math.radians(a));im.alpha_composite(l,(int(x-60),int(y-60)))
def star(d,cx,cy,r,c,n=5,ri=.42):
    p=[(cx+(r if i%2==0 else r*ri)*math.sin(math.pi*i/n),cy-(r if i%2==0 else r*ri)*math.cos(math.pi*i/n)) for i in range(2*n)];d.polygon(p,fill=c)
def patch():
    im=Image.new('RGBA',(512,560));d=ImageDraw.Draw(im);G=(214,170,72,255);N=(20,30,62,255)
    def sh(k):return [(256-210*k,60+(1-k)*40),(256,20+(1-k)*40),(256+210*k,60+(1-k)*40),(256+224*k,300),(256+150*k,440),(256,540-(1-k)*50),(256-150*k,440),(256-224*k,300)]
    d.polygon(sh(1),fill=G);d.polygon(sh(.93),fill=(12,14,24,255));d.polygon(sh(.89),fill=G);d.polygon(sh(.86),fill=N)
    ctext(d,256,120,'CALDER BAY',F('arialbd',52),G,2);d.ellipse((136,165,376,405),fill=G);d.ellipse((146,175,366,395),fill=(120,170,210,255))
    d.pieslice((146,175,366,395),10,170,fill=(28,72,120,255))
    for i in range(3):
        y=300+i*24;d.line([(160+x,y+7*math.sin(x/14+i)) for x in range(0,196,4)],fill=(230,238,245,255),width=6)
    d.polygon([(180,292),(232,215),(262,250),(296,205),(346,292)],fill=(60,96,70,255));star(d,256,236,0,G)
    ctext(d,256,440,'POLICE',F('arialbd',62),(245,240,225,255),4);return im
def badge():
    im=Image.new('RGBA',(360,460));d=ImageDraw.Draw(im);A=(225,186,92,255);B=(150,112,38,255);C=(250,226,150,255)
    d.polygon([(180,6),(230,46),(330,40),(338,170),(300,330),(180,452),(60,330),(22,170),(30,40),(130,46)],fill=B)
    d.polygon([(180,20),(226,58),(318,54),(324,170),(288,322),(180,434),(72,322),(36,170),(42,54),(134,58)],fill=A)
    d.ellipse((92,120,268,296),fill=B);d.ellipse((102,130,258,286),fill=C);star(d,180,208,66,(40,60,120,255))
    for y,t in((86,'POLICE'),(330,'OFFICER')):d.rounded_rectangle((70,y-22,290,y+22),8,fill=(28,44,96,255));ctext(d,180,y,t,F('arialbd',38),C,2)
    ctext(d,180,384,'214',F('arialbd',40),(40,30,10,255));return im
def plate(t):
    im=Image.new('RGBA',(420,84));d=ImageDraw.Draw(im);d.rounded_rectangle((0,0,419,83),8,fill=(150,112,38,255));d.rounded_rectangle((5,5,414,78),6,fill=(226,190,104,255));ctext(d,210,43,t,F('arialbd',46),(26,20,8,255),3);return im
def put(im,p,x,y,w,rot=0):
    p=p.resize((int(w*K),int(p.height*w*K/p.width)),Image.LANCZOS).rotate(rot,resample=Image.BICUBIC,expand=True);im.alpha_composite(p,(int(x*K-p.width/2),int(y*K-p.height/2)))
def cloth(path,col,gain,base=.10,skin=None):
    a=np.asarray(Image.open(path).convert('RGB').resize((2048,2048),Image.LANCZOS)).astype(float)/255
    lum=a@np.array([.3,.59,.11]);warm=np.clip((a[...,0]-a[...,2]-.04)/.10,0,1)[...,None]
    c=np.array(col);t=c*(lum[...,None]*gain+base);t=np.where(lum[...,None]<.07,a,t);a=a if skin is None else a*(1-warm)+a*np.array(skin)*warm;out=t*(1-warm)+a*warm
    return Image.fromarray((out.clip(0,1)*255).astype('uint8')).convert('RGBA')
def cover(im,x,y,w,h,src): # clone nearby cloth over an old emblem with a soft edge
    w,h=int(w*K),int(h*K);sx,sy=int(src[0]*K),int(src[1]*K);x,y=int(x*K),int(y*K)
    c=im.crop((sx-w//2,sy-h//2,sx-w//2+w,sy-h//2+h));m=Image.new('L',(w,h),0);ImageDraw.Draw(m).rounded_rectangle((5,5,w-6,h-6),14,fill=255);m=m.filter(ImageFilter.GaussianBlur(4));im.paste(c,(x-w//2,y-h//2),m)
NAVY=(.085,.105,.19);P=patch();B=badge()
def save(im,n):im.convert('RGB').save(f'{O}/{n}.webp',quality=90)
# 1. patrol officer, long sleeve
def patrol(name,out,skin=None,sgt=False):
    im=cloth(S+'/rb/Police_Male_01/m220_body_color.tga',NAVY,2.1,skin=skin)
    cover(im,131,471,62,44,(131,535));cover(im,765,473,62,62,(765,540));cover(im,374,341,46,24,(400,300));cover(im,526,341,46,24,(500,300))
    put(im,P,131,478,50);put(im,P,765,478,50);put(im,B,507,408,27);put(im,plate(name),397,421,46)
    if sgt:
        for x in(131,765):
            l=Image.new('RGBA',(300,260));d=ImageDraw.Draw(l)
            for i in range(3):
                y=30+i*62;d.line([(20,y+90),(150,y),(280,y+90)],fill=(216,176,84,255),width=30,joint='curve')
            put(im,l,x,555,48)
    save(im,out)
DK=(.52,.42,.38);MD=(.82,.74,.68)
patrol('DAWSON','CBPD_M1_body_color',(1.15,1.1,1.05));patrol('BROOKS','CBPD_M2_body_color',DK);patrol('MERCER','CBPD_SGT_body_color',None,True)
patrol('','CBPD_P0_body_color',(1.15,1.1,1.05));patrol('','CBPD_P1_body_color',MD);patrol('','CBPD_P2_body_color',DK)
# 2. class A with tie
im=cloth(S+'/rb/Security_Male_01/m171_body_color.tga',NAVY,2.0);cover(im,138,470,60,60,(138,540));cover(im,772,470,60,60,(772,540));cover(im,503,415,44,16,(503,398))
put(im,P,138,474,50);put(im,P,772,474,50);put(im,B,504,404,26);put(im,plate('HOLLIS'),396,418,44)
for x in(138,772):
    l=Image.new('RGBA',(300,260));d=ImageDraw.Draw(l)
    for i in range(3):
        y=30+i*62;d.line([(20,y+90),(150,y),(280,y+90)],fill=(216,176,84,255),width=30,joint='curve')
    put(im,l,x,555,48)
save(im,'CBPD_CLASSA_body_color')
# 3. female patrol jacket
im=cloth(S+'/rb/Security_Female_01/f170_body_color.tga',NAVY,2.6,.14);cover(im,450,226,132,36,(450,180));cover(im,365,434,50,26,(365,480))
t=Image.new('RGBA',(700,190));ctext(ImageDraw.Draw(t),350,95,'POLICE',F('arialbd',170),(235,236,240,255),8);put(im,t,450,222,120,180)
put(im,B,542,440,25);put(im,P,95,500,46);put(im,P,805,500,46)
i2=im.copy();put(i2,plate('CHEN'),363,440,42,-10);save(i2,'CBPD_F1_body_color');i2=im.copy();put(i2,plate(''),363,440,42,-10);save(i2,'CBPD_FP_body_color')
h=Image.open(S+'/rb/Security_Female_01/f170_hat_color.tga').convert('RGB');h=h.convert('RGBA');h.paste(h.crop((1060,650,1400,740)),(1060,770));b2=B.resize((78,100),Image.LANCZOS);t=Image.new('RGBA',(420,120));ctext(ImageDraw.Draw(t),210,60,'POLICE',F('ariblk',84),(238,238,240,255),6)
h.alpha_composite(t.resize((300,86),Image.LANCZOS),(1080,768));h.convert('RGB').save(f'{O}/CBPD_hat_color.webp',quality=90)
im.convert('RGB').resize((900,900)).save(S+'/uf.jpg')
# --- vehicle door decals (mirrored vertically like the source UVs)
def decal(unit,name):
    im=Image.new('RGBA',(1024,1024));d=ImageDraw.Draw(im);W=(242,242,244,255);D=(10,12,16,255)
    def fit(t,f,box,c):
        l=Image.new('RGBA',(1600,400));ImageDraw.Draw(l).text((20,200),t,font=F(f,220),fill=c,anchor='lm');l=l.crop(l.getbbox()).resize((box[2]-box[0],box[3]-box[1]),Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM);im.alpha_composite(l,(box[0],box[1]))
    fit('POLICE','ariblk',(188,300,836,372),W);fit('911','ariblk',(102,508,418,660),W);fit('EMERGENCY','arialbd',(108,680,450,716),W)
    fit(unit,'arialbd',(612,543,942,655),D);fit('POLICE','ariblk',(197,868,827,958),(16,30,84,255));fit('CALDER BAY','arialbd',(260,822,764,858),(178,138,46,255))
    im.save(f'{O}/../cars/{name}.webp',quality=94)
decal('0214','police_dc')
