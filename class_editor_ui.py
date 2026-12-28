"""Synthetic class list, backup and privacy checks. Never use a teacher's real profile."""
from bank_editor_ui import sync_playwright,game,out,sheet,json,sys

def run(url,channel):
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=channel,headless=True,args=['--disable-webgl','--mute-audio'])
        p=b.new_page(offline=url.startswith('file:'),viewport={'width':1366,'height':768},accept_downloads=True)
        errors=[]
        p.set_default_timeout(12000)
        p.on('dialog',lambda d:d.accept())
        p.on('pageerror',lambda e:errors.append(str(e)))
        def hit(s):p.locator(s).first.click()
        def fill(s,v):p.locator(s).fill(v)
        def pick(s,v):p.locator(s).select_option(str(v))
        def txt(s):return p.locator(s).inner_text()
        def gold():hit('#modalActions .gold')
        def dl(q,name):
            with p.expect_download() as event:hit(q)
            f=out/(channel+'-'+name)
            event.value.save_as(f)
            return f
        def enter():
            hit('#extraMenu summary');hit('#teacherBtn');hit('#lessonRoster')
        try:
            p.goto(url,wait_until='domcontentloaded',timeout=50000)
            enter()
            pick('#deskCount',2)
            fill('#deskPaste','\n'.join('模拟学员'+str(i) for i in range(8)))
            hit('#deskOrder');fill('#groupNames','春风,星光');fill('#classTitle','一班')
            hit('#classAdjust')
            a='[data-group="0"]'
            c='[data-group="1"]'
            fill(a,'模拟学员1');hit('#classApply')
            assert '重名' in txt('#deskError')
            fill(a,'模拟学员0\n模拟学员2\n改名学员\n新学员')
            p.locator(a).evaluate('e=>{e.focus();e.setSelectionRange(0,10)}')
            hit('#classMove')
            assert '不同' in txt('#deskError')
            pick('#classTarget',1);hit('#classMove')
            assert '模拟学员2' in p.locator(c).input_value()
            hit('#classApply');hit('#classSave')
            assert '已保存' in txt('#classNotice'),txt('#deskError')
            hit('#classNew')
            fill('#deskPaste','甲号\n乙号\n丙号\n丁号');hit('#deskOrder');fill('#classTitle','一班');hit('#classSave')
            assert '同名' in txt('#deskError')
            fill('#classTitle','二班');hit('#classSave')
            assert '4 人' in txt('#rosterStats')
            pick('#classPicker',0)
            assert '改名学员' in txt('#groupPreview') and '8 人' in txt('#rosterStats')
            p.screenshot(path=out/(channel+'-class.jpg'),quality=90)
            for w,h in [(320,568),(390,844),(820,540),(1366,768)]:
                p.set_viewport_size(dict(width=w,height=h))
                over=p.evaluate("""()=>['#body','#panel','#modalActions','.classBar','#classForm'].map(s=>document.querySelector(s)).filter(e=>e.scrollWidth-e.clientWidth>3).map(e=>[e.id||e.className,e.scrollWidth,e.clientWidth])""")
                assert not over,(w,over)
            f=dl('#classExport','classes.json')
            data=json.loads(f.read_text('utf-8'))
            assert len(data['classes'])==2 and [len(g) for g in data['classes'][0]['groups']]==[2,6]
            assert '改名学员' in dl('#seatDownload','roll.csv').read_text('utf-8-sig')
            gold()
            assert '一班' in txt('#lessonRoster') and p.locator('[data-rule="rounds"]').input_value()=='6'
            hit('#lessonBank');p.locator('#courseFile').set_input_files(sheet())
            p.wait_for_function("document.querySelector('#body').textContent.includes('25 题')")
            hit('#courseManage');hit('#libNext');hit('[data-edit="24"]');fill('#libField0','班级课堂题目');gold();gold()
            assert '25 题' in txt('#lessonBank')
            print('PASS create, switch, edit, validate, move, export, teacher bank import + edit',flush=True)
            hit('#lessonBank');hit('#courseManage');hit('#libExport')
            assert not p.locator('#libIncludeClasses').is_checked()
            assert 'classes' not in json.loads(dl('#libJSON','private-off.json').read_text('utf-8'))
            clean=dl('#libHTML','clean.html')
            assert '改名学员' not in clean.read_text('utf-8')
            hit('#libIncludeClasses')
            named=dl('#libHTML','named.html')
            named_json=dl('#libJSON','named.json')
            assert json.loads(named_json.read_text('utf-8'))['classes']==data['classes']
            p.reload(wait_until='domcontentloaded');enter()
            assert '二班' in txt('#classPicker') and '改名学员' not in txt('#groupPreview')
            pick('#classPicker',1);hit('#classRemove');assert '二班' not in txt('#classPicker')
            p.locator('#classFile').set_input_files(str(named_json))
            p.wait_for_function("document.querySelector('#classNotice').textContent.includes('已追加')")
            assert '一班 (2)' in txt('#classPicker')
            hit('#closeBtn');hit('#clearLesson');gold();hit('#lessonRoster')
            assert '二班' in txt('#classPicker') and '改名学员' not in txt('#groupPreview')
            print('PASS optional roster, default redaction, import append, duplicate title, clear, reload',flush=True)
            p.context.set_offline(True)
            p.goto(named.as_uri());enter()
            assert '二班' in txt('#classPicker')
            pick('#classPicker',0);assert '新学员' in txt('#groupPreview')
            gold();hit('#lessonBank');hit('#courseManage');hit('#libExport')
            assert not p.locator('#libIncludeClasses').is_checked()
            assert '改名学员' not in dl('#libHTML','clean-again.html').read_text('utf-8')
            p.goto(clean.as_uri());enter()
            assert '一班' not in txt('#classPicker') and not errors,errors
            print('PASS fresh offline named course, re-export without names, clean course, no page errors',flush=True)
        except Exception:
            print(errors,p.locator('#body').inner_text()[:420],flush=True)
            p.screenshot(path=out/(channel+'-class-issue.jpg'),quality=85)
            raise
        finally:b.close()

if __name__=='__main__':
    live='live' in sys.argv
    run('https://hijiqimao.github.io/starfighter/' if live else game.as_uri(),'chrome' if live else 'msedge')
