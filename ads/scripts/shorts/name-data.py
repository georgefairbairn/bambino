import json,glob,sys
root='/home/user/bambino/data/'
names={n['name']:n for n in json.load(open(root+'names.json'))}
pop=json.load(open(root+'popularity.json'))
for f in [root+'popularity-new.json']+sorted(glob.glob(root+'ssa/popularity-20*.json')):
    try:
        x=json.load(open(f)); pop+= x if isinstance(x,list) else x.get('records',[])
    except Exception as e: print(f,e,file=sys.stderr)
ranks={}
for r in pop: ranks[(r['name'],r['gender'],r['year'])]=r['rank']
def first(m): 
    import re; s=re.match(r"^.*?[.!?]['’\"]?(?=\s|$)",m); return s.group(0) if s else m
out={}
for nm in sys.argv[1:]:
    n=names[nm]; g={'male':['M'],'female':['F'],'neutral':['M','F']}[n['gender']]
    def rk(y):
        c=[ranks[(nm,x,y)] for x in g if (nm,x,y) in ranks]; return min(c) if c else None
    tr=[rk(y) for y in range(2016,2026)]
    out[nm.lower()]=dict(name=nm,gender=n['gender'],origin=n['origin'],rank=tr[-1],meaning=first(n['meaning']),tenYearRanks=tr,phonetic=n.get('phonetic'))
print(json.dumps(out,indent=2,ensure_ascii=False))
