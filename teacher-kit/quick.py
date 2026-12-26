"""Refresh the teacher's quick card directly from a five-minute offline lesson."""
import hashlib, json, os, sys
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parent
root=base.parent
os.chdir(root)
sys.path.insert(0,str(root))
from ui_clock import clock,answers
out=root/'test-out'/'teacher-quick'/'quick';out.mkdir(exist_ok=True,parents=True)
game=root/'星穹战机 3.0.html'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
original=sha(game)
result=root/'五分钟热身课-教师速查图.jpg'
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
    pg=b.new_page(offline=True,viewport=dict(width=1366,height=768))
    pg.add_init_script(clock+';window.correct='+json.dumps(answers))
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('request',lambda e:errors.append(e.url[:60]) if e.url.startswith(('http:','https:')) else None)
    pg.goto(game.as_uri());run=pg.evaluate
    run('document.fonts.ready.then(()=>advance(8))')
    run('''ui('#teacherBtn');ui('[data-budget="5"]');advance(3)''')
    def shot(file,selectors=None,mark=None):
        pg.wait_for_timeout(175)
        path=out/(file+'.png')
        if not selectors:
            pg.screenshot(path=path,animations='disabled');return
        rects=[pg.locator(selector).first.bounding_box() for selector in selectors]
        x=int(min(r['x'] for r in rects))-12; y=int(min(r['y'] for r in rects))-11
        r=int(max(r['x']+r['width'] for r in rects))+12; d=int(max(r['y']+r['height'] for r in rects))+11
        assert x>=0 and y>=0 and r<=1366 and d<=768,(file,x,y,r,d)
        pg.screenshot(path=path,clip=dict(x=x,y=y,width=r-x,height=d-y),animations='disabled')
        if mark:
            with Image.open(path) as raw:picture=raw.convert('RGB')
            for selector,ink in mark:
                box=pg.locator(selector).first.bounding_box();a=box['x']-x;c=box['y']-y
                ImageDraw.Draw(picture).rounded_rectangle((a-3,c-3,a+box['width']+3,c+box['height']+3),radius=9,outline=ink,width=3)
            picture.save(path)
    assert run('''el('#planPreview').textContent.includes('16') && el('[data-budget="5"]').ariaPressed==='true' ''')
    shot('select',['#planPreview','.planBudget'])
    run("ui('#modalActions .gold');challengeNow();advance(12)")
    shot('scene')
    run('''for(let i=0;i<16;i++){challengeNow();advance(7+i%4);twoAnswers(i!==0)}until(()=>!el('#modal').hidden);advance(3)''')
    assert '15 / 16' in pg.locator('#body').inner_text()
    shot('result',['.teamResults','#projectMissed','#modalActions .gold'],[('#projectMissed','#ffce7a'),('#modalActions .gold','#9df9ed')])
    assert not errors,errors
    pg.close()
    (out/'card.html').write_text((base/'quick.htm').read_text('utf8').replace('{{ART}}',(root/'art').as_uri()),'utf8')
    p=b.new_page(offline=True,viewport={'width':1200,'height':1000},device_scale_factor=1.3)
    p.goto((out/'card.html').as_uri());p.evaluate('document.fonts.ready');p.evaluate('Promise.all(Array.from(document.images,i=>i.decode()))')
    assert p.evaluate("document.documentElement.scrollWidth===1200 && [...document.images].every(i=>i.naturalWidth>0)&&document.fonts.check('65px Title')")
    assert p.locator('.livery i').inner_text()=='3.0' and '星穹战机 3.0.html' in p.locator('.toptext').inner_text()
    file=out/'quick.jpg';p.screenshot(path=file,type='jpeg',quality=97,full_page=True,animations='disabled')
    b.close()
with Image.open(file) as pic:
    assert pic.width==1560 and pic.height>3000
    pic.thumbnail((700,1140));pic.save(out/'overview.jpg',quality=91)
assert original==sha(game)
os.replace(file,result)
print('PASS 16 questions, highlighted result controls, offline quick card',sha(result),flush=True)
