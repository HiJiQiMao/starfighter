"""Offline classroom. Send real touch points, test the viewport and replay every template."""
import sys,json
from preview import sync_playwright, url, out
from ui_clock import clock,answers

sizes=[(320,568),(360,640),(390,844),(568,320),(640,360),(844,390),(768,1024),(1024,768),(1366,768)]
# UI and rules share the template registry. A new template is picked up automatically.
locate='''(e,center)=>{
    if (center) e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const top=document.elementFromPoint(x,y);
    return {x,y,width:r.width,height:r.height,disabled:e.disabled,hit:e.contains(top),top:top?.id||top?.tagName};
}'''

def check(browser,gpu):
    p=browser.new_page(offline=True,has_touch=True,viewport=dict(width=1366,height=768));p.set_default_timeout(7600)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url[:60]) if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(clock+';window.correct='+json.dumps(answers));p.goto(url);p.evaluate('advance(2)');p.evaluate('document.fonts.ready')
    def run(s):return p.evaluate('()=>{'+s+'}')
    def tap(sel,minimum=40):
        el=p.locator(sel).first
        r=el.evaluate(locate,True)
        if not r['hit']:
            p.wait_for_timeout(320);r=el.evaluate(locate,True)
        assert r['hit'] and not r['disabled'] and r['height']>=minimum and r['width']>=36,(sel,r)
        p.touchscreen.tap(r['x'],r['y']);run('advance(1,16)')
    def geometry(sel):
        for el in p.locator(sel).all():
            if el.is_visible():
                width,content=el.evaluate('e=>[e.clientWidth,e.scrollWidth]')
                assert width>=10 and content<=width+2,(sel,el.get_attribute('id'),width,content)
    def gap(a,b):
        r=p.locator(a).bounding_box();t=p.locator(b).bounding_box()
        assert r and t and r['y']+r['height'] <= t['y']+1,(a,b,r,t)
    def shot(label):p.screenshot(path=out/('desk-touch-'+label+('-gpu' if gpu else '')+'.jpg'),quality=90,animations='disabled')
    gold='#modalActions .gold'
    try:
        assert run("return !!el('#world').getContext('webgl2')")==gpu
        raw=('\ufeff题目,正确答案,干扰项1,干扰项2,干扰项3,解析\n'+'题'*120+','+','.join(ch*48 for ch in '甲乙丙丁')+','+'解'*500).encode()
        for w,h in sizes if not gpu else [(360,640),(568,320),(1366,768)]:
            p.set_viewport_size(dict(width=w,height=h));run('advance(2)');p.wait_for_timeout(90)
            for sel in ['#teacherBtn','#hangar','#evoBtn','#logs','#comfortBtn','#guide','#audio','#moreBtn','#launchBtn']:
                r=p.locator(sel).evaluate(locate,False);assert r['hit'],(w,h,sel,r)
            tap('#teacherBtn',38);p.wait_for_timeout(110);geometry('#panel,#body,#modalActions')
            tap('[data-template="teach"]');tap('#lessonBank');p.locator('#courseFile').set_input_files(dict(name='long.csv',buffer=raw,mimeType='text/csv'))
            p.wait_for_function("el('#coursePreview').textContent.includes('可用 1 题')",polling=50)
            tap('#useOnce');tap(gold);run('challengeNow()');p.wait_for_timeout(270)
            geometry('#challenge,#teacherStrip,#answerGrid,#task');gap('#matchTop','#challenge');gap('#challenge','#teacherStrip')
            assert '题'*120 in p.locator('#task').inner_text()
            assert p.locator('#lessonReader').inner_text().count('题')>=120
            for b in p.locator('[data-answer]').all():
                assert b.locator('span').inner_text() in b.get_attribute('aria-label')
                assert b.evaluate(locate,True)['hit']
            if w in (320,568,1366):shot('long-'+str(w))
            tap('#deskAdd');assert '35' in p.locator('#roundLabel').inner_text()
            tap('#deskPause');geometry('#body,#modalActions');tap('[data-order=minus]')
            tap('[data-answer="'+str(p.locator('.lock button span').all_text_contents().index('乙'*48))+'"]')
            assert '锁定' in p.locator('.lock b').inner_text();tap('#deskAdvance')
            assert '解'*500 in p.locator('#feedback').inner_text();geometry('#challenge,#teacherStrip,#feedback');gap('#challenge','#teacherStrip')
            tap('#deskRepair');run('advance(1)');p.wait_for_timeout(245)
            tap('[data-answer="'+str(p.locator('.lock button span').all_text_contents().index('甲'*48))+'"]');tap('#deskAdvance')
            assert '补答成功' in p.locator('#feedback').inner_text();tap('#deskAdvance');tap('#deskPause');tap('#endClass');tap(gold)
            assert '提前' in p.locator('#title').inner_text();geometry('#body,#modalActions');tap(gold);geometry('#body,#modalActions')
            tap('[data-report=items]');geometry('#body,#modalActions');tap('[data-report=timeline]');geometry('#body,#modalActions')
            tap('#modalActions button');tap('#modalActions button');assert p.locator('#home').is_visible()
            assert '题'*80 not in p.locator('body').text_content() and not errors,errors
            print('PASS',w,h,'touch, long questions, feedback, correction and reports',flush=True)
        # Keyboard navigation, real focus, all registered templates under the same fixed clock.
        p.reload();run('advance(2)');p.locator('#teacherBtn').focus();p.keyboard.press('Enter')
        keys=p.locator('[data-template]').evaluate_all('bs=>bs.map(b=>b.dataset.template)');assert len(keys)>=6
        for key in keys:
            tap('#newLesson');tap('[data-template="'+key+'"]');tap(gold);run('challengeNow()');p.keyboard.press('t')
            assert '课堂已暂停' in p.locator('#title').inner_text();p.keyboard.press('t');assert p.locator('#modal').is_hidden()
            turns=run('''let turns=0;
            while(el('#modal').hidden && turns<40){
              challengeNow();twoAnswers(true);turns++;
              if(!el('#deskAdvance').hidden){tap('Enter');tap('Enter')}
              until(()=>!el('#modal').hidden || el('#challenge').hidden);
            }return turns;''')
            assert turns>=4 and '任务达成' in p.locator('#title').inner_text(),(key,turns,p.locator('body').inner_text()[-300:])
            assert '★★★' in p.locator('.sortieStars').inner_text()
            tap('#modalActions button:nth-child(2)');print('PASS full template',key,turns,flush=True)
        assert not errors,errors
    except Exception:
        print('UI context',w,h,errors,p.locator('body').inner_text()[-400:]);shot('failure');raise
    finally:p.close()

if __name__=='__main__':
    gpu='--gpu' in sys.argv
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
        try:check(b,gpu)
        finally:b.close()
