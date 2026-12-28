"""Offline UI checks for personal timers, lesson settings, manual release and frozen frames."""
from pathlib import Path
import json,sys
from preview import sync_playwright,url
from ui_clock import clock,answers

probe=r'''(()=>{
  localStorage.setItem('nova.sunchase4.delay','20');
  let draws=0;
  for(const [proto,name] of [[CanvasRenderingContext2D.prototype,'clearRect'],[WebGL2RenderingContext.prototype,'clear']]){
    const f=proto[name];proto[name]=function(...args){if(this.canvas.id==='world')draws++;return f.apply(this,args)};
  }
  window.frameCount=()=>draws;
})()'''

def check(browser,gpu):
    errors=[]
    def new():
        page=browser.new_page(offline=True,accept_downloads=True,viewport={'width':1366,'height':768},has_touch=True)
        page.set_default_timeout(8000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append(r.url[:50]) if r.url.startswith(('http:','https:')) else None)
        page.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' or '3D 初始化失败' in m.text else None)
        page.add_init_script(clock.replace('sound:false','sound:false,light:'+json.dumps(not gpu))+';window.correct='+json.dumps(answers)+';'+probe)
        page.goto(url);page.evaluate('advance(3)');return page
    def run(js):return p.evaluate('()=>{'+js+'}')
    def hit(sel):run('ui('+json.dumps(sel)+');advance(1,16)')
    def read(sel):return p.locator(sel).inner_text()
    def field(sel):return p.locator(sel).input_value()
    def fill(sel,value):p.locator(sel).fill(str(value))
    def down(sel):
        with p.expect_download() as download:hit(sel)
        return Path(download.value.path()).read_bytes()
    def stable():
        n=run('advance(4,50);return frameCount()');after=run('advance(90,100);return frameCount()')
        assert after==n,(n,after)
    def choose(scope): hit('[data-pace='+scope+']')
    def timing(first,gap,delay,reveal=None):
        for key,value in [('first',first),('gap',gap),('delay',delay),('reveal',reveal)]:
            if value is not None: fill('#pace-'+key,value)
    def values(first,gap,delay,reveal=None):
        for key,value in [('first',first),('gap',gap),('delay',delay),('reveal',reveal)]:
            if value is not None:assert float(field('#pace-'+key))==value,(key,value,field('#pace-'+key))
    gold='#modalActions .gold';second='#modalActions button:nth-child(2)';p=new()
    try:
        assert run("return !!el('#world').getContext('webgl2')")==gpu
        hit('#comfortBtn');assert '游戏设置' in read('#title');values(3.25,5.23,20)
        timing(1.5,2,33);fill('#pace-gap',61);assert '60' in read('#paceError');p.locator('#pace-gap').blur();values(1.5,2,33)
        fill('#pace-delay','4');assert '5 至 120' in read('#paceError');choose('pair');values(3.6,5.55,20,1.9);timing(.9,1.5,14,1.5)
        choose('team');values(3.6,2.35,20,2.45);timing(1,2,15,3)
        choose('lesson');values(3.6,2.35,12,2.45);timing(1.5,3,31,4);hit('#paceManual');hit('#paceLecture');hit('#defaultPace');assert '已记住' in read('#paceError')
        assert set(run("return Object.keys(JSON.parse(localStorage.getItem('nova.sunchase4.timings')).lesson)"))=={'first','gap','delay','reveal','useDefault','manual','lecture','original'}
        hit(gold);p.reload();run('advance(3)');hit('#bankBtn');hit('#bankOptions summary');assert field('#delay')=='33';hit('#timerMore');values(1.5,2,33);hit(gold);hit('#closeBtn')
        hit('#launchBtn');run("advance(13,100)");assert p.locator('#prompt').is_hidden();run('advance(3,100)');assert p.locator('#prompt').is_visible();assert '33 秒' in read('#topic')
        run('tap("Escape")');assert '暂停' in read('#title');hit(second);assert p.locator('#paceEditor').count()==0
        p.locator('#rendererChoice').select_option('2d' if gpu else '3d');run('advance(3)');assert run("return !!el('#world').getContext('webgl2')")!=gpu
        p.locator('#rendererChoice').select_option('3d' if gpu else '2d');run('advance(3)');assert run("return !!el('#world').getContext('webgl2')")==gpu
        if gpu:
            p.locator('#quality').select_option('high');assert run("return JSON.parse(localStorage.getItem('nova.sunchase4.quality'))")== 'high'
        hit(gold);assert '暂停' in read('#title');hit(gold);assert '33 秒' in read('#topic');hit('#left');run('advance(18,100)');assert p.locator('#prompt').is_hidden();run('advance(3,100)');assert '2 / 6' in read('#topic')
        run('finishNow();homeNow();advance(3)');hit('#moreBtn');hit('[data-mode=coop]');assert field('#delay')=='14';p.locator('#rounds').select_option('8');hit('#timerMore');values(.9,1.5,14,1.5);hit(gold);assert field('#rounds')=='8'
        hit(gold);run('advance(8,100)');assert p.locator('#challenge').is_hidden();run('advance(2,100)');assert '14 秒' in read('#roundLabel');run('twoAnswers(true);advance(12,100)');assert p.locator('#challenge.reveal').count()==1
        run('advance(4,100)');assert p.locator('#challenge').is_hidden();run('advance(14,100)');assert p.locator('#challenge:not([hidden])').count()==1
        run('finishNow();homeNow();advance(3)');hit('#moreBtn');hit('[data-mode=relay]');fill('#roster','甲队,乙队');hit('#timerMore');values(1,2,15,3);hit(gold);assert field('#roster')=='甲队,乙队'
        hit('#goTeacher');assert field('[data-rule=delay]')=='15';hit('#deskTiming');values(1,2,15,3);assert not p.locator('#paceManual').is_checked();hit(gold)
        hit('#newLesson');assert field('[data-rule=delay]')=='31';assert '老师发题' in read('#timingLabel');hit('#deskTiming');values(1.5,3,31,4);assert p.locator('#paceManual').is_checked() and p.locator('#paceLecture').is_checked();hit(gold)
        assert '3分' in read('#planPreview');hit(second);data=json.loads(down('#packPlan'));assert data['plan']['timing']==dict(first=1.5,gap=3,reveal=4,manual=True);hit('#closeBtn');hit(gold)
        run('advance(19,100)');assert '已停表' in read('#deskLive');assert p.locator('#challenge').is_hidden();stable()
        assert '立即出题' in read('#deskAdvance');p.keyboard.press('Enter');run('advance(3,20)');assert '31 秒' in read('#roundLabel');assert '第1组' in read('.lock b');run('twoAnswers(true)');stable();assert '锁定' in read('.lock b') and '正解' not in read('#lessonReader')
        hit('#deskAdvance');assert '正解' in read('#feedback');stable();p.keyboard.press('Space');run('advance(4,50)');assert p.locator('#challenge').is_hidden();assert '立即出题' in read('#deskAdvance')
        hit('#deskAdvance');assert '第2组' in read('.lock b');run('twoAnswers(false)');hit('#deskAdvance');hit('#deskAdvance');run('advance(39,100)');stable();assert '已停表' in read('#deskLive')
        hit('#deskPause');hit('#backupLesson');raw=down(gold);checkpoint=json.loads(raw);assert checkpoint['manual'] and checkpoint['current']['wait']==0 and checkpoint['turn']==2
        p.reload();run('advance(3)');hit('#comfortBtn');choose('lesson');values(1.5,3,31,4)
        hit('#clearDefaultPace');assert '已取消' in read('#paceError') and p.locator('#clearDefaultPace').is_hidden()
        values(1.5,3,31,4);hit(gold);hit('#teacherBtn');hit('#newLesson');hit('#deskTiming');values(3.6,2.35,12,2.45)
        p.close();p=new();hit('#teacherBtn');hit(second);p.locator('#readPlan').set_input_files(dict(name='progress.json',mimeType='application/json',buffer=raw));p.wait_for_function("!el('#applyPlan').disabled",polling=30);hit('#applyPlan');assert '等老师发题' in read('#body');hit(gold);stable()
        hit('#deskPause');hit('[data-order=ask]');assert '第3组' in read('.lock b');run('twoAnswers(true)');hit('#deskAdvance');hit('#deskAdvance');hit('#deskPause');hit('[data-order=manual]');assert '关' in read('[data-order=manual]');hit(gold);run('advance(33,100)');assert '第4组' in read('.lock b');run('twoAnswers(true)');hit('#deskAdvance');hit('#deskAdvance');assert '任务' in read('#title') or '再接再厉' in read('#title')
        p.reload();run('advance(3)');hit('#teacherBtn');hit('#deskTiming');values(3.6,2.35,12,2.45)
        hit('#paceFast');hit('#paceManual');assert '停表等老师' in read('#paceReadout');hit(gold);hit(gold)
        run('advance(2,100)');assert '已停表' in read('#deskLive');p.wait_for_timeout(240);stable()
        for i in range(4):
            assert p.locator('#challenge').is_hidden();hit('#deskAdvance');assert '第'+str(i+1)+'组' in read('.lock b')
            run('twoAnswers(true);advance(26)')
            if i<3:assert '已停表' in read('#deskLive');stable()
        assert '任务' in read('#title')
        p.reload();run('advance(3)');hit('#comfortBtn');choose('lesson');values(3.6,2.35,12,2.45)
        assert not p.locator('#paceManual').is_checked() and not p.locator('#paceLecture').is_checked()
        assert not errors,errors
        print('PASS', 'WebGL' if gpu else 'Canvas', 'mode-specific settings, old timers, inputs, reloading, paused display switch, real manual controls, frozen draws, saved lessons and resume',flush=True)
    finally:
        if errors:print('Page errors',errors,flush=True)
        p.close()

def mobile(browser):
    errors=[]
    page=browser.new_page(offline=True,has_touch=True,reduced_motion='reduce')
    page.set_default_timeout(5000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url[:50]) if r.url.startswith(('http:','https:')) else None)
    page.add_init_script("localStorage.setItem('nova.sunchase4.light','true');localStorage.setItem('nova.sunchase4.sound','false')")
    page.goto(url);page.evaluate('()=>document.fonts.ready')
    def touch(sel):page.locator(sel).tap()
    def check_layout():
        return page.evaluate("""() => ['panel','body','modalActions','paceEditor'].every(id=>{
          const e=document.getElementById(id);return e.scrollWidth<=e.clientWidth+1;})""")
    try:
        for w,h in [(320,568),(390,844),(568,320),(768,600),(800,600),(880,620),(881,650),(1024,768),(1366,768)]:
            page.set_viewport_size(dict(width=w,height=h))
            touch('#comfortBtn');touch('[data-pace=lesson]');assert check_layout(),w
            if w<=880:
                touch('#jumpAV');assert page.evaluate("document.activeElement.id==='rendererChoice' && document.getElementById('body').scrollTop>0"),w
                assert page.locator('#rendererChoice').is_visible();touch('#jumpTiming')
                assert page.evaluate("document.activeElement.dataset.pace==='lesson' && document.getElementById('body').scrollTop===0"),w
            else:assert page.locator('#jumpAV').is_hidden()
            touch('#paceManual');touch('#paceLecture');assert check_layout(),w
            touch('#modalActions .gold');touch('#extraMenu summary');touch('#teacherBtn');touch('#deskTiming');assert check_layout(),w
            touch('#closeBtn');touch('#closeBtn')
        assert not errors,errors
        print('PASS settings and classroom shortcuts by touch in nine viewport sizes, 320–1366 px',flush=True)
    finally:page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        for channel in (['msedge','chrome'] if '--chrome' in sys.argv else ['msedge']):
            b=pw.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
            try:
                check(b,'--gpu' in sys.argv)
                if '--gpu' not in sys.argv:mobile(b)
            finally:b.close()
