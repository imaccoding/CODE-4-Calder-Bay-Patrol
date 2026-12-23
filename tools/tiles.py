import sys,glob,os
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
S,O=sys.argv[1],sys.argv[2]
def one(f):
    n=os.path.basename(f)[:-4];im=Image.open(f).convert('RGB')
    if n.endswith('_r'):im=im.convert('L')
    im.resize((1024,1024),Image.LANCZOS).save(f'{O}/{n}.webp',quality=84)
if __name__=='__main__':
    with ProcessPoolExecutor(8) as ex:list(ex.map(one,glob.glob(S+'/ph/tx/*.jpg')))
    for i,n in((16,'leaf_ash'),(18,'leaf_oak'),(19,'leaf_pine')):Image.open(f'{S}/leaf/{i}.png').convert('RGBA').resize((512,512),Image.LANCZOS).save(f'{O}/{n}.webp',quality=88,exact=False)
    for i,n in((13,'bark_d'),(14,'bark_n')):Image.open(f'{S}/leaf/{i}.jpeg').convert('RGB').resize((512,512)).save(f'{O}/{n}.webp',quality=85)
