"""Draws the shortcut icon: python tools/icon.py desktop/icon.ico"""
import sys
from PIL import Image,ImageDraw,ImageFont
S=1024; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
d.rounded_rectangle((24,24,S-24,S-24),190,fill=(13,31,54,255)); d.rounded_rectangle((24,24,S-24,S-24),190,outline=(201,162,74,255),width=26)
d.rounded_rectangle((170,150,506,236),40,fill=(214,48,49,255)); d.rounded_rectangle((518,150,854,236),40,fill=(52,120,246,255))
f=ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf',690)
try: f.set_variation_by_name('Bold')
except Exception: pass
d.text((S/2,S*.62),'4',font=f,fill=(255,184,51,255),anchor='mm')
im.save(sys.argv[1],sizes=[(n,n) for n in (16,24,32,48,64,128,256)]); im.resize((256,256),Image.LANCZOS).save(sys.argv[2]) if len(sys.argv)>2 else None
