"""Exercise a whole offline lesson, including the projection and hand-off between computers."""
import csv, hashlib, io, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers
from timing_ui import probe

ROOT = Path(__file__).resolve().parent
FILE = ROOT / '星穹战机 2.0.html'
GOLD = '#modalActions .gold'
SECOND = '#modalActions button:nth-child(2)'
ROUNDS = '[data-rule=rounds]'


def check(browser, gpu, channel):
    errors = []
    evidence = ROOT / 'test-out' / 'live' / (channel + ('-3d' if gpu else '-2d'))
    evidence.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(FILE.read_bytes()).hexdigest()
    info = dict(sha=digest, browser=browser.version, graphics='3D' if gpu else '2D')

    def new():
        p = browser.new_page(offline=True, has_touch=True, accept_downloads=True,
                             viewport={'width':1366, 'height':768})
        p.set_default_timeout(7500)
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('request', lambda r: errors.append(r.url[:50]) if r.url.startswith(('http:', 'https:')) else None)
        p.on('console', lambda m: errors.append(m.text[:150]) if m.type == 'error' or '3D 初始化失败' in m.text else None)
        p.add_init_script(clock.replace('sound:false','sound:false,quality:"high",light:'+json.dumps(not gpu)) +
                          ';window.correct='+json.dumps(answers)+';'+probe)
        p.goto(FILE.as_uri())
        p.evaluate('document.fonts.ready')
        p.evaluate('advance(3)')
        p.wait_for_timeout(190)
        assert p.evaluate("!!el('#world').getContext('webgl2')") == gpu, errors
        return p

    def run(js): return p.evaluate('()=>{'+js+'}')
    def at(sel): return p.locator(sel).first
    def text(sel): return at(sel).inner_text()
    def key(code): p.keyboard.press(code)
    def hit(sel): run('ui('+json.dumps(sel)+');advance(1,16)')
    def touch(sel):
        coords = '''e=>{e.scrollIntoView({block:'nearest',behavior:'instant'});
          const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
          return [x,y,e.contains(document.elementFromPoint(x,y))&&!e.disabled,r.width,r.height]}'''
        for _ in range(3):
            x,y,ok,w,h = at(sel).evaluate(coords)
            if ok: break
            p.wait_for_timeout(130)
        assert ok and min(w,h) >= 34, (sel,x,y,w,h,ok)
        p.touchscreen.tap(x,y)
        run('advance(1,16)')
    def download(sel):
        with p.expect_download() as response: hit(sel)
        return Path(response.value.path()).read_bytes()
    def restore(data):
        hit('#teacherBtn'); hit(SECOND)
        at('#readPlan').set_input_files(dict(name='progress.json', mimeType='application/json', buffer=data))
        p.wait_for_function("!el('#applyPlan').disabled || el('#deskError').innerText.length>0",polling=40)
        assert not at('#applyPlan').is_disabled(), text('#deskError')
        hit('#applyPlan')
    def frozen():
        run('advance(4,50)')
        before = run("return [frameCount(),el('#roundLabel').textContent,el('#matchRound').textContent,el('.timebar i').style.transform]")
        after = run("advance(125,100);return [frameCount(),el('#roundLabel').textContent,el('#matchRound').textContent,el('.timebar i').style.transform]")
        assert before == after, (before,after)
    def shot(label):
        if '--screens' in sys.argv:
            p.wait_for_timeout(155)
            p.screenshot(path=evidence/(label+'.jpg'),quality=92,animations='disabled')
    def measure(width,height):
        p.set_viewport_size(dict(width=width,height=height))
        p.wait_for_timeout(90);run('advance(3,16)')
        wide=run('''return [...document.querySelectorAll('#panel,#body,#modalActions,#boardCard,.boardOption,#teacherStrip,#challenge')]
          .filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.id,e.clientWidth,e.scrollWidth])''')
        assert not wide, (width,height,wide)
    def hidden_names():
        public = run('''return [el('#battle').textContent,el('#body').textContent,el('#lessonReader').textContent,
                     ...[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label'))].join(' ')''')
        assert '演练席' not in public and '练习队' not in public, public[:120]
    def back_up():
        hit('#deskPause');hit('#backupLesson');payload=download(GOLD)
        assert '演练席' not in payload.decode() and '练习队' not in payload.decode()
        return payload

    p = new()
    try:
        hit('#teacherBtn')
        for minutes,rounds in [(3,2),(5,4),(10,8),(15,13)]:
            btn=f'[data-budget="{minutes}"]';touch(btn)
            assert int(at(ROUNDS).input_value()) == rounds
            assert at(btn).get_attribute('aria-pressed') == 'true'
        hit('#undoBudget');assert at(ROUNDS).input_value()=='8' and at('#undoBudget').is_disabled()
        hit('[data-template=race]');hit('[data-budget="5"]')
        assert at(ROUNDS).input_value()=='3' and '追赶' in text('#planNotes')
        hit('#newLesson');hit('#lessonRoster');at('#deskCount').select_option('2')
        at('#deskPaste').fill('\n'.join('演练席'+str(i) for i in range(1,12)))
        hit('#deskOrder');at('#groupNames').fill('一号练习队,二号练习队');hit(GOLD)
        assert at(ROUNDS).input_value()=='6'
        hit('[data-budget="3"]');assert '至少' in text('#deskError') and at(ROUNDS).input_value()=='6'
        assert not at(GOLD).is_disabled()
        hit('[data-budget="5"]');assert at(ROUNDS).input_value()=='8'
        hit('#undoBudget');assert at(ROUNDS).input_value()=='6'
        hit(GOLD);hidden_names()
        assert text('#turnName')=='第1组 · 1号' and text('#nextName')=='第2组 · 1号'
        run('advance(50,16.667)');hit('#deskPause');hit('#liveComfort')
        before=text('#frameRate');assert '60.0 FPS' in before and '1366 × 768' in before,before
        hit('#frameRate');assert '16.7 毫秒' in text('#frameStats')
        run('advance(30,100)');assert text('#frameRate')==before
        # Projection handshakes can repeat resize notifications without changing the viewport.
        assert run('''const screen=el('#world');let writes=0;
          for (const key of ['width','height']) {
            const desc=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,key);
            Object.defineProperty(screen,key,{...desc,set(v){writes++;desc.set.call(this,v)}});
          }
          for (let i=0;i<24;i++) window.dispatchEvent(new Event('resize'));
          advance(2);delete screen.width;delete screen.height;return writes''')==0
        assert text('#frameRate')==before
        info['clockProbe']=before
        hit(GOLD);hit(GOLD);hit('#deskAdvance');assert at('#challenge').is_visible()
        assert '第1组 · 1号' in text('.lock b');run('advance(18,50)')
        key('b');assert '讨论中' in text('.lock b');frozen()
        # Keep CSS dimensions fixed. Neither resize nor resolution events are guaranteed.
        cdp=p.context.new_cdp_session(p)
        held=(text('#task'),text('#roundLabel'),text('.lock b'))
        try:
            for scale in (1.25,1.125,1):
                cdp.send('Emulation.setDeviceMetricsOverride',dict(width=1366,height=768,deviceScaleFactor=scale,mobile=False))
                size=run("advance(4,100);return [innerWidth,innerHeight,devicePixelRatio,el('#world').width,el('#world').height]")
                assert size==[1366,768,scale,int(1366*scale),int(768*scale)], size
                if not gpu and scale==1.25:
                    assert run("const c=el('#world'),ctx=c.getContext('2d');ctx.resetTransform();c.dispatchEvent(new Event('contextrestored'));return ctx.getTransform().a")==scale
                frozen()
                assert held==(text('#task'),text('#roundLabel'),text('.lock b'))
        finally:
            cdp.detach()
        info['projectorScales']=[1.25,1.125,1]
        assert run("return [...document.querySelectorAll('[data-answer]')].every(e=>e.disabled)")
        key('1');key('ArrowRight');assert not text('#feedback') and '停表' in text('#deskLive')
        touch('#deskAdd');assert '17 秒' in text('#roundLabel')
        key('Enter');assert '请选择' in text('.lock b') and not at('[data-answer]').is_disabled()
        touch('#deskDiscuss');key('t');hit('[data-order=conceal]');hit(GOLD)
        assert '演练席1' in text('.lock b') and '演练席2' in text('#nextName')
        key('t');hit('[data-order=conceal]');hit(GOLD);hidden_names();frozen();shot('discussion')
        question=text('#task');payload=back_up();snap=json.loads(payload)
        assert snap['discussing'] and snap['state']=='question' and not snap['actions']
        assert snap['sizes']==[6,5] and 16 < snap['current']['left'] <= 17
        p.close();p=new();restore(payload);assert '讨论中' in text('#body');hit(GOLD);frozen()
        assert text('#task')==question;hidden_names()
        key('b');run('twoAnswers(false);advance(3,50)');assert at('#challenge.reveal').is_visible()
        touch('#deskDiscuss');assert '讲解中' in text('#roundLabel');frozen();shot('reading')
        payload=back_up();saved=json.loads(payload)
        assert saved['discussing'] and saved['state']=='reveal' and saved['actions'][0]['result']=='wrong'
        p.close();p=new();restore(payload);hit(GOLD);frozen();assert '正解' in text('#feedback')
        touch('#deskRepair');run('twoAnswers(true)');assert '补答成功' in text('#feedback')
        run('advance(27)');assert text('#turnName')=='第2组 · 1号' and text('#nextName')=='第1组 · 2号'
        key('Enter');run('advance(5,100)');assert '第2组 · 1号' in text('.lock b')
        run('advance(1,3100)');assert '暂停' in text('#title');hit(GOLD)
        run('advance(2,100);twoAnswers(false);advance(26)');assert text('#turnName')=='第1组 · 2号'
        key('Enter');run('advance(121,100)');assert '超时' in text('.lock b')
        hit('#deskPause');hit('#endClass');hit(GOLD);shot('outcome');hidden_names()
        assert not p.locator('#briefTurn,#onDeck').count() and not text('#lessonReader')
        assert '提前' in text('#title') and '2 / 11' in text('#body')
        touch('#projectMissed');assert text('#boardIndex')=='第 1 / 3 题'
        assert not p.locator('.boardFeedback,.boardRight,.boardOption strong').count()
        question=text('#boardCard h3')
        touch('[data-vote="0"]');assert at('[data-vote="0"]').get_attribute('aria-pressed')=='true'
        key('2');assert '这次选了 2' in text('#boardCue') and p.locator('[data-vote][aria-pressed=true]').count()==1
        assert not p.locator('.boardFeedback,.boardRight,.boardOption strong').count();shot('try-again')
        key('Space');assert p.locator('.boardRight').count()==1 and '刚才选了 2' in text('.boardFeedback')
        key('1');assert '刚才选了 2' in text('.boardFeedback')
        assert '正解' in text('.boardFeedback') and '补答不计入' in text('.boardFeedback');hidden_names()
        shot('board');key('ArrowRight');assert text('#boardCard h3')!=question and not p.locator('.boardFeedback').count()
        key('ArrowLeft');assert text('#boardCard h3')==question;key('Enter');assert p.locator('.boardFeedback').count()==1
        key('Escape');hit(GOLD);shot('summary');touch('#pendingFirst')
        assert at('#onlyPending').is_checked() and p.locator('#rollCall tbody tr').count()==9
        data=download('#lessonScore').decode('utf-8-sig');lines=list(csv.reader(io.StringIO(data)))
        assert lines[2][:5]==['12','3','0','0%','1'] and '不计分补答' in data,lines[2]
        hit('#reviewBoard');hit(GOLD);hidden_names();hit('#modalActions button');assert not at('#realNames').is_checked()
        assert data==download('#lessonScore').decode('utf-8-sig')
        hit('#realNames');hit('[data-report=items]');assert p.locator('[data-project]').count()==3
        touch('.itemRow:nth-of-type(2) summary');touch('[data-project="1"]')
        assert text('#boardIndex')=='第 2 / 3 题' and not p.locator('[data-vote][aria-pressed=true]').count();hidden_names()
        at('[data-vote="0"]').focus();key('Enter');assert '这次选了 1' in text('#boardCue')
        key('1');assert not p.locator('[data-vote][aria-pressed=true]').count()
        key('Numpad2');key('Space');assert '刚才选了 2' in text('.boardFeedback');key('Space');assert '这次不计分' in text('#boardCue')
        key('Escape');assert p.locator('.itemRow[open]').count()==1 and at('[data-project="1"]').is_visible()
        assert not at('#realNames').is_checked() and data==download('#lessonScore').decode('utf-8-sig');hidden_names()
        print('PASS',channel,info['graphics'],'direct pick and retry via keyboard and touchscreen, no new records, names reset',flush=True)
        hit(SECOND);hit('#clearLesson');hit(GOLD);assert not p.locator('#lastLesson').count()
        assert '演练席' not in run('return JSON.stringify(localStorage)')
        assert not p.locator('#briefTurn,#onDeck').count()
        info['rollover']=dict(roster=11,participants=2,unsubmitted=9,graded=3,practice=1,timeout=1)
        print('PASS',channel,info['graphics'],'whole-round budgets, stopped clocks, restored discussion and reveal, anonymous projection and unchanged CSV',flush=True)
        # A first flight shorter than a frame must not spend the rest of that frame on the answer.
        p.reload();run('advance(3)');hit('#teacherBtn');hit('#deskTiming')
        at('#pace-first').fill('0.01');key('Enter');hit(GOLD)
        run("ui('#modalActions .gold');advance(1,100)")
        assert at('#challenge').is_visible() and '12 秒' in text('#roundLabel')
        run("ui('#deskPause');ui('#backupLesson')")
        early = json.loads(download(GOLD))
        assert early['current']['spent']==0 and early['current']['left']==12 and abs(early['clock']-.01)<1e-9,early['current']
        info['firstFrame']=dict(frameMs=100,flight=early['clock'],answer=early['current']['left'])
        print('PASS',channel,info['graphics'],'100 ms frame, 10 ms flight, full answer duration on first visible frame',flush=True)
        p.reload();run('advance(3)');hit('#teacherBtn')
        # One long item, two graded attempts, user text that must never turn into markup.
        prompts='题'*111+' <q> & 甲'
        explanation='解'*488+' <b>注释</b>'
        choices=['A'*48,'B'*48,'C'*48,'D'*48]
        fields=['题目','正确答案','干扰项1','干扰项2','干扰项3','解析']
        raw=('\ufeff'+','.join(fields)+'\n'+','.join([prompts,*choices,explanation])).encode()
        hit('#lessonRoster');at('#deskCount').select_option('2');hit(GOLD)
        hit('#lessonBank');at('#courseFile').set_input_files(dict(name='long.csv',mimeType='text/csv',buffer=raw))
        p.wait_for_function("el('#coursePreview').textContent.includes('可用 1 题')",polling=35)
        hit(GOLD);hit(GOLD)
        for value in choices[1:3]:
            hit('#deskAdvance')
            j=p.locator('.lock button span').all_text_contents().index(value)
            hit(f'[data-answer="{j}"]');run('advance(27,100)')
        assert '任务' in text('#title');hit('#projectMissed')
        assert text('#boardCard h3')==prompts and text('#boardIndex')=='第 1 / 1 题'
        assert at('#boardBack').is_disabled() and at(SECOND).is_disabled()
        assert not p.locator('#boardCard q,.boardFeedback').count()
        for w,h in [(1366,768),(1024,600),(768,1024),(390,844),(320,568),(568,320)]:
            measure(w,h);touch(GOLD)
            assert explanation in text('.boardFeedback') and not p.locator('.boardFeedback p b').count()
            assert p.locator('.boardOption').count()==4 and p.locator('.boardRight').count()==1
            assert sorted(p.locator('.boardOption strong').all_text_contents())==sorted(['✓ 0 次','1 次','1 次','0 次'])
            assert '0 / 2' in text('.boardFeedback') and '超时 0 次' in text('.boardFeedback')
            assert run("return el('#body').scrollTop>0 && el('.boardFeedback').getBoundingClientRect().top<el('#body').getBoundingClientRect().bottom"),(w,h)
            shot(f'long-{w}');touch(GOLD);assert not p.locator('.boardFeedback').count() and run("return el('#body').scrollTop===0")
        measure(1366,768);key('Escape');hit('#modalActions button')
        hit('#launchBtn');run('advance(48,16.667)');key('Escape');hit(SECOND)
        assert ' FPS' in text('#frameRate'), text('#frameRate')
        at('#rendererChoice').select_option('2d' if gpu else '3d');run('advance(2,16)')
        assert '继续飞行' in text('#frameRate');assert run("return !!el('#world').getContext('webgl2')")!=gpu
        measure(1024,768);assert '1024 × 768' in text('#frameRate')
        assert not errors,errors
        assert digest==hashlib.sha256(FILE.read_bytes()).hexdigest()
        info['errors']=errors;info['screenWidths']=[1366,1024,768,390,320,568]
        (evidence/'verified.json').write_text(json.dumps(info,indent=2,ensure_ascii=False),'utf8')
        print('PASS',channel,info['graphics'],'long prompt, combined choices, escaped text, six projector sizes, frame sample and display reset',flush=True)
    except Exception:
        print('FAIL',channel,info['graphics'],errors,text('body')[-520:],flush=True)
        p.screenshot(path=evidence/'failed.jpg',quality=92,animations='disabled')
        raise
    finally:
        p.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        for channel in (['msedge','chrome'] if '--chrome' in sys.argv else ['msedge']):
            browser = pw.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
            try:
                check(browser, '--gpu' in sys.argv, channel)
            finally:
                browser.close()
