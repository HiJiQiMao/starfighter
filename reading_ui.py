"""Verify an imported full-length passage, a concurrent skill animation and touch scrolling offline."""
import argparse, csv, hashlib, io, json
from pathlib import Path
from performance_ui import CURRENT, ROOT, init, sync_playwright

sizes = [(1366,768),(1280,500),(1024,600),(844,390),(667,375),(600,360),(568,320),
         (390,844),(360,640),(320,568),(1024,768),(320,440)]
passage = ('科学小组要研究水温对食盐溶解快慢的影响。他们为此提前准备了两个相同的玻璃杯、等量的食盐、冷水、热水、量杯和秒表。'
           '为了让两组实验的数据能够相互比较，同学们提出了两种实验方案。请先读完下面的两种方案，再判断哪种做法更能说明水温与溶解速度的关系。')
correct = '两杯分别装入等量冷水和热水，同时加入等量食盐，以相同的速度搅拌，分别记录食盐完全溶解所用的时间。'
wrong = '两杯分别装入等量冷水和热水，同时加入等量食盐，只搅拌装有热水的杯子，分别记录食盐完全溶解的用时。'

probe = r'''(()=>{
const ctx=CanvasRenderingContext2D.prototype, ellipse=ctx.ellipse;
window.radii=[];
ctx.ellipse=function(x,y,r,h,...args){
  if(this.canvas.id==='world' && r===h && r>200) radii.push(r);
  return ellipse.call(this,x,y,r,h,...args);
};
window.bounds=()=>{
  const box=k=>{const e=el(k),b=e.getBoundingClientRect();return [b.x,b.y,b.right,b.bottom,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]};
  return Object.fromEntries(['.quizSheet','#prompt','#question','#points','#left','#right','#superArt','#skill','#pauseBtn'].map(k=>[k,box(k)]));
};
})()'''


def overlaps(a,b):
    return min(a[2],b[2])-max(a[0],b[0])>.1 and min(a[3],b[3])-max(a[1],b[1])>.1


def swipe(page,x,y):
    # A real browser gesture on a scrollable button. No scripted scrollTop writes.
    session=page.context.new_cdp_session(page)
    for i in range(12):
        kind='touchStart' if not i else 'touchEnd' if i==11 else 'touchMove'
        session.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[] if i==11 else [dict(x=x,y=y-i*12)]))
        page.wait_for_timeout(22)
    session.detach()
    page.wait_for_timeout(170)


def check(browser,channel,source,folder,light):
    engine='2D' if light else '3D'
    page=browser.new_page(offline=True,viewport={'width':1366,'height':768},has_touch=True)
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text[:140]) if m.type=='error' else None)
    page.on('request',lambda r: errors.append(r.url[:50]) if r.url.startswith(('http:','https:')) else None)
    options='quiz:true,timings:{solo:{first:5.13,gap:0,delay:45}},comfort:{shake:true}'
    page.add_init_script(init.replace('LIGHT',json.dumps(light)).replace('quiz:false',options)+';'+probe)
    page.goto(source.resolve().as_uri());page.evaluate('document.fonts.ready');page.wait_for_timeout(180)
    def run(js):return page.evaluate('()=>{'+js+'}')
    assert run('return !!el("#world").getContext("webgl2")') != light
    run('advance(9);ui("#bankBtn");ui("#modalActions .gold")')
    table=io.StringIO()
    row=[passage,correct,wrong]
    assert [len(s) for s in row]==[120,48,48]
    csv.writer(table).writerows([['题目','正确答案','干扰项1'],row])
    page.locator('#fileBank').set_input_files(dict(name='阅读题.csv',mimeType='text/csv',buffer=table.getvalue().encode('utf-8-sig')))
    page.wait_for_function("()=>!el('#modalActions .gold').disabled",polling=40)
    position=run('''ui('#modalActions .gold');reseed();ui('#launchBtn');advance(100,50);ui('#skill');
        const animation=el('#superArt').getAnimations()[0];animation.pause();animation.currentTime=370;
        const top=el('#superArt').getBoundingClientRect().top;advance(9,16);return [top,el('#superArt').getBoundingClientRect().top]''')
    assert position[0]==position[1] and position[0]>560,position
    assert page.locator('#question').text_content()==row[0] and page.locator('#prompt').is_visible()
    assert sorted(page.locator('#gates .gate span').all_text_contents())==sorted(row[1:])
    if light:
        initial=run('return Math.max(...radii)')
        later=run('radii.length=0;advance(12,16);return Math.max(...radii)')
        assert 200 < initial < later, (initial,later)
        run('advance(40,16)');page.wait_for_timeout(320)
        idle=run('advance(2);clearStats();radii.length=0;advance(20,16);return [radii.length,s.fill,s.stroke]')
        assert idle==[0,0,0],idle
    layouts={}
    for w,h in sizes:
        page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(105)
        boxes=run('advance(1,16);return bounds()');layouts[f'{w}x{h}']=boxes
        sheet=boxes['.quizSheet'];art=boxes['#superArt']
        assert sheet[0]>=0 and sheet[2]<=w and sheet[1]>=0 and sheet[3]<=h and sheet[4]==0,(w,h,boxes)
        assert art[3]>art[1] and not overlaps(sheet,art) and not overlaps(sheet,boxes['#pauseBtn']),(w,h,boxes)
        for target in ['#left','#right']:
            r=boxes[target]
            assert r[2]-r[0]>=44 and r[3]-r[1]>=44 and not r[4] and not r[5] and not overlaps(boxes['#prompt'],r),(w,h,target,r)
            if h>=500 or (w,h)==(568,320):
                assert r[3]<=sheet[3]+1 and not overlaps(boxes['#skill'],r),(w,h,target,boxes)
        assert not overlaps(boxes['#left'],boxes['#right'])
        if w in (1366,568,320):page.screenshot(path=folder/f'{channel}-{engine}-{w}x{h}.jpg',quality=93)
    assert run('return el(".quizSheet").scrollTop')==0 and sheet[5]>0
    swipe(page,135,322)
    assert run('return el(".quizSheet").scrollTop>0 && !el("#prompt").hidden && el("#topic").textContent.includes("1 / 6")')
    button='#left' if page.locator('#left span').text_content()==row[1] else '#right'
    page.locator(button).tap();run('advance(2,16)')
    assert run('return el(".quizSheet").scrollTop===0 && el("#topic").textContent.includes("2 / 6") && el("#correct").textContent==="1/1"')
    page.locator('.quizSheet').focus();page.keyboard.press('End');page.wait_for_timeout(350)
    assert run('return el(".quizSheet").scrollTop>0 && el("#topic").textContent.includes("2 / 6")')
    page.keyboard.press('ArrowRight');run('advance(2,16)')
    assert run('return el(".quizSheet").scrollTop===0 && el("#topic").textContent.includes("3 / 6")')
    # The longest short prompt still uses the original flight view. Check its
    # live controls in the smallest windows and confirm the pause button works.
    short=[]
    if light:
        page.reload();page.evaluate('document.fonts.ready')
        run('advance(9);ui("#bankBtn");ui("#modalActions .gold")')
        sample=io.StringIO()
        csv.writer(sample).writerows([['题目','正确答案','干扰项1'],[passage[:32],correct[:14],wrong[-14:]]])
        page.locator('#fileBank').set_input_files(dict(name='短题.csv',mimeType='text/csv',buffer=sample.getvalue().encode('utf-8-sig')))
        page.wait_for_function("()=>!el('#modalActions .gold').disabled",polling=40)
        run('ui("#modalActions .gold");reseed();ui("#launchBtn");advance(54,100)')
        page.wait_for_timeout(340)
        assert run("return !el('#prompt').hidden && !el('#flight').classList.contains('wideQ')")
        for w,h in [(320,440),(320,480),(360,480),(375,530),(480,320),(568,320),(844,390)]:
            page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(110)
            boxes=run('advance(1,16);return bounds()')
            assert not overlaps(boxes['#prompt'],boxes['#pauseBtn']) and not overlaps(boxes['#prompt'],boxes['#left']),(w,h,boxes)
            assert not overlaps(boxes['#right'],boxes['#skill']) and boxes['#prompt'][5]<=1,(w,h,boxes)
            short.append([w,h])
        page.locator('#pauseBtn').tap()
        assert page.locator('#modal').is_visible()
    assert not errors,errors
    page.close()
    print('PASS',channel,engine,len(layouts),'sizes, 120/48/48, pulse, scroll, focus, one submission per choice',flush=True)
    return dict(version=browser.version,engine=engine,screens=layouts,short=short,errors=errors)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--html',type=Path,default=CURRENT)
    p.add_argument('--chrome',action='store_true')
    args=p.parse_args()
    digest=hashlib.sha256(args.html.read_bytes()).hexdigest()
    folder=ROOT/'test-out'/'reading'/digest[:12];folder.mkdir(exist_ok=True,parents=True)
    result={'sha256':digest}
    with sync_playwright() as pw:
        for channel in (['msedge','chrome'] if args.chrome else ['msedge']):
            b=pw.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
            try:result[channel]=[check(b,channel,args.html,folder,light) for light in [True,False]]
            finally:b.close()
    assert digest==hashlib.sha256(args.html.read_bytes()).hexdigest()
    (folder/('dual.json' if args.chrome else 'edge.json')).write_text(json.dumps(result,indent=1),'utf8')


if __name__=='__main__':main()
