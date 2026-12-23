"""Move a paused lesson between clean offline Edge contexts, including one WebGL loss."""
import json,sys,io,csv
from pathlib import Path
from preview import sync_playwright,url,out
from ui_clock import clock,answers

def check(browser,gpu):
    errors=[]
    def new():
        page=browser.new_page(offline=True,accept_downloads=True,viewport={'width':1280,'height':720},has_touch=True)
        page.set_default_timeout(9000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append(r.url[:48]) if r.url.startswith(('http:','https:')) else None)
        page.add_init_script(clock+';window.correct='+json.dumps(answers));page.goto(url);page.evaluate('advance(2)');return page
    def action(js):return p.evaluate('()=>{'+js+'}')
    def hit(selector):action('ui('+json.dumps(selector)+');advance(1,26)')
    def read(sel):return p.locator(sel).inner_text()
    def download(sel):
        with p.expect_download() as down:hit(sel)
        return Path(down.value.path()).read_bytes()
    def upload(buf):p.locator('#readPlan').set_input_files(dict(name='lesson.json',buffer=buf,mimeType='application/json'))
    def wait(code):p.wait_for_function(code,polling=40)
    def backup(keep=False):
        hit('#deskPause');hit('#backupLesson')
        if keep:hit('#backupNames')
        raw=download(gold);hit('#closeBtn');hit('#closeBtn');return raw
    def restore(raw,private=False):
        nonlocal p
        p.close();p=new();hit('#teacherBtn');hit('#modalActions button:nth-child(2)');upload(raw)
        wait("!el('#applyPlan').disabled");assert ('含组名' if private else '匿名编号') in read('#planFields')
        hit('#applyPlan');assert '课堂已暂停' in read('#title');action('advance(28)');hit(gold)
    p=new();gold='#modalActions .gold'
    try:
        assert action("return !!el('#world').getContext('webgl2')")==gpu
        hit('#teacherBtn');hit('[data-template=raid]');hit('[data-rule=lecture]');hit('#lessonRoster')
        p.locator('#deskCount').select_option('2');p.locator('#deskPaste').fill('测试同学甲\t101\n测试同学乙\t202\n测试同学丙\t303\n测试同学丁\t404');hit('#deskShuffle');p.locator('#groupNames').fill('测试甲组,测试乙组');hit(gold)
        hit(gold);action('challengeNow();advance(11);twoAnswers(true);');q=read('#task');locked=read('.lock b');raw=backup();named=backup(True)
        assert '测试' not in raw.decode() and '测试同学甲' in named.decode() and '测试甲组' in named.decode()
        restore(named,True);assert read('#task')==q and read('.lock b')==locked and '锁定' in locked
        hit('#deskAdvance');assert '正解' in read('#feedback');hp=read('#matchRound');shown=backup(True)
        restore(shown,True);assert '正解' in read('#feedback') and read('#matchRound')==hp
        hit('#deskAdvance');action('challengeNow();advance(15);');q2=read('#task');left=read('#roundLabel');snapshot=backup(True)
        restore(snapshot,True);assert read('#task')==q2 and read('#roundLabel')==left and '第2组' in read('.lock b')
        action('twoAnswers(false);ui("#deskAdvance");ui("#deskRepair");advance(11)');practice=backup(True);restore(practice,True)
        assert '补答' in read('#deskLive') and read('#task')==q2;action('twoAnswers(true);ui("#deskAdvance");ui("#deskAdvance")')
        over=backup(True);restore(over,True);assert p.locator('#challenge').is_hidden();action('challengeNow()')
        if gpu:
            question=read('#task');action("el('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
            wait("!el('#modal').hidden");assert '课堂已暂停' in read('#title') and action("return !!el('#world').getContext('2d')")
            hit(gold);assert read('#task')==question
        for _ in range(2):action('challengeNow();twoAnswers(true);ui("#deskAdvance");ui("#deskAdvance");advance()')
        assert '3 / 4' in read('#body');hit(gold);assert '75%' in read('#body') and '测试' not in read('#body')
        hit('#realNames');data=download('#lessonScore').decode('utf-8-sig');assert '测试同学甲' in data and '不计分补答' in data and '测试甲组' in data
        assert list(csv.reader(io.StringIO(data)))[2][:4]==['4','4','3','75%']
        assert action("return !localStorage.getItem('nova.sunchase4.pilotBook') && !JSON.stringify(localStorage).includes('测试')")
        restore(raw);assert read('#task')==q and '锁定' in read('.lock b');action('ui("#deskAdvance");ui("#deskAdvance");challengeNow()');assert read('#task')==q2
        hit('#deskPause');hit('#endClass');hit(gold);hit(gold);assert '中途结束 1 题' in read('#body')
        hit('#realNames');assert '测试' not in download('#lessonScore').decode();hit('#modalActions button:nth-child(2)');hit('#modalActions button:nth-child(2)')
        bad=json.loads(raw);bad['current']['left']=777;upload(json.dumps(bad).encode());wait("el('#deskError').innerText.length>0")
        assert p.locator('#applyPlan').is_hidden();upload(raw);wait("!el('#applyPlan').disabled");assert '匿名' in read('#planFields')
        assert not errors,errors;print('PASS context migration, paused lock, reveal, countdown, practice, transition, damaged file retry, isolated progress; WebGL loss:',gpu,flush=True)
    except Exception:
        print(errors,read('body')[-520:]);p.screenshot(path=out/'checkpoint-error.jpg',quality=92);raise
    finally:p.close()

if __name__=='__main__':
    gpu='--gpu' in sys.argv
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
        try:check(b,gpu)
        finally:b.close()
