"""Turns the script files into a job list: python jobs.py <lines.json from vo-extract> <project root> <jobs.json> <manifest base json> [vo.json: leave out everything that already has a clip]"""
import json,re,sys,os
H=os.path.dirname(os.path.abspath(__file__)); L=json.load(open(sys.argv[1],encoding='utf8')); ROOT=sys.argv[2]
rd=lambda n:[l.rstrip('\n') for l in open(f'{H}/{n}',encoding='utf8') if l.strip() and not l.startswith('#')]
def norm(t):
    for a in ('{k}','{q}','{me}','ครับ','ค่ะ','คะ','ผม','ฉัน'): t=t.replace(a,'')
    return re.sub(r'[^\u0e00-\u0e7fa-z0-9]','',t.lower())
def hid(s):
    h=0x811c9dc5
    for c in s: h=((h^ord(c))*0x01000193)&0xffffffff
    return f'{h:08x}'
VO={'O':['om','of'],'C':['m1','f1','m2','f2','m3','f3'],'M':['m1','m2','m3'],'F':['f1','f2','f3'],'M2':['m2'],'E':['eld'],'K':['kid'],'KID':['kid'],'MOM':['mom'],
    'MATE':['brooks','dawson','chen','m1','m2','m3','f3'],'COP':['brooks','dawson','chen','m1','m2','m3','f3','f1'],'COPS':['brooks','dawson','chen','m1','m2','m3','f3','f1','mercer'],'OTHER':['m1','m2','m3','f1','f3']}
uniq=[]; [uniq.append(x['t']) for x in L if x['t'] not in uniq]
jobs=[]; seen={}; pats=[]
def add(key,sp,style,en,pr):
    for i,v in enumerate(VO.get(sp,[sp.lower()])):
        k=(v,key)
        if k in seen: continue
        seen[k]=en; jobs.append(dict(id=f'vo/{v}/{key}',v=v,style=style,text=en,p=pr+i*.1+(2 if i>3 and sp=='C' else 0)))
for l in rd('lines.txt'):
    i,sp,st,en=l.split('|',3); t=uniq[int(i)]
    if '${' in t: continue
    add(hid(norm(t)),sp,st,en,1)
for l in rd('extra.txt'): t,sp,st,en=l.split('|',3); add(hid(norm(t)),sp,st,en,1)
for l in rd('patterns.txt'): r,sp,st,en=l.rsplit('|',3); key='p'+hid(r)[:7]; pats.append([r,key]); add(key,sp,st,en,1)
src=open(f'{ROOT}/src/game/laws.js',encoding='utf8').read(); TH=dict(re.findall(r"'([^']+)': \{ th: '([^']*)'",src))
for l in rd('charges.txt'): c,en=l.split('|'); add(hid(norm('คุณถูกจับกุมในข้อหา '+TH[c])),'O','serious, firm',f"You're under arrest for {en}.",1.5)
# ---------------------------------------------------------------- radio
person=open(f'{ROOT}/src/game/person.js',encoding='utf8').read(); g=lambda n:re.search(rf"const {n} = '([^']*)'",person)[1].split(' ')
FM,FF,LN=g('FM'),g('FF'),g('LN'); LOOK=[x for x in re.findall(r"\['[mf]', '[^']*', '([^']*)', \[",person)]; PH=[x for x in re.findall(r"[A-Z]: '([A-Za-z-]+)'",re.search(r'const PH = \{([^}]*)\}',person)[1])]
MAKES=[re.search(rf"\b{m}: \['([^']*)'",person)[1] for m in ('sedan','suv','pickup','hatch','compact','minivan','wagon','coupe','offroad','sport','taxi')]
COL='White Black Gray Silver Blue Red Green Beige Orange Yellow Brown'.split()
one='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); tens='x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
num=lambda n:one[n] if n<20 else tens[n//10]+('-'+one[n%10] if n%10 else '')
NUM=[num(n) for n in range(100)]+['oh '+one[n] for n in range(1,10)]+['hundred']
ST=['Industrial Way','Alder Street','Birch Street','Grand Avenue','Cedar Street','Dogwood Street','Elm Street','Fir Street','Harbor Boulevard','Second Avenue','Third Avenue','Main Street','Fifth Avenue','Sixth Avenue','Central Avenue','Eighth Avenue','Ridge Road']
SH=['Main','Grand','Harbor','Cedar','Central','Elm','Second','Birch','Ridge','Fir','Third','Dogwood']
SHOPS=["CellFix","O'Malley's Pub","Cedar Books","Blue Anchor Tavern","Metro Threads","Golden Wok","Pho 88","Mercy Urgent Care","Sunrise Donuts","Thai Basil Kitchen","Bayside Liquor","Lucky Panda","Nori Ramen Bar","City Hardware","Sushi Kiku","Taqueria El Faro","Mesa Auto Parts","Starlite Cinema","Nguyen Nails and Spa","Elm Street Deli","Dollar Depot","Coin Laundry","QuickStop 24","BodyWorks Gym","Pacific Title and Escrow","Vista Optometry","Harbor Pawn and Loan","Tide Smoke Shop","Rosa's Bakery","Bay Dental","RxCare Pharmacy","Calder Coffee Roasters","Tax Pros","First Pacific Bank","Pet Haven","The Rusty Nail","Seabreeze Motel","CalGas","Lincoln Elementary","Calder Bay City Hall"]
say={'Pho 88':'Pho eighty-eight','QuickStop 24':'QuickStop twenty-four','RxCare Pharmacy':'R X Care Pharmacy','CellFix':'Cell Fix','BodyWorks Gym':'Body Works Gym','CalGas':'Cal Gas','Brandt F-Series 150':'Brandt F Series one fifty','Vantage GT-R':'Vantage G T R','Norden Ridgeline X':'Norden Ridgeline X','Kestrel Mini-S':'Kestrel Mini S','Norden Estate 70':'Norden Estate seventy'}
RS={'d':'flat, crisp, calm, reading information over a police radio','o':'flat, brisk, talking on a police radio','om':'brisk, clipped, talking on a police radio','of':'brisk, clipped, talking on a police radio','mercer':'firm, brisk, talking on a police radio','brooks':'brisk, talking on a police radio','dawson':'urgent, brisk, talking on a police radio','chen':'brisk, talking on a police radio','f3':'brisk, clear, talking on a police radio','m1':'brisk, talking on a police radio','m2':'brisk, talking on a police radio','m3':'brisk, talking on a police radio'}
rad={}; words={}
CALLSAY=lambda s:re.sub(r'6-(Adam|Lincoln|Tom|Mary)-(\d+)',lambda m:f'six {m[1]} {num(int(m[2]))}',s).replace('Lincoln-10','Lincoln ten')
def phrase(v,p,spoken=None):
    s=CALLSAY(spoken or say.get(p,p)); D=rad.setdefault(v,{})
    if p in D or re.search('[\u0e00-\u0e7f]',p): return  # Thai names are never read out on the radio
    n=len(re.findall(r"[A-Za-z0-9']+",s))
    if n>=4: D[p]=f'rad/{v}/{hid(p)}'; jobs.append(dict(id=D[p],v=v,style=RS[v]+(', out of breath, urgent' if v in('om','of') and p.endswith('!') else ''),text=s[0].upper()+s[1:]+('' if s[-1] in '.!?' else '.'),p=2))
    else: D[p]=None; words.setdefault(v,[]).append((p,s.rstrip('.')))
for l in rd('radio.txt'):
    vs,p=l.split('|',1); p,_,sp=p.partition(' => ')
    for v in (['om','of'] if vs=='u' else ['d','om','of'] if vs=='du' else vs.split('+')): phrase(v,p,sp or None)
for v in ('d','om','of'):
    for G in (NUM,PH,ST,['and','at','near','plate'],LN,FM,FF,COL,MAKES): [phrase(v,x) for x in G]
    [phrase(v,x) for x in LOOK]
[phrase('d',x) for x in SH+SHOPS]
[phrase('o',x) for x in SH+['and','six','seven','eight','nine','King','John','Robert']]
# short words are recorded five at a time and cut apart, which keeps their tone consistent
for v,W in words.items():
    W.sort(key=lambda w:len(w[1].split())>1 and 1 or 0)
    for k in range(0,len(W),5):
        G=W[k:k+5]; i=f'rad/{v}/w{k//5:03d}'
        for q,(p,s) in enumerate(G): rad[v][p]=[i,q]
        jobs.append(dict(id=i,v=v,style=RS[v],text=' '.join(s[0].upper()+s[1:]+'.' for p,s in G),split=[s for p,s in G],p=2.5))
# added later: kept in their own groups so the numbering above never moves
for v in ('om','of','d'):
    W=[m for m in 'January February March April May June July August September October November December'.split()]
    for k in range(0,12,4):
        i=f'rad/{v}/m{k//4}'
        for q,p in enumerate(W[k:k+4]): rad[v][p]=[i,q]
        jobs.append(dict(id=i,v=v,style=RS[v],text=' '.join(p+'.' for p in W[k:k+4]),split=W[k:k+4],p=2.6))
for v,W in {'om':['parked vehicle','recovered stolen vehicle','parking violation'],'of':['parked vehicle','recovered stolen vehicle','parking violation'],'d':['reported stolen','no record']}.items():
    i=f'rad/{v}/a0'; jobs.append(dict(id=i,v=v,style=RS[v],text=' '.join(p[0].upper()+p[1:]+'.' for p in W),split=W,p=2.6))
    for q,p in enumerate(W): rad[v][p]=[i,q]
# 1.8.0: the motorcycles, the van and the small pickup
for v in ('d','om','of'):
    W=[('Halcyon Commuter','Halcyon Commuter'),('Kestrel Carry','Kestrel Carry'),('Vantage RR','Vantage R R'),('Trailhawk Phantom','Trailhawk Phantom'),('Trailhawk GS','Trailhawk G S')]; i=f'rad/{v}/b0'; jobs.append(dict(id=i,v=v,style=RS[v],text=' '.join(s+'.' for p,s in W),split=[s for p,s in W],p=2.6))
    for q,(p,s) in enumerate(W): rad[v][p]=[i,q]
if len(sys.argv)>5:
    M=json.load(open(sys.argv[5],encoding='utf8')); need={r if isinstance(r,str) else r[0] for v,D in rad.items() for p,r in D.items() if p not in M['rad'].get(v,{})}
    jobs=[j for j in jobs if (j['id'] in need if j['id'].startswith('rad/') else j['id'].split('/')[2] not in M['vo'].get(j['v'],{}))]
jobs.sort(key=lambda j:j['p']); json.dump(jobs,open(sys.argv[3],'w',encoding='utf8'),ensure_ascii=False,indent=0); json.dump(dict(pats=pats,rad=rad),open(sys.argv[4],'w',encoding='utf8'),ensure_ascii=False)
from collections import Counter; print(len(jobs),'jobs',Counter(j['v'] for j in jobs),'chars',sum(len(j['text']) for j in jobs))
