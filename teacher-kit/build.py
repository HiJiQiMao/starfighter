"""Create the offline faculty launcher and the distribution folder without changing either game."""
from pathlib import Path
from math import sin,cos,pi,atan2
import os,base64,re,hashlib,zipfile,sys,json,tempfile
BASE=Path(__file__).resolve().parent
ROOT=BASE.parent
WORK=ROOT/'test-out'/'teacher-kit'
WORK.mkdir(exist_ok=True,parents=True)
ENTRY='00-上课入口.html'
TITLE='星穹战机 2.0-教师合集'
GAME='星穹战机 2.0.html'
MATH='云港补给行动-数学课堂.html'
SHEET='云港补给行动-随堂练习单.html'
BOOK='教师使用指南.html'
QUICK='五分钟热身课-教师速查图.jpg'
SUB=ROOT/'cloudport-math'/'课例'
CLASSES=['01-云港补给行动-五分钟热身.json','02-云港补给行动-老师带练.json','教师用-题库与解析.csv','云港补给行动-课堂预览.jpg']
FILES=[GAME,BOOK,*sorted('课堂示例/'+f.name for f in (ROOT/'课堂示例').iterdir() if f.suffix.lower() in {'.json','.csv'})]
assert len(FILES)==7

def sha(v):return hashlib.sha256(v if isinstance(v,bytes) else v.read_bytes()).hexdigest()
def flag():
    parts=[]
    for a,b,r in [(5,5,3),(10,2,1),(12,4,1),(12,7,1),(10,9,1)]:
        start=-pi/2 if r==3 else atan2(5-b,5-a)
        points=[]
        for i in range(10):
            angle=start+pi*i/5;k=r*(.381966 if i%2 else 1)
            points.append(f'{a+cos(angle)*k:.4f},{b+sin(angle)*k:.4f}')
        parts.append('<polygon points="'+' '.join(points)+'"/>')
    return '<svg viewBox="0 0 30 20" role="img" aria-label="中国国旗"><path d="M0 0h30v20H0z" fill="#ed151d"/><g fill="#ffde00">'+''.join(parts)+'</g></svg>'
def art(match):
    n=match.group(1);media={'woff2':'font/woff2','webp':'image/webp','svg':'image/svg+xml'}[n.split('.')[-1]]
    return 'data:'+media+';base64,'+base64.b64encode((ROOT/'art'/n).read_bytes()).decode('ascii')
def build():
    text=(BASE/'entry.htm').read_text('utf-8-sig').replace('/*CHECKCSS*/',(BASE/'check.css').read_text('utf-8-sig')).replace('<!--CHECK-->',(BASE/'check.htm').read_text('utf-8-sig'))
    text=text.replace('[[flag]]',flag()).replace('[[arrow]]','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18m-8-8 8 8-8 8"/></svg>')
    text=re.sub(r'\{art:([\w.]+)\}',art,text)
    text=text.replace('[[math]]','数学示范课/'+MATH).replace('[[sheet]]','数学示范课/'+SHEET)
    assert not re.search(r'\[\[\w+\]\]|\{art:|/\*CHECKCSS\*/|<!--CHECK-->',text)
    license=(ROOT/'art/MaShanZheng.txt').read_text('utf8').replace('--','—');text=text.replace('</html>','<!--\n'+license+'\n--></html>')
    paths={ENTRY:text.encode('utf8'),**{n:(ROOT/n).read_bytes() for n in FILES},QUICK:(ROOT/QUICK).read_bytes(),**{'数学示范课/'+f:(SUB/f).read_bytes() for f in [MATH,SHEET,*CLASSES]}}
    assert len(paths)==15
    for pack,offset,names in [('教师课堂包-星穹战机 2.0.zip','',FILES),('云港补给行动-数学示范课.zip','数学示范课/',[MATH,SHEET,*CLASSES])]:
        with zipfile.ZipFile(ROOT/pack) as z:
            assert z.testzip() is None and len(z.namelist())==len(names)
            for entry in z.namelist():
                name=entry.split('/',1)[1];assert name in names and paths[offset+name]==z.read(entry)
    assert all(not re.search(rb'\bsk-[a-zA-Z0-9_\-]{20,}|ctoken\.top|[A-Z]:\\Users\\lenovo|wxid_[0-9A-Za-z_]{5,}',b) for b in paths.values())
    return paths

def save(paths):
    run=WORK/sha(paths[ENTRY])[:12];run.mkdir(exist_ok=True)
    product=run/(TITLE+'.zip')
    with zipfile.ZipFile(product,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,data in paths.items():
            n=zipfile.ZipInfo(TITLE+'/'+name,(2026,12,23,0,0,0));n.create_system=0;n.external_attr=32
            z.writestr(n,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(product) as z:
        assert z.testzip() is None and z.namelist()==[TITLE+'/'+f for f in paths];z.extractall(run)
    folder=run/TITLE
    for name,data in paths.items():assert (folder/name).read_bytes()==data
    meta=dict(file=product.name,sha=sha(product),entry=sha(paths[ENTRY]),files={k:sha(v) for k,v in paths.items()})
    (run/'files.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),'utf8');print('KIT',product.stat().st_size,meta['sha'],run.name,flush=True);return folder
if __name__=='__main__':save(build())
