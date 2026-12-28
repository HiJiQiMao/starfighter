"""Teacher keyboard regression. Use native Tab traversal and inspect browser accessibility nodes."""
from pathlib import Path
import sys,json,hashlib
root=Path(__file__).resolve().parent
from ui_clock import clock,answers
from playwright.sync_api import sync_playwright
out=root/'test-out';out.mkdir(exist_ok=True);game=root/'星穹战机 3.0.html'
observations={'sha256':hashlib.sha256(game.read_bytes()).hexdigest(),'results':[]}
with sync_playwright() as pw:
    for browser in (['msedge','chrome'] if '--chrome' in sys.argv else ['msedge']):
        errors=[];b=pw.chromium.launch(channel=browser,headless=True,args=['--disable-webgl','--mute-audio'])
        p=b.new_page(offline=True,viewport={'width':1366,'height':768},reduced_motion='reduce')
        p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:errors.append(r.url[:45]) if r.url.startswith(('http:','https:')) else None)
        p.add_init_script(clock);p.goto(game.as_uri());p.evaluate('advance(3)')
        def key(k):p.keyboard.press(k);p.evaluate('advance(1,75)')
        def tab(selector,act=True):
            for _ in range(48):
                if p.evaluate('s=>document.activeElement.matches(s)',selector):
                    assert p.locator(selector).first.is_visible(),selector
                    if act:key('Enter')
                    return
                key('Tab')
            raise AssertionError((selector,p.evaluate('document.activeElement.outerHTML.slice(0,100)')))
        def reader():return p.locator('#lessonReader').aria_snapshot()
        try:
            tab('#extraMenu summary');tab('#teacherBtn');assert '教师中心' in p.locator('#panel').aria_snapshot()
            tab('[data-template=teach]');tab('#modalActions .gold');p.evaluate('challengeNow()');key('t');assert '课堂已暂停' in p.locator('#panel').aria_snapshot();key('Escape')
            assert p.evaluate("document.activeElement===el('#matchMode') && document.hasFocus()")
            for i in range(8):
                p.evaluate('challengeNow()');question=p.locator('#task').inner_text();options=p.locator('.lock button span').all_inner_texts()
                spoken=reader();buttons=p.locator('#challenge').aria_snapshot()
                assert question in spoken and all(s in spoken and s in buttons for s in options),(spoken,buttons)
                assert '正解' not in buttons and '正解' not in spoken
                if i==0:tab('.lock button[data-answer="0"]')
                elif i==1:tab('.lock button[data-answer="1"]',False);key('Space')
                elif i==3:tab('.lock button[data-answer="0"]')
                else:key(str(1+options.index(answers[question])))
                assert '锁定' in reader() and '正解' not in p.locator('#challenge').aria_snapshot()
                if i==2:tab('#deskAdvance')
                else:key('Enter')
                assert '正解' in reader(),reader()
                key('Enter')
            assert p.locator('#studentView').is_visible()
            tab('#modalActions .gold');tab('[data-report=people]');assert '实际提交' in p.locator('#panel').aria_snapshot() or '状态' in p.locator('#panel').aria_snapshot()
            with p.expect_download() as dl:tab('#lessonScore')
            assert '匿名编号' in Path(dl.value.path()).read_text('utf8');tab('#modalActions button:nth-child(2)');tab('#clearLesson');tab('#modalActions .gold');key('Escape')
            tab('#extraMenu summary')
            assert p.locator('#teacherBtn').is_visible() and not p.locator('#lessonReader').text_content() and not errors,errors
            observations['results'].append({'browser':browser,'version':b.version,'questions':8,'keys':'Tab Enter Space T Escape digits','screenreader_tree':True,'anonymous_download':True,'cleared':True,'reduced_motion':True,'errors':errors});print('PASS',observations['results'][-1],flush=True)
        except Exception:
            print(p.evaluate('document.activeElement.outerHTML.slice(0,150)'),p.locator('body').inner_text()[-480:],errors);raise
        finally:b.close()
(out/'keyboard-and-accessibility.json').write_text(json.dumps(observations,indent=2,ensure_ascii=False),'utf8')
