"""Offline regression for 3.0.2 bank selection, independent duels and both solo controls."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright
from ui_clock import clock

root = Path(__file__).resolve().parent
args = argparse.ArgumentParser(description=__doc__)
args.add_argument('--html', type=Path, default=root/'星穹战机 3.0.html')
args.add_argument('--browser', choices=('msedge','chrome'), default='chrome')
args.add_argument('--gpu',action='store_true')
opts = args.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out = Path(tempfile.mkdtemp(dir=root/'test-out',prefix='answers-'))
print('Evidence',out,flush=True)
sizes = [(320,568),(390,844),(568,320),(844,390),(1024,600),(1366,768),(1920,1080)]

def exercise(page):
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
    page.set_default_timeout(9000)
    page.add_init_script(clock.replace(', bank:0','')+'; window.gold=()=>ui("#modalActions .gold");')
    at=page.locator
    run=page.evaluate
    def shot(label):
        run('advance(2,16)')
        page.screenshot(path=out/(label+'.jpg'),quality=93,animations='disabled')
    def resize(w=1366,h=768):
        page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(70);run('advance(2,16)')
    def refresh():
        page.reload();run('document.fonts.ready.then(()=>advance(3))')
    def upload(title,rows,teacher=False):
        if not teacher:run("ui('#bankBtn');ui('#newImport')")
        file={'name':title+'.json','mimeType':'application/json','buffer':json.dumps(rows,ensure_ascii=False).encode()}
        at('#courseFile' if teacher else '#fileBank').set_input_files(file)
        page.wait_for_function("!el('#modalActions .gold').disabled && el('#modalActions .gold').textContent==='保存并使用'",polling=40)
        assert at('#useOnce').is_visible()
    def read(key):return run("k=>JSON.parse(localStorage.getItem('nova.sunchase4.'+k))",key)
    def voyage():
        run("ui('#quickVoyage');ui('[data-stage=\\\"1\\\"]');ui('#starLaunch');until(()=>!el('#tactics').hidden)")
    def target(button):
        r=button.bounding_box();assert r and r['height']>=35 and r['width']>38,r
        return [r['x']+r['width']/2,r['y']+r['height']/2]
    def confirm_flight():
        run('advance(1,120)');assert at('#energyGates').get_attribute('data-locked')=='true'
        run('advance(4,100)');assert at('#tactics').is_hidden()
        assert '穿门成功' in at('#tacticFeedback').inner_text()
    def geometry(tag):
        for w,h in sizes:
            resize(w,h)
            bad=run('''()=>{
              const boxes=[...document.querySelectorAll('#tactics,#tactics button,#challenge,.lock,#answerGrid button,#pauseBtn,#audio')].filter(b=>b.offsetWidth);
              return boxes.filter(b=>{
                const r=b.getBoundingClientRect(),center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                return r.top<-.5||r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||b.scrollWidth>b.clientWidth+2||
                  b.matches('button') && !b.contains(center);
              }).map(b=>[b.id||b.tagName,b.innerText.slice(0,12),b.getBoundingClientRect().y,b.scrollWidth-b.clientWidth]);
            }''')
            if bad or w in (320,844,1366):shot(tag+str(w))
            assert not bad,(tag,w,h,bad)
        resize()
    page.goto(opts.html.resolve().as_uri());run('advance(5)')
    assert run("!!el('#world').getContext('webgl2')")==opts.gpu
    alpha=[['英语题甲','A','B'],['英语题乙','C','D']]
    beta=[['数学题甲','11','12','13','14','解析甲'],['数学题乙','21','22','23','24','解析乙']]
    gamma=[['物理题','正确','错误']]
    upload('第一课',alpha);assert read('savedBanks.v1') is None;shot('preview');run('gold()')
    assert '第一课' in at('#activeBank').inner_text();assert read('customBank')=='第一课'
    run("ui('#teacherBtn');ui('#closeBtn')");upload('第二课',beta);run("gold();ui('#teacherBtn')")
    assert '第二课' in at('#lessonBank').inner_text();run("ui('#lessonBank')")
    assert '数学题甲' in at('#coursePreview').inner_text();shot('classroom')
    run("ui('#mineOnly');gold();ui('#closeBtn');ui('#bankBtn')")
    assert at('.bank').count()==0 and at('[data-mine]').count()==2
    run("ui('#bankLibrary')");assert at('#libPicker option').count()==2
    refresh();assert '第二课' in at('#activeBank').inner_text();shot('home')
    run("ui('#bankBtn')");assert at('#mineOnly').is_checked() and not at('.bank').count();shot('mine')
    run("ui('[data-mine=\\\"1\\\"]');ui('#modalActions .gold');ui('#teacherBtn');ui('#lessonBank')")
    assert '英语题甲' in at('#coursePreview').inner_text() and not at('[data-subject="0"]').count()
    upload('第三课',gamma,True);run("gold();ui('#closeBtn')");assert read('customBank')=='第三课'
    refresh();run("ui('#quickDuel')");assert at('[data-duel-mode=split]').is_disabled()
    run('gold();challengeNow()');assert at('#task').inner_text()=='物理题'
    refresh();upload('临时卷', [['保密题','甲','乙']]);run("ui('#useOnce');ui('#launchBtn');questionNow()")
    assert at('#question').inner_text()=='保密题' and '保密题' not in run('JSON.stringify(localStorage)')
    refresh();assert '第三课' in at('#activeBank').inner_text()
    run("ui('#bankBtn');ui('#mineOnly');ui('.bank:nth-of-type(2)');ui('#modalActions .gold')")
    name=at('#subjectTitle').inner_text();refresh();assert name==at('#subjectTitle').inner_text()!='我的题库'
    upload('第二课',beta);run('gold()');assert len(read('savedBanks.v1')['banks'])==3
    # A failed write never changes the previous bank or prevents a one-page import.
    run('''()=>{const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.endsWith('savedBanks.v1'))throw Error('quota');put.call(this,k,v)}}''')
    upload('第四课',alpha);run('gold()');assert '未保存' in at('#checkImport').inner_text() and read('customBank')=='第二课'
    run("ui('#useOnce')");assert '第四课' in at('#activeBank').inner_text()
    refresh();assert '第二课' in at('#activeBank').inner_text()
    print('PASS preview, switch, teacher sync, private session, filter, duplicate, reload and quota',flush=True)
    run("ui('#quickDuel');gold();challengeNow()")
    assert set(at('.sideQuestion').all_inner_texts())=={r[0] for r in beta}
    geometry('duel')
    for i in range(2):
        box=at('.lock').nth(i);q=box.locator('.sideQuestion').inner_text()
        row=next(r for r in beta if r[0]==q);choice=box.get_by_text(row[1+i],exact=True)
        if not i:before=at('.u1 button').first.bounding_box()
        page.touchscreen.tap(*target(choice.locator('..')));run('advance(1,16)')
        if i==0:
            assert before==at('.u1 button').first.bounding_box()
            assert '正解' not in at('#challenge').inner_text() and not at('.yes,.no').count()
    for i,box in enumerate(at('.lock').all()):
        row=next(r for r in beta if r[0]==box.locator('.sideQuestion').inner_text())
        assert row[1] in box.locator('.sideSolution').inner_text() and row[5] in box.inner_text()
        assert ('答对' if not i else '答错') in box.locator('b').inner_text()
    shot('solutions');run("finishNow();ui('#body details summary')")
    assert row[0] in at('.mistake').inner_text() and row[2] in at('.mistake').inner_text(), (row,at('.mistake').inner_text())
    refresh();run("ui('#quickDuel');ui('[data-duel-mode=same]')");refresh()
    run("ui('#quickDuel');gold();challengeNow()")
    assert at('#task').inner_text() in [r[0] for r in beta] and not at('.sideQuestion').count()
    refresh();upload('混合',[beta[0],['结果是多少','42','','','','','数字填空']]);run("ui('#useOnce');ui('#quickDuel');ui('[data-duel-mode=split]');gold();challengeNow()")
    i=run("Number(el('[data-answer]').dataset.side)");q=at(f'.u{i}').get_by_text('11',exact=True).locator('..')
    page.keyboard.press(q.locator('kbd').inner_text().lower())
    assert '已锁定' in at(f'.u{i} b').inner_text();at('.padField').fill('42');at('.padField').press('Enter')
    assert all('答对' in s for s in at('.lock b').all_inner_texts())
    print('PASS split, per-side solution and error, shared preference, keyboard with numeric pad',flush=True)
    refresh();voyage();assert at('#flight').get_attribute('data-tactic')=='choice'
    geometry('choice')
    q=at('#tacticPrompt').inner_text();answer=next(r[1] for r in beta if r[0]==q)
    point=target(at('#shieldAnswer').get_by_text(answer,exact=True).locator('..'))
    page.touchscreen.tap(*point);run('advance(1,16)');assert '答对了' in at('#tacticFeedback').inner_text()
    refresh();run("ui('#comfortBtn');ui('[data-pace=solo]');ui('[data-answer-mode=fly]');ui('#readPause');ui('#closeBtn')")
    refresh();run("ui('#bankBtn')");assert at('[data-answer-mode=fly]').get_attribute('aria-pressed')=='true'
    run("ui('#closeBtn')");voyage();assert at('#flight').get_attribute('data-tactic')=='lane'
    geometry('flight')
    boxes=lambda: [b.bounding_box() for b in at('#tacticPrompt,[data-lane]').all()]
    before=boxes();run('advance(68)');assert before==boxes() and len(before)==5
    assert at('[data-lane][aria-pressed=true]').count()==0
    def right_button():
        ans=next(r[1] for r in beta if r[0]==at('#tacticPrompt').inner_text())
        return at('#energyGates').get_by_text(ans,exact=True).locator('..')
    page.touchscreen.tap(*target(right_button()));confirm_flight()
    for width,height in ((390,844),(568,320),(1366,768)):
        refresh();voyage();resize(width,height)
        index=int(right_button().get_attribute('data-lane'))
        assert at('#laneSigns i').all_inner_texts()==at('[data-lane] kbd').all_inner_texts()
        r=at('#laneSigns i').nth(index).bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
        page.touchscreen.tap(x,y);confirm_flight();resize()
    refresh();voyage();index=int(right_button().get_attribute('data-lane'))
    r=at('#laneSigns i').nth(index).bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
    page.mouse.move(x,630);page.mouse.down();page.mouse.move(x,590);page.mouse.up();run('advance(2)')
    assert at('#tactics').is_visible() and not at('[data-lane][aria-pressed=true]').count()
    page.mouse.move(x,630);page.mouse.down();page.mouse.move(x,y,steps=6);page.mouse.up();confirm_flight()
    # Releasing a steering gesture that started before the question is inert.
    refresh();run("ui('#quickVoyage');ui('[data-stage=\"1\"]');ui('#starLaunch');advance(23)")
    page.mouse.move(620,588);page.mouse.down();run("until(()=>!el('#tactics').hidden)")
    page.mouse.move(400,600);page.mouse.up();run('advance(6)')
    assert at('#tactics').is_visible() and not at('[data-lane][aria-pressed=true]').count()
    refresh();voyage();button=right_button();x=target(button)[0];y=610
    page.mouse.move(683,y);page.mouse.down();page.mouse.move(x,y,steps=15);run('advance(3)')
    assert button.get_attribute('aria-pressed')=='true';shot('aim');page.mouse.up();confirm_flight()
    refresh();voyage();index=int(right_button().get_attribute('data-lane'))
    for k in range(1+(index in [0,3])):page.keyboard.press('ArrowLeft' if index<2 else 'ArrowRight')
    run('advance(1,16)');assert right_button().get_attribute('aria-pressed')=='true';page.keyboard.press('Enter');confirm_flight()
    refresh();voyage();run('advance(121)');assert '错过' in at('#tacticFeedback').inner_text()
    refresh();run("ui('#launchBtn');until(()=>!el('#energyGates').hidden)");assert at('[data-lane]').count()==2
    page.touchscreen.tap(*target(right_button()));run('advance(5)');assert '答对了' in at('#notice').inner_text()
    refresh();run("ui('#bankBtn');ui('[data-answer-mode=choice]');ui('#closeBtn');ui('#launchBtn');questionNow()")
    page.mouse.click(240,570);run('advance(2)');assert at('#prompt').is_visible()
    q=at('#question').inner_text();answer=next(r[1] for r in beta if r[0]==q)
    page.touchscreen.tap(*target(at('#gates').get_by_text(answer,exact=True).locator('..')));run('advance(2)')
    assert '答对了' in at('#notice').inner_text()
    assert not errors,errors
    print('PASS fixed prompts, no drift, direct tap, touch crossing, drag, arrows, timeout and classic',flush=True)

# Use a disposable regular profile to exercise file:// persistence over real reloads.
with sync_playwright() as pw, tempfile.TemporaryDirectory() as profile:
    browser=pw.chromium.launch_persistent_context(profile,channel=opts.browser,headless=True,
        offline=True,has_touch=True,viewport={'width':1366,'height':768},
        args=['--mute-audio','--enable-unsafe-swiftshader' if opts.gpu else '--disable-webgl'])
    page=browser.pages[0]
    try: exercise(page)
    except Exception:
        page.screenshot(path=out/'issue.jpg',quality=92);raise
    finally: browser.close()
