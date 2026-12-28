"""Exercise teacher, student and file flows with an offline Edge tab. Uses only synthetic fixtures."""
import csv,io,json,sys
from pathlib import Path
from preview import sync_playwright,url,out
from ui_clock import clock,answers

def exercise(b, gpu):
    errors=[]; net=[]
    def tab():
        page=b.new_page(offline=True,has_touch=True,accept_downloads=True,viewport=dict(width=1280,height=720))
        page.set_default_timeout(8500)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda req:net.append(req.url[:50]) if req.url.startswith(('http:','https:')) else None)
        page.add_init_script(clock+';window.correct='+json.dumps(answers))
        page.goto(url);page.evaluate('advance(3)');page.evaluate('document.fonts.ready')
        return page
    p=tab()
    def run(s):return p.evaluate('()=>{'+s+'}')
    def select(sel):run('ui('+json.dumps(sel)+');advance()')
    def read(sel):return p.locator(sel).inner_text()
    def change(sel,val):p.locator(sel).fill(str(val))
    def file(sel,name,raw):p.locator(sel).set_input_files(dict(name=name,mimeType='application/octet-stream',buffer=raw))
    def download(sel):
        with p.expect_download() as d:select(sel)
        return Path(d.value.path()).read_bytes()
    def tick(n=2):run('advance('+str(n)+')')
    def snap(name):p.screenshot(path=out/('academy-'+name+('-gpu' if gpu else '')+'.jpg'),quality=90,animations='disabled')
    def first(sel):return p.locator(sel).first
    confirm='#modalActions .gold'
    def closed():return p.locator('#modal').is_hidden()
    def bulk(s):return run('return JSON.stringify(localStorage)+JSON.stringify(sessionStorage)').find(s)<0
    try:
        if gpu:assert run("return !!el('#world').getContext('webgl2')")
        else:assert run("return !!el('#world').getContext('2d')")
        initial_nodes=run("return el('#battle').childNodes.length")
        # Bootstrap a class without importing any names.
        select('#teacherBtn');assert run("return typeof XLSX==='undefined'")
        select('[data-template=warm]');select(confirm);run('challengeNow();');assert '第1组' in read('.lock b')
        start=read('#roundLabel');select('#deskPause');tick(20);assert read('#roundLabel')==start
        select('[data-order=plus]');assert '17' in read('#roundLabel');select('#deskPause');select('[data-order=minus]')
        assert '12' in read('#roundLabel');select('#deskPause');select('[data-order=reissue]');assert '1 / 4' in read('#matchRound')
        select('#deskPause');select('[data-order=skip]');run('challengeNow()');assert '第2组' in read('.lock b')
        select('#deskPause');select('[data-order=reveal]');assert '展示' in read('#feedback')
        run('challengeNow();twoAnswers(true);challengeNow();twoAnswers(false);until(()=>!el("#modal").hidden)')
        assert '1 / 2' in read('#body');select(confirm);assert '50%' in read('#body');select('#modalActions button:nth-child(2)')
        assert run("return el('#battle').childNodes.length")==initial_nodes
        print('PASS default class, time, skip, demonstration and correct total',flush=True)
        select('#newLesson');select('[data-template=teach]');select('#lessonRoster')
        p.locator('#deskCount').select_option('2');change('#deskPaste','甲同学\t001\n乙同学\t002\n丙同学\t003\n丁同学\t004\n丁同学\t004\n\n异常\u202e姓名')
        select('#deskShuffle');assert '重复 1' in read('#rosterStats') and '4 人' in read('#rosterStats') and '异常 1' in read('#rosterStats')
        change('#groupNames','第一班,第一班');select(confirm);assert '不能重复' in read('#deskError');change('#groupNames','极光临时,风暴临时');select(confirm)
        assert '4 人' in read('#lessonRoster');select('#lessonBank')
        file('#courseFile','invalid.csv',b'Bad');p.wait_for_function("el('#coursePreview').textContent.includes('可用 0')",polling=40)
        rows=[['题目','正确答案','干扰项1','干扰项2','干扰项3','解析'],['假设小明有 <b>三颗星星</b>','3','2','4','6','私有解析'],['如果 8 - 9 = ?','-1','2','3','-2','负数相减']]
        raw=('\ufeff'+'\r\n'.join(','.join(row) for row in rows)).encode()
        file('#courseFile','复习.csv',raw);p.wait_for_function("el('#coursePreview').textContent.includes('可用 2')",polling=40)
        assert p.locator('#coursePreview p b').count()==0;select('#useOnce');select('#modalActions button:nth-child(2)')
        public=download('#packPlan');assert json.loads(public)['needsBank'];assert all(x not in public.decode() for x in ['临时','同学','星星'])
        select('#packRoster');select('#packRows');private=download('#packPlan');assert '甲同学' in private.decode() and '私有解析' in private.decode() and '001' not in str(json.loads(private)['groups'])
        change('#planName','试课');select('#stash');select('#newLesson');select('#modalActions button:nth-child(2)');select('[data-open-plan="0"]')
        assert '4 人' in read('#lessonRoster') and '2 题' in read('#lessonBank')
        select(confirm);run('challengeNow();');first_question=read('#task');first_order=p.locator('.lock button span').all_text_contents()
        assert '同学' not in read('#battle') and '临时' not in read('#battle') and '号' in read('.lock b')
        def submit(correct):
            q=read('#task');a=next(r[1] for r in rows[1:] if r[0]==q);options=p.locator('.lock button span').all_text_contents()
            side=next(i for i,t in enumerate(options) if (t==a)==correct);run(f'tap("Digit{side+1}");advance()')
        submit(False);tick(35);assert p.locator('.lock .yes').count()==0 and '锁定' in read('.lock b')
        run('tap("Enter");advance()');assert '正解' in read('#feedback');select('#deskPause');select('[data-order=reissue]');submit(True);select('#deskAdvance');assert '不计分' in read('#feedback')
        for i in range(3):select('#deskAdvance');run('challengeNow()');submit(True);select('#deskAdvance')
        select('#deskAdvance');assert '3 / 4' in read('#body') and '同学' not in read('#body');snap('honors')
        select('#studentView');p.locator('#seatView').select_option('0-0');assert '我的选择' in read('#mySteps');select('#closeBtn')
        select(confirm);assert '75%' in read('#body');select('[data-report=people]');assert '同学' not in read('#body')
        anonymous=download('#lessonScore').decode('utf-8-sig');assert '同学' not in anonymous and '临时' not in anonymous and '不计分补答' in anonymous
        select('#realNames');assert '甲同学' in read('#body');named=download('#lessonScore').decode('utf-8-sig');assert '甲同学' in named and '极光临时' in named
        assert list(csv.reader(io.StringIO(named)))[2][:4]==['4','4','3','75%'];select('[data-report=timeline]');select('#nextStep');assert '补答' in read('#playback')
        select('[data-report=items]');assert '误选' in read('#body');assert len(list(csv.reader(io.StringIO(download('#lessonMissed').decode('utf-8-sig')))))==2
        select(confirm);review=download('#modalActions button:nth-child(2)');assert '同学' not in review.decode() and len(json.loads(review)['previous'])==1
        select('#closeBtn');select('#sameLesson');run('challengeNow()');assert first_question==read('#task') and first_order==p.locator('.lock button span').all_text_contents()
        select('#deskPause');select('[data-order=conceal]');select(confirm);assert '同学' in read('.lock b')
        select('#deskPause');select('#endClass');select(confirm);assert '提前' in read('#title')
        assert all(word not in p.locator('body').text_content() for word in ['甲同学','乙同学','丙同学','丁同学','极光临时','风暴临时'])
        assert p.locator('[aria-label*=同学]').count()==0;select('#modalActions button:nth-child(2)')
        select('#clearLesson');select(confirm);assert p.locator('#lastLesson').count()==0 and p.locator('#hallNames').count()==0
        select('#modalActions button:nth-child(2)');assert p.locator('[data-open-plan]').count()==0;assert all(bulk(t) for t in ['同学','临时','私有解析','试课','星星'])
        print('PASS attendance, actual CSV and JSON, anonymous projection, reveal hold, recovery, same order, clear',flush=True)
        p.close();p=tab();select('#teacherBtn');select('#modalActions button:nth-child(2)');file('#readPlan','bad.json',b'{}');p.wait_for_function("el('#deskError').innerText.length>0",polling=40)
        file('#readPlan','review.json',review);p.wait_for_function("!el('#applyPlan').disabled",polling=40);assert '上次错题' in read('#planFields');select('#applyPlan');select(confirm);run('challengeNow()')
        assert read('#task')==first_question;submit(True);select('#deskAdvance');assert '上次正确率' in read('#feedback')
        run('tap("KeyT")');select('#liveComfort');select('#contrast');select('#shake');select(confirm);assert '课堂已暂停' in read('#title');select(confirm);assert closed()
        p.reload();tick();assert run("return el('#app').classList.contains('highContrast')");select('#teacherBtn');assert '96 题' in read('#lessonBank') and '甲同学' not in read('body')
        assert not errors+net,(errors,net);print('PASS clean browser context review lesson, comfort, reload, no HTTP, gpu=',gpu,flush=True)
        select('#closeBtn');run("begin('raid');")
        change('#roster','同一,同一');select('#goTeacher');assert '不能重复' in read('#setupError')
        change('#roster','初一组,初二组');p.locator('#rounds').select_option('2');select('#goTeacher')
        assert '2 组' in read('#lessonRoster') and '协作攻坚' in read('.flightCard')
        select('#lessonRoster');change('#deskPaste','一号\n二号\n三号\n四号');select('#deskOrder')
        seats=list(csv.reader(io.StringIO(download('#seatDownload').decode('utf-8-sig'))))
        assert [row[3] for row in seats[1:]]==['一号','三号','二号','四号'];select(confirm)
        select('#modalActions button:nth-child(2)');change('#planName','样例档案');select('#stash');select('#newLesson');select('#lessonBank')
        select('[data-subject="1"]');select(confirm);select('#lessonRoster');p.locator('#borrowRoster').select_option('0');select(confirm)
        assert '4 人' in read('#lessonRoster') and '24 题' in read('#lessonBank');select(confirm);run('challengeNow();advance(1,1500)')
        assert '11 秒' in read('#roundLabel');run('advance(1,3100)');assert '已暂停' in read('#title');select(confirm)
        select('#deskPause');select('#endClass');select(confirm);select('#modalActions button:nth-child(2)');select('#clearLesson');select(confirm)
        assert '一号' not in p.locator('body').text_content() and bulk('初一组') and bulk('样例档案')
        assert run("return el('#battle').childNodes.length")==initial_nodes
        print('PASS no detached control or whitespace left on the battle screen after a class',flush=True)
        # A built-in bank with no roster can still contain unsaved work.
        select('[data-template=teach]');change('[data-rule=delay]',37);select('#planManual')
        for replace in (False,True):
            select('#closeBtn');run("begin('relay')");select('#goTeacher')
            assert p.locator('#modal').get_attribute('data-screen')=='handover'
            select(confirm if replace else '#modalActions button:first-child')
            if not replace:
                assert p.locator('[data-rule=delay]').input_value()=='37' and p.locator('#planManual').is_checked()
                assert p.locator('[data-template=teach]').get_attribute('aria-pressed')=='true'
            else:
                assert p.locator('[data-template=race]').get_attribute('aria-pressed')=='true'
        select('#newLesson');select('#closeBtn');run("begin('relay')");select('#goTeacher')
        assert p.locator('#modal').get_attribute('data-screen')=='briefing'
        print('PASS unsaved lesson handover, cancel, replace and clean new lesson',flush=True)
        assert not errors+net,(errors,net)
        print('PASS legacy setup, ordered roster, CSV seats, borrowing, slow clock, freeze and clearing',flush=True)
    except Exception:
        print(errors,read('body')[-500:],flush=True);snap('error');raise
    finally:p.close()

if __name__=='__main__':
    gpu='--gpu' in sys.argv
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
        try:exercise(browser,gpu)
        finally:browser.close()
