"""Use real offline screenshots from verify.py to make the teachers' contact sheet."""
import hashlib, json, os, zipfile, tempfile, re, sys
from pathlib import Path
from PIL import Image, ImageFont, ImageDraw
BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
OUT = BASE / '课例'
PAGE = '云港补给行动-数学课堂.html'
SHEET = '云港补给行动-随堂练习单.html'
POSTER = '云港补给行动-课堂预览.jpg'
FILES = [PAGE,SHEET,'01-云港补给行动-五分钟热身.json','02-云港补给行动-老师带练.json','教师用-题库与解析.csv',POSTER]
SOURCES = ['README.md','board.mjs','briefing.css','briefing.htm','briefing.js','build.mjs','course.mjs','harbor.svg','questions.mjs','review.css','review.js','worksheet.mjs','verify.py','pack.py']
TEACHER = '云港补给行动-数学示范课'
SOURCE = '云港补给行动-扩展源码'
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def read(f):return json.loads(f.read_text('utf8'))
def preview(folder):
    assert read(folder/'msedge-auto.json')['build']==sha(OUT/PAGE)
    width=1366;pad=58;night='#07182a';yellow='#ffcd78';light='#b5d5ec';ice='#8ce1ec';ivory='#f3faff'
    # Screenshots keep their photographed text and proportions. No synthetic scores.
    cuts=[('front',(0,0,1366,768)),('task3',(0,0,1366,768)),('score',(33,66,1333,701)),('explain3',(33,42,1333,728))]
    captions=[('01','四组轮答，每站每组一次','每题 14 秒，按 B 停表讨论'),('02','看懂全班哪里没答对','选一站，就能只讲这一站的错题'),('03','再试一题，把算法讲清楚','先独立选，再看图，最后揭晓')]
    fonts=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
    def font(px,bold=False):return ImageFont.truetype(str(fonts/('msyhbd.ttc' if bold else 'msyh.ttc')),px)
    images=[];signatures={}
    for key,clip in cuts:
        path=folder/('msedge-'+key+'.jpg');signatures[path.name]=sha(path)
        with Image.open(path) as im:
            assert im.size==(1366,768);images.append(im.convert('RGB').crop(clip))
    w=width;h=sum(im.height for im in images)+3*131+133
    full=Image.new('RGB',(w,h),night);d=ImageDraw.Draw(full);full.paste(images[0]);y=images[0].height
    def put(pt,text,style,color,anchor='lm'):
        x1,y1,x2,y2=d.textbbox(pt,text,font=style,anchor=anchor);assert 0<=x1<x2<=w and 0<=y1<y2<=h
        d.text(pt,text,font=style,anchor=anchor,fill=color);return x1,x2
    for (no,title,hint),im in zip(captions,images[1:]):
        line=y+66;d.line((34,y+1,w-34,y+1),fill='#30506c',width=1)
        put((pad,line),no,font(37,True),yellow);d.rectangle((pad+65,line-15,pad+67,line+17),fill='#50728b')
        a=put((pad+91,line),title,font(37,True),ivory);b=put((w-pad,line+4),hint,font(27),light,'rm');assert b[0]>a[1]+20
        full.paste(im,((w-im.width)//2,y+131));y+=131+im.height
    put((pad,y+57),'星穹战机 1.0   /   云港补给行动',font(26,True),ice)
    put((w-pad,y+57),'课堂实机画面　·　示例成绩来自模拟作答',font(24),light,'rm')
    assert y+133==h
    full.save(OUT/POSTER,'JPEG',quality=95,subsampling=0,optimize=True,dpi=(150,150));full.thumbnail((600,1600),Image.Resampling.LANCZOS);full.save(folder/'poster-proof.jpg',quality=94,subsampling=0)
    report=dict(source=sha(OUT/PAGE),shots=signatures,file=POSTER,sha256=sha(OUT/POSTER),size=[w,h]);(folder/'preview.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),'utf8');print('PASS real screenshot preview',w,h)

def pack(files,root,folder,name):
    target=ROOT/(name+'.zip');tmp=target.with_suffix('.zip.tmp');sums={}
    try:
        with zipfile.ZipFile(tmp,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
            for rel in files:
                src=root/rel;data=src.read_bytes();assert data and not re.search(rb'\bsk-[a-zA-Z0-9_\-]{20,}|ctoken\.top|[A-Z]:\\Users\\lenovo|wxid_[0-9A-Za-z_]{5,}',data),rel
                n=zipfile.ZipInfo(folder+'/'+rel,(2026,12,23,0,0,0));n.create_system=0;n.external_attr=32
                z.writestr(n,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9);sums[rel]=sha(src)
        with zipfile.ZipFile(tmp) as z:
            assert z.testzip() is None and z.namelist()==[folder+'/'+n for n in files]
            for n in files:assert z.read(folder+'/'+n)==(root/n).read_bytes()
        os.replace(tmp,target)
    finally:
        tmp.unlink(missing_ok=True)
    print('PASS archive',name,target.stat().st_size,sha(target));return dict(file=target.name,sha256=sha(target),files=sums)

def main():
    digest=sha(OUT/PAGE);dest=ROOT/'test-out'/'course-check'/digest[:12]
    preview(dest)
    if '--preview' in sys.argv:return
    for channel in ('chrome','msedge'):
        for job in ('auto','layout','sheet','imports','exceptions'):
            data=read(dest/(channel+'-'+job+'.json'));assert data['build']==digest and data['main']==sha(ROOT/'星穹战机 1.0.html')
            if job=='sheet':assert data['result']['source']==sha(OUT/SHEET)
            if job=='imports':assert all(q['source']==sha(OUT/q['file']) for q in data['result'])
    teacher=pack(FILES,OUT,TEACHER,TEACHER);source=pack(SOURCES,BASE,'cloudport-math',SOURCE)
    (dest/'bundles.json').write_text(json.dumps(dict(build=digest,teacher=teacher,source=source),ensure_ascii=False,indent=2),'utf8')
if __name__=='__main__':main()
