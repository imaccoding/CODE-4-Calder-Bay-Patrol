import sys,os,glob
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
src,out=sys.argv[1],sys.argv[2]
def one(f):
    ch=os.path.basename(os.path.dirname(f)); b=os.path.basename(f)[:-4]; part=b.split('_',1)[1].replace('_blue','')
    if ch=='Police_Male_03' and not b.startswith('m156'): return
    try: im=Image.open(f); im.load()
    except Exception as e: return 'BAD '+f+str(e)
    police=ch.startswith(('Police','Security')); sz=1024
    if 'normal' in part: sz=1024 if police else 512; im=im.convert('RGB')
    elif 'opacity' in part: sz=512; im=im.convert('RGBA')
    else: im=im.convert('RGB')
    if part.startswith(('head_color','body_color')) and police: sz=2048
    if max(im.size)>sz: im=im.resize((im.width*sz//max(im.size),im.height*sz//max(im.size)),Image.LANCZOS)
    im.save(f'{out}/{ch}_{part}.webp',quality=88 if 'normal' not in part else 90,method=4)
if __name__=='__main__':
    fs=glob.glob(src+'/*/*.tga')
    with ProcessPoolExecutor(8) as ex:
        for r in ex.map(one,fs):
            if r: print(r)
    print(len(fs),'done')
